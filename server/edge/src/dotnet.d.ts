/** The .NET API as `pnpm run edge:build-api` writes it to server/edge/dotnet. */
declare module "*/dotnet/index.js" {
  interface ResourceAsset {
    moduleExports?: unknown;
  }

  interface RuntimeConfig {
    resources: { jsModuleRuntime: [ResourceAsset]; jsModuleNative: [ResourceAsset] };
  }

  interface HostBuilder {
    withRuntimeOptions(options: string[]): HostBuilder;
    withModuleConfig(config: { onConfigLoaded: (config: RuntimeConfig) => void }): HostBuilder;
    withResourceLoader(
      loader: (type: string, name: string) => string | Promise<Response>
    ): HostBuilder;
    create(): Promise<{ getAssemblyExports(assembly: string): Promise<unknown> }>;
  }

  /** The runtime itself. */
  export const native: WebAssembly.Module;
  /** The assemblies the runtime loads, by file name. */
  export const assemblies: Record<string, ArrayBuffer>;
  /** A loader with no state yet, and the two scripts it would otherwise fetch. */
  export function loadScripts(): Promise<[{ dotnet: HostBuilder }, unknown, unknown]>;
}
