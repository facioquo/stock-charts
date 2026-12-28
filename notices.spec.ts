import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

describe("third-party notices", () => {
  const packageNotice = readFileSync("libs/indy-charts/NOTICE", "utf8");

  it("carries the bundled library's notice in the indy-charts package", () => {
    expect(packageNotice).toContain(readFileSync("libs/chartjs-financial/NOTICE", "utf8"));
  });

  // npm packs LICENSE on its own, but NOTICE only when `files` lists it.
  it("packs the notice", () => {
    const manifest = JSON.parse(readFileSync("libs/indy-charts/package.json", "utf8")) as {
      files: string[];
    };
    expect(manifest.files).toContain("NOTICE");
  });

  it("publishes the same notice on both sites", () => {
    expect(readFileSync("web/public/NOTICE.txt", "utf8")).toBe(packageNotice);
    expect(readFileSync("tests/vitepress/public/NOTICE.txt", "utf8")).toBe(packageNotice);
  });
});
