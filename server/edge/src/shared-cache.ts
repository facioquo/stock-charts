/**
 * Response cache in R2, shared by every Cloudflare location; `caches.default` is local to each. An
 * entry stays valid while the quotes it was computed from stay unchanged.
 */

import type { Env } from "./env";
import { datasetKey } from "./quotes";

export const SHARED_PREFIX = "responses/";

const STORED_HEADERS = ["content-type", "cache-control", "vary", "x-quotes-as-of"];

export function maxAgeMs(cacheControl: string | null): number | null {
  const match = /(?:^|[\s,])max-age=(\d+)/.exec(cacheControl ?? "");
  return match === null ? null : Number(match[1]) * 1000;
}

/**
 * Milliseconds an entry may still be served; zero or less means it may not.
 *
 * An entry computed at least one `maxAge` after the last quote change gets a full window each time.
 * That margin absorbs any difference between the Worker's clock and R2's. Any other entry lives out
 * its own window.
 */
export function freshFor(
  computedAt: number,
  maxAge: number,
  lastQuoteChange: number,
  now: number
): number {
  return computedAt >= lastQuoteChange + maxAge ? maxAge : computedAt + maxAge - now;
}

/**
 * The refresh rewrites a dataset only when its content changes, so the upload time is that moment.
 * With the default symbol's dataset missing, the API answers `no-store`, which never reaches this cache.
 */
export async function lastQuoteChange(env: Env): Promise<number> {
  const symbols = env.QUOTE_SYMBOLS.split(",")
    .map((symbol) => symbol.trim().toUpperCase())
    .filter((symbol) => symbol.length > 0);

  const objects = await Promise.all(symbols.map((symbol) => env.QUOTES.head(datasetKey(symbol))));

  return Math.max(0, ...objects.map((object) => object?.uploaded.getTime() ?? 0));
}

/**
 * Scoped to the Worker version because a deploy can change the responses. Hashed because a batch URL
 * can exceed R2's key limit.
 */
export async function sharedKey(url: URL, version: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(url.pathname + url.search)
  );
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `${SHARED_PREFIX}${version}/${hex}`;
}

/** Cuts `max-age` to the time the entry has left, so no browser or location holds it longer. */
export async function readShared(
  env: Env,
  key: string,
  now: number
): Promise<Response | undefined> {
  const [object, changed] = await Promise.all([env.QUOTES.get(key), lastQuoteChange(env)]);

  if (object === null) {
    return undefined;
  }

  const computedAt = Number(object.customMetadata?.computedAt);
  const headers = new Headers(
    JSON.parse(object.customMetadata?.headers ?? "[]") as [string, string][]
  );
  const cacheControl = headers.get("cache-control");
  const maxAge = maxAgeMs(cacheControl);
  const remaining =
    Number.isNaN(computedAt) || maxAge === null ? 0 : freshFor(computedAt, maxAge, changed, now);
  const seconds = Math.floor(remaining / 1000);

  if (cacheControl === null || seconds <= 0) {
    await object.body.cancel();
    return undefined;
  }

  headers.set("cache-control", cacheControl.replace(/max-age=\d+/, `max-age=${String(seconds)}`));
  return new Response(object.body, { status: 200, headers });
}

export async function writeShared(
  env: Env,
  key: string,
  response: Response,
  now: number
): Promise<void> {
  const headers = STORED_HEADERS.flatMap((name) => {
    const value = response.headers.get(name);
    return value === null ? [] : [[name, value]];
  });

  await env.QUOTES.put(key, await response.arrayBuffer(), {
    customMetadata: { computedAt: String(now), headers: JSON.stringify(headers) }
  });
}
