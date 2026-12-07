import { getContainer } from "@cloudflare/containers";

import { ApiContainer } from "./container";
import { applyCors, preflightResponse, resolveAllowedOrigin, stripCors } from "./cors";
import type { Env } from "./env";
import { isStale, refreshQuotes } from "./quotes";
import { HEALTH_TEXT, isApiRoute, ROBOTS_TXT } from "./routes";
import { readShared, sharedKey, writeShared } from "./shared-cache";

export { ApiContainer };
// wrangler ≥4.120 wires the container's proxy image through
// `ctx.exports.ContainerProxy`; without this re-export the container fails to
// start with "ctx.exports.ContainerProxy is undefined".
export { ContainerProxy } from "@cloudflare/containers";

/**
 * Every request routes to the same container instance. Indicator computation is
 * stateless, so pinning keeps the container's in-memory quote cache hot and
 * holds billable container time to a single instance.
 */
const INSTANCE = "api";

/** Surfaced on responses so cache behaviour is observable in the browser. */
const CACHE_STATUS = "x-edge-cache";

/**
 * The most selections one batch request may carry. Asserted against
 * `server/batch.contract.json`, which the API and both clients check too.
 */
export const MAX_BATCH_SELECTIONS = 20;

/**
 * Selections a request asks the container to compute: one per `s` query key,
 * else one. Counted by key, whatever the path, and case-insensitively, because
 * ASP.NET binds query keys without regard to case and decodes the path; no
 * indicator route takes a parameter named `s`.
 */
function selectionCount(url: URL): number {
  let count = 0;
  for (const key of url.searchParams.keys()) {
    if (key.toLowerCase() === "s") {
      count++;
    }
  }
  return Math.max(count, 1);
}

/** The newest bar's timestamp, set by the API on `/quotes` responses. */
const QUOTES_AS_OF = "x-quotes-as-of";

/**
 * Logs a `/quotes` response whose dataset has stopped advancing. This is the
 * check that still fires when the scheduled refresh never runs at all, which
 * the refresh's own check cannot see. Runs on container responses and shared
 * cache hits, never on per-location hits, so each location logs at most once
 * per cache window.
 */
function reportStaleQuotes(response: Response): void {
  const asOf = response.headers.get(QUOTES_AS_OF);

  if (response.status !== 200 || asOf === null) {
    return;
  }

  try {
    if (isStale(asOf, new Date())) {
      console.error(`Stale quote dataset served: newest bar ${asOf}`);
    }
  } catch (error) {
    console.error("Unreadable quote as-of header", error);
  }
}

/**
 * Only responses the API explicitly marks as shared-cacheable are stored. The
 * API sets `Cache-Control: public, max-age=...` on quote and indicator
 * responses; anything else (errors, the health check) goes straight through.
 */
function isCacheable(response: Response): boolean {
  if (response.status !== 200) {
    return false;
  }

  const cacheControl = response.headers.get("cache-control") ?? "";
  return cacheControl.includes("public") && cacheControl.includes("max-age=");
}

/**
 * Forwards to the container without `Accept-Encoding`, so the API answers
 * uncompressed and a single cache entry cannot be a mismatched encoding for the
 * next client. Cloudflare compresses on the way out to the browser.
 */
function upstreamRequest(request: Request): Request {
  const forwarded = new Request(request);
  forwarded.headers.delete("accept-encoding");
  return forwarded;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const allowedOrigin = resolveAllowedOrigin(request.headers.get("Origin"), env.ALLOWED_ORIGINS);

    // Preflight is answered here; the container stays asleep.
    if (request.method === "OPTIONS") {
      return preflightResponse(allowedOrigin);
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      const rejected = new Response("Method not allowed", { status: 405 });
      applyCors(rejected.headers, allowedOrigin);
      return rejected;
    }

    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/robots.txt") {
      return new Response(request.method === "HEAD" ? null : ROBOTS_TXT, {
        headers: { "content-type": "text/plain", "cache-control": "public, max-age=86400" }
      });
    }

    if (pathname === "/") {
      const health = new Response(request.method === "HEAD" ? null : HEALTH_TEXT, {
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
      applyCors(health.headers, allowedOrigin);
      return health;
    }

    // Refused before the cache and the rate limiter: a path the API does not
    // serve would only reach its 404 by waking the container.
    if (!isApiRoute(pathname)) {
      const unknown = new Response("Not found", { status: 404 });
      applyCors(unknown.headers, allowedOrigin);
      return unknown;
    }

    // Cache key is the URL alone — deliberately not the Origin. Entries are
    // stored with all CORS headers stripped, and the correct
    // Access-Control-Allow-Origin is written per request on the way out, so one
    // entry serves every allowed origin without cross-origin poisoning.
    const cache = caches.default;
    const cacheKey = new Request(request.url, { method: "GET" });

    const hit = await cache.match(cacheKey);

    if (hit !== undefined) {
      // The cache entry was written from a GET response and always carries a
      // body. A HEAD request must not echo it back.
      const response = new Response(request.method === "HEAD" ? null : hit.body, hit);
      response.headers.set(CACHE_STATUS, "HIT");
      applyCors(response.headers, allowedOrigin);
      return response;
    }

    // The shared R2 tier serves every location from one compute, and keeps
    // serving it while the quotes are unchanged. A failed read is not fatal:
    // the request falls through to the container as it would on a miss.
    const sharedCacheKey = await sharedKey(url, env.CF_VERSION_METADATA.id);
    const now = Date.now();
    let shared: Response | undefined;

    try {
      shared = await readShared(env, sharedCacheKey, now);
    } catch (error) {
      console.error("Shared cache read failed", error);
    }

    if (shared !== undefined) {
      // Checked here too: while the quotes stop changing, shared entries stay
      // valid and the container is never asked, so a stalled refresh would
      // otherwise go unreported.
      reportStaleQuotes(shared);
      let body = shared.body;

      if (request.method === "HEAD") {
        await body?.cancel();
        body = null;
      }

      const response = new Response(body, shared);

      // The location keeps a copy for the time the entry has left, which
      // readShared has already written into its max-age.
      if (request.method === "GET") {
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
      }

      response.headers.set(CACHE_STATUS, "SHARED");
      applyCors(response.headers, allowedOrigin);
      return response;
    }

    // Rate-limit only the cache-miss path: cached serves are effectively free,
    // but every miss below wakes the billable container, and unique query
    // strings can bypass the cache at will. Legitimate chart loads make ~10
    // uncached requests; sustained cache-busting gets a 429 instead of
    // compute time.
    // A batch spends one token per selection, so it costs what the same
    // selections cost as separate requests.
    const selections = selectionCount(url);

    if (selections > MAX_BATCH_SELECTIONS) {
      const refused = new Response(
        `At most ${String(MAX_BATCH_SELECTIONS)} selections per request.`,
        { status: 400 }
      );
      applyCors(refused.headers, allowedOrigin);
      return refused;
    }

    const clientIp = request.headers.get("cf-connecting-ip") ?? "unknown";
    // One binding call per selection: the Workers limiter has no weighted or peek
    // form, so a batch that outruns the remaining tokens spends them and still gets a 429.
    let withinLimit = true;

    for (let spent = 0; withinLimit && spent < selections; spent++) {
      withinLimit = (await env.RATE_LIMITER.limit({ key: clientIp })).success;
    }

    if (!withinLimit) {
      const limited = new Response("Rate limit exceeded", {
        status: 429,
        headers: { "retry-after": "60" }
      });
      applyCors(limited.headers, allowedOrigin);
      return limited;
    }

    let upstream: Response;

    try {
      upstream = await getContainer(env.API, INSTANCE).fetch(upstreamRequest(request));
    } catch (error) {
      // Without CORS headers here, a container that failed to start surfaces in
      // the browser as an opaque CORS error rather than the actual fault.
      console.error("Container request failed", error);
      const failed = new Response("Upstream API unavailable", { status: 502 });
      applyCors(failed.headers, allowedOrigin);
      return failed;
    }

    const response = new Response(upstream.body, upstream);
    stripCors(response.headers);
    reportStaleQuotes(response);

    // GET only. A HEAD response has no body, and storing it under the
    // body-less GET key would starve every subsequent GET of its payload.
    if (request.method === "GET" && isCacheable(response)) {
      ctx.waitUntil(
        Promise.all([
          cache.put(cacheKey, response.clone()),
          writeShared(env, sharedCacheKey, response.clone(), now).catch((error: unknown) => {
            console.error("Shared cache write failed", error);
          })
        ])
      );
    }

    response.headers.set(CACHE_STATUS, "MISS");
    applyCors(response.headers, allowedOrigin);
    return response;
  },

  // Awaited rather than fire-and-forget so a failed refresh is reported as a
  // failed cron invocation instead of disappearing into a detached promise.
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await refreshQuotes(env);
  }
};
