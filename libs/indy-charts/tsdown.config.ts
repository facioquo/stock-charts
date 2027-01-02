import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import { defineConfig } from "tsdown";

export default defineConfig({
  // The build config leaves out specs, tooling configs, and Node.js types.
  tsconfig: "tsconfig.build.json",
  entry: {
    index: "index.ts",
    "vue/index": "vue/index.ts"
  },
  format: ["esm"],
  // The package.json exports map names these extensions.
  outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
  dts: true,
  deps: {
    // Bundled into the code and the declarations, so consumers install one package.
    alwaysBundle: ["@facioquo/chartjs-chart-financial"],
    dts: {
      alwaysBundle: ["@facioquo/chartjs-chart-financial"]
    }
  },
  sourcemap: true,
  clean: true,
  copy: [
    "README.md",
    // `llms.md` so markdownlint covers it; `llms.txt` is the name agents look for.
    { from: "llms.md", rename: "llms.txt" }
  ],
  hooks: {
    "build:done": async ({ options }) => {
      // The shipped contract states the release it belongs to.
      const version = options.pkg?.version;
      if (!version) {
        throw new Error("backing-api.yml: package.json has no version to stamp");
      }
      const contract = await readFile(resolve("backing-api.yml"), "utf8");
      const versioned = contract.replace(/^ {2}version: ".*"$/m, `  version: "${version}"`);

      // A silent no-op here would ship a contract stating the wrong release.
      if (!versioned.includes(`  version: "${version}"`)) {
        throw new Error(`backing-api.yml: could not set info.version to ${version}`);
      }

      await writeFile(resolve(options.outDir, "backing-api.yml"), versioned);
    }
  }
});
