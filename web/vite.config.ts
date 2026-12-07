import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// React + Vite config for the stock-charts demo. Output goes to dist/app,
// where the deploy config (Cloudflare Pages / `_headers`) expects it.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist/app",
    sourcemap: true,
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name(id) {
                if (!id.includes("node_modules")) return null;
                if (
                  id.includes("react") ||
                  id.includes("react-dom") ||
                  id.includes("react-router")
                ) {
                  return "vendor-react";
                }
                if (
                  id.includes("@facioquo/indy-charts") ||
                  id.includes("chart.js") ||
                  id.includes("chartjs")
                ) {
                  return "vendor-charting";
                }
                return "vendor";
              }
            }
          ]
        }
      }
    }
  },
  server: {
    port: 4200,
    open: true
  }
});
