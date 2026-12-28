import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const read = (file: string): string => readFileSync(resolve(import.meta.dirname, file), "utf8");

describe("third-party notices", () => {
  const packageNotice = read("libs/indy-charts/NOTICE");

  it("carries the bundled library's notice in the indy-charts package", () => {
    expect(packageNotice).toContain(read("libs/chartjs-financial/NOTICE"));
  });

  it.each(["web/public/NOTICE.txt", "tests/vitepress/public/NOTICE.txt"])(
    "publishes the package's notice as %s",
    (file) => {
      expect(read(file)).toBe(packageNotice);
    }
  );
});
