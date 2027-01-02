import { compute } from "./compute";
import { applyCors, preflightResponse, resolveAllowedOrigin, stripCors } from "./cors";
import type { Env } from "./env";
import { isStale, refreshQuotes } from "./quotes";
import { HEALTH_TEXT, isApiRoute, MAX_BATCH_SELECTIONS, ROBOTS_TXT } from "./routes";
import { readShared, sharedKey, writeShared } from "./shared-cache";

const CACHE_STATUS = "x-edge-cache";

/**
 * Counted without regard to case because the API binds query keys that way. No indicator takes a
 * parameter named `s`.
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

const QUOTES_AS_OF = "x-quotes-as-of";

/**
 * Catches a scheduled refresh that never runs, which the refresh's own check cannot. Skips
 * per-location cache hits, so each location logs at most once per cache window.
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

/** The API marks what may be shared; errors go straight through. */
function isCacheable(response: Response): boolean {
  if (response.status !== 200) {
    return false;
  }

  const cacheControl = response.headers.get("cache-control") ?? "";
  return cacheControl.includes("public") && cacheControl.includes("max-age=");
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const allowedOrigin = resolveAllowedOrigin(request.headers.get("Origin"), env.ALLOWED_ORIGINS);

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

    // Refused before the rate limiter and the API.
    if (!isApiRoute(pathname)) {
      const unknown = new Response("Not found", { status: 404 });
      applyCors(unknown.headers, allowedOrigin);
      return unknown;
    }

    // Keyed by URL, not by Origin: entries are stored without CORS headers, which are added per request.
    const cache = caches.default;
    const cacheKey = new Request(request.url, { method: "GET" });

    const hit = await cache.match(cacheKey);

    if (hit !== undefined) {
      // The entry came from a GET; a HEAD must not echo its body.
      const response = new Response(request.method === "HEAD" ? null : hit.body, hit);
      response.headers.set(CACHE_STATUS, "HIT");
      applyCors(response.headers, allowedOrigin);
      return response;
    }

    // A failed read is not fatal: the request is computed as on a miss.
    const sharedCacheKey = await sharedKey(url, env.CF_VERSION_METADATA.id);
    const now = Date.now();
    let shared: Response | undefined;

    try {
      shared = await readShared(env, sharedCacheKey, now);
    } catch (error) {
      console.error("Shared cache read failed", error);
    }

    if (shared !== undefined) {
      // Shared entries stay valid while the quotes stop changing, so a stalled refresh would otherwise go
      // unreported.
      reportStaleQuotes(shared);
      let body = shared.body;

      if (request.method === "HEAD") {
        await body?.cancel();
        body = null;
      }

      const response = new Response(body, shared);

      if (request.method === "GET") {
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
      }

      response.headers.set(CACHE_STATUS, "SHARED");
      applyCors(response.headers, allowedOrigin);
      return response;
    }

    // Cached answers are free; only misses count. A batch spends one token per selection.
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
    // The Workers limiter has no weighted form, so a refused batch still spends the remaining tokens.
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

    let computed: Response;

    try {
      computed = await compute(url, env, ctx);
    } catch (error) {
      // Without CORS headers, a browser reports this as an opaque CORS error.
      console.error("API request failed", error);
      const failed = new Response("Upstream API unavailable", { status: 502 });
      applyCors(failed.headers, allowedOrigin);
      return failed;
    }

    const response = new Response(request.method === "HEAD" ? null : computed.body, computed);
    stripCors(response.headers);
    reportStaleQuotes(response);

    // A HEAD response has no body, and storing it would starve every later GET.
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

  // Awaited, so a failed refresh shows as a failed cron run.
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await refreshQuotes(env);
  }
};
