// One config for the whole repository. It is TypeScript so the editor and `tsc` check it as you write;
// ESLint needs `jiti` to load it. Markdown code fences are linted here, and the Markdown around them by
// markdownlint.
import js from "@eslint/js";
import markdown from "@eslint/markdown";
import vitest from "@vitest/eslint-plugin";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

// A fenced block is a virtual file such as README.md/0.ts.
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
    "server/WebApi.Core/",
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
    // Without the rules that need types, which fenced code has none of.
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
    // These declaration files cannot be imported with ES syntax, so they are referenced by path.
    files: ["libs/chartjs-financial/**/*.ts"],
    ignores: [fencedCode],
    rules: {
      "@typescript-eslint/triple-slash-reference": ["error", { path: "always" }]
    }
  },
  {
    // Catches missing effect cleanups and stale dependency arrays.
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
