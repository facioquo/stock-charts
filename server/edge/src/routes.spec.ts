import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { HEALTH_TEXT, isApiRoute } from "./routes";

const serverPath = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const endpointsPath = resolve(serverPath, "WebApi/Endpoints.cs");
const indicatorRoutesPath = resolve(serverPath, "WebApi.Core/Services/IndicatorRoutes.cs");

describe("isApiRoute", () => {
  it.each([
    "/",
    "/quotes",
    "/QUOTES",
    "/indicators",
    "/indicators/",
    "/indicators/batch",
    "/indicators/%62atch"
  ])("accepts the fixed route %s", (path) => {
    expect(isApiRoute(path)).toBe(true);
  });

  it.each(["/EMA", "/EMA/", "/ATR-STOP-CLOSE", "/HL2", "/ZIGZAG-HIGHLOW/"])(
    "accepts the indicator route %s",
    (path) => {
      expect(isApiRoute(path)).toBe(true);
    }
  );

  it.each([
    "/wp",
    "/wp-login.php",
    "/wordpress/",
    "/blog/",
    "/.env",
    "/.git/config",
    "/robots.txt",
    "/favicon.ico",
    "/EMA/extra",
    "/EMA-",
    "/-EMA",
    "/ema",
    "/%E0%A4%A"
  ])("refuses %s", (path) => {
    expect(isApiRoute(path)).toBe(false);
  });

  it("accepts every indicator route the API declares", () => {
    // The route table is the source of truth for what the API serves; any route
    // this check refused would 404 at the edge without reaching it.
    const source = readFileSync(indicatorRoutesPath, "utf8");
    const routes = [...source.matchAll(/^\s*\["([^"]+)"\] =/gm)].map(
      (match) => `/${match.at(1) ?? ""}`
    );

    expect(routes.length).toBeGreaterThan(50);
    expect(routes.filter((route) => !isApiRoute(route))).toEqual([]);
  });

  it("accepts every fixed route the API maps", () => {
    const source = readFileSync(endpointsPath, "utf8");
    const routes = [...source.matchAll(/"(\/[a-z/]*)"/g)].map((match) => match.at(1) ?? "");

    expect(routes).toEqual(expect.arrayContaining(["/", "/quotes", "/indicators"]));
    expect(routes.filter((route) => !isApiRoute(route))).toEqual([]);
  });

  it("answers / with the same health message the API returns", () => {
    expect(readFileSync(endpointsPath, "utf8")).toContain(`"${HEALTH_TEXT}"`);
  });
});
