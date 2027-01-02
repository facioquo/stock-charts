/** The Worker owns CORS so that a preflight never runs the API and a cached response fits any origin. */

const CORS_RESPONSE_HEADERS = [
  "access-control-allow-origin",
  "access-control-allow-credentials",
  "access-control-allow-methods",
  "access-control-allow-headers",
  "access-control-max-age",
  "access-control-expose-headers"
];

/** `x-quotes-as-of` lets a client detect a stalled dataset. */
const EXPOSED_HEADERS = "x-quotes-as-of";

export function parseAllowList(allowedOrigins: string): string[] {
  return allowedOrigins
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/**
 * Returns the origin to echo back, or `null` when it is absent or not allowed. A leading `*.` in an
 * entry matches subdomains but not the bare domain.
 */
export function resolveAllowedOrigin(
  requestOrigin: string | null,
  allowedOrigins: string
): string | null {
  if (requestOrigin === null || requestOrigin.length === 0) {
    return null;
  }

  let origin: URL;

  try {
    origin = new URL(requestOrigin);
  } catch {
    return null;
  }

  const matches = parseAllowList(allowedOrigins).some((entry) => {
    if (!entry.includes("*.")) {
      return entry === requestOrigin;
    }

    const [scheme, host] = entry.split("://");

    if (scheme === undefined || host === undefined) {
      return false;
    }

    const suffix = host.replace("*.", "");

    return (
      origin.protocol === `${scheme}:` &&
      origin.hostname !== suffix &&
      origin.hostname.endsWith(`.${suffix}`)
    );
  });

  return matches ? requestOrigin : null;
}

export function preflightResponse(allowedOrigin: string | null): Response {
  const response = new Response(null, { status: 204 });
  applyCors(response.headers, allowedOrigin);

  if (allowedOrigin !== null) {
    response.headers.set("access-control-allow-methods", "GET, HEAD, OPTIONS");
    response.headers.set("access-control-allow-headers", "content-type, accept");
    response.headers.set("access-control-max-age", "86400");
  }

  return response;
}

/**
 * Lets the response be stored once and replayed to any allowed origin; a URL-keyed cache would
 * otherwise hand one origin's `Access-Control-Allow-Origin` to another.
 */
export function stripCors(headers: Headers): void {
  for (const header of CORS_RESPONSE_HEADERS) {
    headers.delete(header);
  }
  headers.delete("vary");
}

export function applyCors(headers: Headers, allowedOrigin: string | null): void {
  // Browsers and proxies cache the per-origin response, so they need the vary.
  headers.set("vary", "Origin");

  if (allowedOrigin === null) {
    return;
  }

  headers.set("access-control-allow-origin", allowedOrigin);
  headers.set("access-control-expose-headers", EXPOSED_HEADERS);
  // No access-control-allow-credentials: the API is anonymous, so it would only widen what a
  // compromised origin could attempt.
}
