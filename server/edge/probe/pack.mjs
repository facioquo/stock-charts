// Makes a published .NET _framework folder loadable in a Worker: node pack.mjs <_framework> <out>
import fs from "node:fs"; import path from "node:path";
const [from, to] = process.argv.slice(2);
fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(to, { recursive: true });
const data = [];
for (const f of fs.readdirSync(from)) {
  const p = path.join(from, f);
  if (f === "dotnet.native.wasm") fs.copyFileSync(p, path.join(to, "native.wasm"));
  else if (f.endsWith(".wasm")) { fs.copyFileSync(p, path.join(to, f + ".bin")); data.push(f); }
  else if (f.endsWith(".js")) fs.writeFileSync(path.join(to, f), fs.readFileSync(p, "utf8").replaceAll("new WebAssembly.Module(", "(()=>!0)(").replaceAll(/"object"\s*==\s*typeof process\s*&&/g, "false&&").replaceAll(/typeof process\s*==\s*"object"\s*&&/g, "false&&").replaceAll("globalThis.process?.versions?.node", "undefined").replaceAll("import.meta.url", '"https://w/_framework/dotnet.js"'));
}
fs.writeFileSync(path.join(to, "assemblies.js"), data.map((f, i) => `import a${i} from "./${f}.bin";\n`).join("") + `export default {${data.map((f, i) => `"${f}":a${i}`).join(",")}};\n`);
