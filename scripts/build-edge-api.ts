// Publishes server/WebApi.Wasm and writes it to server/edge/dotnet, in the form a Worker can load.
// Needs the .NET SDK with its wasm-tools workload: dotnet workload install wasm-tools

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "server/edge/dotnet");
const publishDir = fs.mkdtempSync(path.join(os.tmpdir(), "edge-api-"));

/**
 * The published loader assumes a browser or Node.js. Each edit removes one assumption that fails
 * in a Worker, and must still match when the .NET SDK changes.
 */
const loaderEdits: { file: string; from: RegExp; to: string }[] = [
  // Workers refuse to compile WebAssembly at run time, which these feature probes do.
  { file: "dotnet.js", from: /new WebAssembly\.Module\(/g, to: "(()=>!0)(" },
  { file: "dotnet.runtime.js", from: /new WebAssembly\.Module\(/g, to: "(()=>!0)(" },
  // nodejs_compat defines `process`, so the loader would take its Node.js path and read files.
  { file: "dotnet.js", from: /"object"\s*==\s*typeof process\s*&&/g, to: "false&&" },
  { file: "dotnet.native.js", from: /globalThis\.process\?\.versions\?\.node/g, to: "undefined" },
  // A bundled module has no URL of its own.
  { file: "dotnet.js", from: /import\.meta\.url/g, to: '"https://dotnet.invalid/dotnet.js"' },
  { file: "dotnet.native.js", from: /import\.meta\.url/g, to: '"https://dotnet.invalid/dotnet.js"' }
];

/**
 * The loader keeps its state in module variables and refuses to start twice. As a function, each
 * call gets state of its own, so a Worker can replace a runtime that failed.
 */
function asFactory(file: string, script: string): string {
  const body = script
    .replace(/\bexport\s*\{([^}]*)\}/, (_, names: string) => {
      const entries = names.split(",").map((name) => name.trim().split(" as "));
      return `const exported={${entries.map(([local = "", as = local]) => `${as}:${local}`).join(",")}}`;
    })
    .replace(/^export default (\w+)/m, "const exported={default:$1}");

  if (body === script) throw new Error(`${file} no longer has an export to return`);
  return `export default function load() {\n${body}\nreturn exported;\n}\n`;
}

try {
  execFileSync(
    "dotnet",
    ["publish", "server/WebApi.Wasm/WebApi.Wasm.csproj", "-c", "Release", "-o", publishDir],
    { cwd: root, stdio: "inherit" }
  );

  const framework = path.join(publishDir, "wwwroot/_framework");
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const assemblies: string[] = [];

  for (const file of fs.readdirSync(framework)) {
    const source = path.join(framework, file);

    if (file === "dotnet.native.wasm") {
      fs.copyFileSync(source, path.join(outDir, file));
    } else if (file.endsWith(".wasm")) {
      // Assemblies are data the runtime reads; only the runtime itself is a module to compile.
      fs.copyFileSync(source, path.join(outDir, `${file}.bin`));
      assemblies.push(file);
    } else if (file.endsWith(".js")) {
      let script = fs.readFileSync(source, "utf8");

      for (const { from, to } of loaderEdits.filter((edit) => edit.file === file)) {
        const edited = script.replace(from, to);
        if (edited === script) throw new Error(`${file} no longer contains ${String(from)}`);
        script = edited;
      }

      fs.writeFileSync(path.join(outDir, file), asFactory(file, script));
    }
  }

  const imports = assemblies.map((file, i) => `import a${String(i)} from "./${file}.bin";`);
  const entries = assemblies.map((file, i) => `  ${JSON.stringify(file)}: a${String(i)}`);
  fs.writeFileSync(
    path.join(outDir, "index.js"),
    [
      ...imports,
      'export { default as native } from "./dotnet.native.wasm";',
      `export const assemblies = {\n${entries.join(",\n")}\n};`,
      "export const loadScripts = () =>",
      '  Promise.all([import("./dotnet.js"), import("./dotnet.runtime.js"), import("./dotnet.native.js")])',
      "    .then((scripts) => scripts.map((script) => script.default()));",
      ""
    ].join("\n")
  );
} finally {
  fs.rmSync(publishDir, { recursive: true, force: true });
}
