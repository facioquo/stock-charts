// One config for the whole repository, linted from the root with `pnpm run lint:ts`.
//
// It is TypeScript so the editor and `tsc` reject a bad rule entry or a
// mistyped key as you write it. ESLint loads it through `jiti`, which is why
// that dependency is here; removing it stops ESLint from reading this file.
//
// The type-checked rules find each file's tsconfig through the project
// service, so every linted file belongs to the nearest tsconfig.json.
//
// ESLint checks the code inside fenced blocks; markdownlint owns the Markdown
// around them, so only `@eslint/markdown`'s processor is used, not its rules.
import js from "@eslint/js";
import markdown from "@eslint/markdown";
import vitest from "@vitest/eslint-plugin";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

// A fenced block is a virtual file such as README.md/0.ts; blocks scoped to
// real source files leave it out.
const fencedCode = "**/*.md/**";

export default defineConfig(
  globalIgnores([
    "**/node_modules/",
    "**/dist/",
    "**/coverage/",
    "**/.wrangler/",
    "**/playwright-report/",
    "**/test-results/",
    "tests/vitepress/.vitepress/cache/",
    "tests/vitepress/.vitepress/dist/",
    // Generated from the API; see `pnpm run generate:offline-snapshot`.
    "web/public/data/",
    // .NET sources and build output.
    "server/WebApi.Core/",
    "server/WebApi/",
    "server/WebApi.Tests/",
    "server/WebApi.Wasm/",
    "server/edge/dotnet/"
  ]),
  js.configs.recommended,
  {
    // No tsconfig includes a fenced block, so the type-checked set covers real source files only.
    files: ["**/*.{ts,tsx,mts,cts}"],
    ignores: [fencedCode],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" }
      ]
    }
  },
  markdown.configs.processor,
  {
    // Fenced TypeScript takes the same strict set without the rules that need types.
    files: ["**/*.md/*.{ts,tsx,mts,cts}"],
    extends: [tseslint.configs.strict]
  },
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }
      ]
    }
  },
  {
    // Module augmentation files for Chart.js are referenced by path, since a
    // declaration-only file cannot be imported with ES import syntax.
    files: ["libs/chartjs-financial/**/*.ts"],
    ignores: [fencedCode],
    rules: {
      "@typescript-eslint/triple-slash-reference": ["error", { path: "always" }]
    }
  },
  {
    // `rules-of-hooks` and `exhaustive-deps` catch the effect bugs AGENTS.md
    // names, a missing cleanup and a stale dependency array, which
    // type-checking alone cannot see.
    files: ["web/**/*.{ts,tsx}"],
    ignores: [fencedCode],
    extends: [reactHooks.configs.flat.recommended]
  },
  {
    files: ["**/*.spec.{ts,tsx}"],
    ignores: [fencedCode, "tests/playwright/**"],
    extends: [vitest.configs.recommended],
    rules: {
      "vitest/no-disabled-tests": "error",
      "vitest/no-focused-tests": "error"
    }
  },
  prettier
);
