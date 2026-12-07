import { defineConfig } from "vitest/config";

// Specs for the repository's own tooling at the root. Each workspace package
// runs its own specs with its own config.
export default defineConfig({
  test: {
    include: ["*.spec.ts"],
    environment: "node"
  }
});
