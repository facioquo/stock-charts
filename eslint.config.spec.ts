import { describe, expect, it } from "vitest";

import config from "./eslint.config.ts";

interface ConfigBlock {
  files?: unknown;
  ignores?: unknown;
  rules?: Record<string, unknown>;
  languageOptions?: { parserOptions?: { projectService?: unknown } };
}

const blocks: ConfigBlock[] = config;

/** Blocks scoped to TypeScript source files, as opposed to fenced code in Markdown. */
function sourceBlocks(): ConfigBlock[] {
  return blocks.filter(
    (block) => Array.isArray(block.files) && block.files.includes("**/*.{ts,tsx,mts,cts}")
  );
}

describe("eslint.config", () => {
  it("exports a non-empty flat config array", () => {
    expect(Array.isArray(config)).toBe(true);
    expect(blocks.length).toBeGreaterThan(0);
  });

  it("ignores build output, dependencies, and generated data everywhere", () => {
    const globalIgnores = blocks
      .filter((block) => block.files === undefined && Array.isArray(block.ignores))
      .flatMap((block) => block.ignores as string[]);

    expect(globalIgnores).toEqual(
      expect.arrayContaining(["**/node_modules/", "**/dist/", "**/coverage/", "web/public/data/"])
    );
  });

  it("type-checks TypeScript source through the project service", () => {
    expect(
      sourceBlocks().some((block) => block.languageOptions?.parserOptions?.projectService === true)
    ).toBe(true);
  });

  it("applies the strict type-checked rule set to TypeScript source", () => {
    const rules = Object.assign({}, ...sourceBlocks().map((block) => block.rules ?? {})) as Record<
      string,
      unknown
    >;

    expect(rules).toHaveProperty("@typescript-eslint/no-unnecessary-condition");
    expect(rules).toHaveProperty("@typescript-eslint/no-explicit-any");
    expect(rules).toHaveProperty("@typescript-eslint/no-non-null-assertion");
  });

  it("lints TypeScript in Markdown code fences", () => {
    expect(
      blocks.some(
        (block) => Array.isArray(block.files) && block.files.includes("**/*.md/*.{ts,tsx,mts,cts}")
      )
    ).toBe(true);
  });

  it("applies the Vitest rules to spec files", () => {
    expect(
      blocks.some(
        (block) =>
          Array.isArray(block.files) &&
          block.files.includes("**/*.spec.{ts,tsx}") &&
          block.rules?.["vitest/no-focused-tests"] === "error"
      )
    ).toBe(true);
  });
});
