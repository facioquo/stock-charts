/** Anything else is refused at the edge, so scanners probing paths like `/.env` never run the API. */

const FIXED_ROUTES = new Set(["", "quotes", "indicators", "indicators/batch"]);

/** Matched by shape, so a new indicator needs no change here. Scanner paths are lowercase. */
const INDICATOR_ROUTE = /^[A-Z][A-Z0-9-]*$/;

/** Decodes the path first because the API does. */
export function isApiRoute(pathname: string): boolean {
  let decoded: string;

  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return false;
  }

  const route = decoded.replace(/^\/|\/$/g, "");
  return (
    FIXED_ROUTES.has(route.toLowerCase()) || (INDICATOR_ROUTE.test(route) && !route.endsWith("-"))
  );
}

/** Every crawler fetch that misses the cache costs compute time. */
export const ROBOTS_TXT = "User-agent: *\nDisallow: /\n";

/** Answered without running the API, because uptime monitors poll `/`. */
export const HEALTH_TEXT = "API is functioning nominally.";

/** Asserted against `server/batch.contract.json`, which the API and both clients check too. */
export const MAX_BATCH_SELECTIONS = 20;
