import { assemblies, loadScripts, native } from "../dotnet/index.js";

/** What server/WebApi.Wasm exports. Both calls run to completion before they return. */
export interface IndicatorApi {
  /** Takes a stored dataset. An empty or unreadable one leaves the symbol without quotes. */
  SetQuotes(symbol: string, json: string): void;

  /** An HTTP-style answer: status line, header lines, blank line, body. Empty for an unknown route. */
  Answer(path: string, query: string, baseUrl: string): string;
}

/** An empty WebAssembly module, for a file the loader asks for but the runtime already has. */
const EMPTY_WASM = new Uint8Array([0, 97, 115, 109]);

// The loader recognises a browser by `window`.
Object.assign(globalThis, { window: globalThis });

// Workers refuse to compile WebAssembly at run time, so the loader is handed the module that was
// compiled at deploy.
const instantiate = WebAssembly.instantiate.bind(WebAssembly);
Object.assign(WebAssembly, {
  compile: () => Promise.resolve(native),
  compileStreaming: undefined,
  instantiateStreaming: undefined,
  instantiate: async (module: unknown, imports: WebAssembly.Imports) =>
    module instanceof WebAssembly.Module
      ? instantiate(module, imports)
      : { module: native, instance: await instantiate(native, imports) }
});

/** Starts a .NET runtime that shares nothing with an earlier one. */
export async function startRuntime(): Promise<IndicatorApi> {
  const [{ dotnet }, runtimeScript, nativeScript] = await loadScripts();
  const runtime = await dotnet
    // The jiterpreter speeds up hot loops by compiling WebAssembly as it runs.
    .withRuntimeOptions([
      "--no-jiterpreter-traces-enabled",
      "--no-jiterpreter-interp-entry-enabled",
      "--no-jiterpreter-jit-call-enabled"
    ])
    .withModuleConfig({
      onConfigLoaded: ({ resources }) => {
        resources.jsModuleRuntime[0].moduleExports = runtimeScript;
        resources.jsModuleNative[0].moduleExports = nativeScript;
      }
    })
    .withResourceLoader((type, name) => {
      const file = name.slice(name.lastIndexOf("/") + 1);

      return type === "dotnetjs"
        ? `./${file}`
        : Promise.resolve(
            new Response(assemblies[file] ?? EMPTY_WASM, {
              headers: { "content-type": "application/wasm" }
            })
          );
    })
    .create();

  const { WebApi } = (await runtime.getAssemblyExports("WebApi.Wasm")) as {
    WebApi: { Wasm: { Program: IndicatorApi } };
  };
  return WebApi.Wasm.Program;
}
