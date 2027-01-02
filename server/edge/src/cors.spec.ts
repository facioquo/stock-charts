import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { applyCors, preflightResponse, resolveAllowedOrigin, stripCors } from "./cors";

const ALLOW_LIST =
  "https://charts.stockindicators.dev,https://stock-charts.pages.dev,https://*.preview.pages.dev";

/** The list the Worker deploys with. JSON.parse would fail on wrangler.jsonc's comments. */
function deployedAllowList(): string {
  // This package compiles against Workers types, whose URL readFileSync does not accept.
  const configPath = join(dirname(fileURLToPath(import.meta.url)), "..", "wrangler.jsonc");
  const config = readFileSync(configPath, "utf8");
  const match = /"ALLOWED_ORIGINS":\s*"([^"]+)"/.exec(config);

  const origins = match?.[1];

  if (origins === undefined) {
    throw new Error("ALLOWED_ORIGINS not found in wrangler.jsonc");
  }

  return origins;
}

describe("resolveAllowedOrigin", () => {
  it("echoes an exactly listed origin", () => {
    expect(resolveAllowedOrigin("https://charts.stockindicators.dev", ALLOW_LIST)).toBe(
      "https://charts.stockindicators.dev"
    );
  });

  it("rejects an unlisted origin", () => {
    expect(resolveAllowedOrigin("https://evil.example", ALLOW_LIST)).toBeNull();
  });

  it("rejects a scheme mismatch on a listed host", () => {
    expect(resolveAllowedOrigin("http://charts.stockindicators.dev", ALLOW_LIST)).toBeNull();
  });

  it("matches subdomains for wildcard entries", () => {
    expect(resolveAllowedOrigin("https://abc123.preview.pages.dev", ALLOW_LIST)).toBe(
      "https://abc123.preview.pages.dev"
    );
  });

  it("does not let a wildcard entry match an unrelated suffix", () => {
    expect(resolveAllowedOrigin("https://notpreview.pages.dev", ALLOW_LIST)).toBeNull();
  });

  it("returns null when the request carries no Origin", () => {
    expect(resolveAllowedOrigin(null, ALLOW_LIST)).toBeNull();
  });

  it("returns null for a malformed Origin instead of throwing", () => {
    expect(resolveAllowedOrigin("not-a-url", ALLOW_LIST)).toBeNull();
  });
});

// Runs against the deployed list, so an edit to it cannot drop a live site.
describe("deployed ALLOWED_ORIGINS", () => {
  const deployed = deployedAllowList();

  it.each([
    ["production docs", "https://dotnet.stockindicators.dev"],
    ["production demo", "https://charts.stockindicators.dev"],
    ["production indy-charts docs", "https://indy-charts.stockindicators.dev"],
    ["docs Pages default domain", "https://stock-indicators-dotnet-76p.pages.dev"],
    ["demo Pages default domain", "https://stock-charts.pages.dev"],
    ["docs preview by branch", "https://some-branch.stock-indicators-dotnet-76p.pages.dev"],
    ["docs preview by hash", "https://a1b2c3d4.stock-indicators-dotnet-76p.pages.dev"],
    ["demo preview", "https://some-branch.stock-charts.pages.dev"],
    ["indy-charts docs preview", "https://pr-1-indy-charts-docs.facioquo.workers.dev"]
  ])("allows the %s origin", (_label, origin) => {
    expect(resolveAllowedOrigin(origin, deployed)).toBe(origin);
  });

  it.each([
    ["an unrelated Pages site", "https://evil.pages.dev"],
    ["another account's Worker", "https://indy-charts-docs.evil.workers.dev"],
    ["a suffix-spoofing host", "https://stock-indicators-dotnet-76p.pages.dev.evil.example"],
    ["a prefix-spoofing host", "https://notstock-indicators-dotnet-76p.pages.dev"],
    ["a scheme downgrade", "http://some-branch.stock-indicators-dotnet-76p.pages.dev"]
  ])("rejects %s", (_label, origin) => {
    expect(resolveAllowedOrigin(origin, deployed)).toBeNull();
  });

  it("stays scoped to known projects rather than all of pages.dev", () => {
    expect(deployed).not.toContain("https://*.pages.dev,");
    expect(deployed.endsWith("https://*.pages.dev")).toBe(false);
  });
});

describe("preflightResponse", () => {
  it("answers 204 with the allowed methods for a permitted origin", () => {
    const response = preflightResponse("https://charts.stockindicators.dev");

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(
      "https://charts.stockindicators.dev"
    );
    expect(response.headers.get("access-control-allow-methods")).toContain("GET");
  });

  it("omits allow headers for a rejected origin", () => {
    const response = preflightResponse(null);

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(response.headers.get("access-control-allow-methods")).toBeNull();
  });
});

describe("cache-safe CORS handling", () => {
  it("strips every CORS header so a cached entry is origin-agnostic", () => {
    const headers = new Headers({
      "access-control-allow-origin": "https://charts.stockindicators.dev",
      "access-control-allow-credentials": "true",
      "access-control-expose-headers": "x-quotes-as-of",
      vary: "Origin",
      "cache-control": "public, max-age=900",
      "x-quotes-as-of": "2026-10-06T04:00:00Z"
    });

    stripCors(headers);

    expect(headers.get("access-control-allow-origin")).toBeNull();
    expect(headers.get("access-control-allow-credentials")).toBeNull();
    expect(headers.get("access-control-expose-headers")).toBeNull();
    expect(headers.get("vary")).toBeNull();
    expect(headers.get("cache-control")).toBe("public, max-age=900");
    expect(headers.get("x-quotes-as-of")).toBe("2026-10-06T04:00:00Z");
  });

  it("re-attaches the requesting origin, so one entry serves several sites", () => {
    const stored = new Headers({ "cache-control": "public, max-age=900" });

    const first = new Headers(stored);
    applyCors(first, "https://charts.stockindicators.dev");

    const second = new Headers(stored);
    applyCors(second, "https://stock-charts.pages.dev");

    expect(first.get("access-control-allow-origin")).toBe("https://charts.stockindicators.dev");
    expect(second.get("access-control-allow-origin")).toBe("https://stock-charts.pages.dev");
    expect(first.get("vary")).toBe("Origin");
  });

  it("lets a cross-origin script read the quote dataset's as-of header", () => {
    const headers = new Headers();
    applyCors(headers, "https://charts.stockindicators.dev");

    expect(headers.get("access-control-expose-headers")).toBe("x-quotes-as-of");
  });

  it("exposes nothing to a rejected origin", () => {
    const headers = new Headers();
    applyCors(headers, null);

    expect(headers.get("access-control-expose-headers")).toBeNull();
  });

  it("never advertises credentialed CORS — the API is fully anonymous", () => {
    // The API uses no cookies, so credentials would only widen what a compromised origin could attempt.
    const headers = new Headers();
    applyCors(headers, "https://charts.stockindicators.dev");

    expect(headers.get("access-control-allow-origin")).toBe("https://charts.stockindicators.dev");
    expect(headers.get("access-control-allow-credentials")).toBeNull();
  });
});
