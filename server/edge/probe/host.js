import native from "./dotnet/native.wasm";
import assemblies from "./dotnet/assemblies.js";
let booting;
export const boot = () => booting ??= start();
async function start() {
  globalThis.window ??= globalThis;
  const instantiate = WebAssembly.instantiate.bind(WebAssembly);
  WebAssembly.compile = async () => native; WebAssembly.compileStreaming = undefined; WebAssembly.instantiateStreaming = undefined;
  WebAssembly.instantiate = async (m, i) => m instanceof WebAssembly.Module ? instantiate(m, i) : { instance: await instantiate(native, i), module: native };
  const [{ dotnet }, runtime, nat] = await Promise.all([import("./dotnet/dotnet.js"), import("./dotnet/dotnet.runtime.js"), import("./dotnet/dotnet.native.js")]);
  const r = await dotnet
    .withRuntimeOptions(["--no-jiterpreter-traces-enabled", "--no-jiterpreter-interp-entry-enabled", "--no-jiterpreter-jit-call-enabled"])
    .withModuleConfig({ onConfigLoaded: c => { c.resources.jsModuleRuntime[0].moduleExports = runtime; c.resources.jsModuleNative[0].moduleExports = nat; } })
    .withResourceLoader((type, name) => {
      const n = name.split("/").pop();
      if (type === "dotnetjs") return "./" + n;
      return Promise.resolve(new Response(assemblies[n] ?? new Uint8Array([0, 97, 115, 109]), { headers: { "content-type": "application/wasm" } }));
    }).create();
  const api = (await r.getAssemblyExports("WebApi.Wasm")).WebApi.Wasm.Program;
  return { api, memory: () => r.Module.HEAPU8.length };
}
