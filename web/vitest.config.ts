import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    // Primer imports its own CSS, which Node cannot load unless Vite handles it.
    server: { deps: { inline: [/@primer\/react/] } },
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.spec.{ts,tsx}", "src/main.tsx", "src/test-setup.ts"],
      // Set just under measured coverage so a drop fails CI; raise them as coverage grows.
      thresholds: {
        statements: 90,
        branches: 79,
        functions: 89,
        lines: 91
      }
    }
  }
});
