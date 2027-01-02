import { defineConfig } from "vitest/config";

// Specs for the repository's own tooling. Each workspace package has its own config.
export default defineConfig({
  test: {
    include: ["*.spec.ts"],
    environment: "node"
  }
});
