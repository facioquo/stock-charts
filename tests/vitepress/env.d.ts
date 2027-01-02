// Types `import.meta.env` without a direct dependency on vite.
interface ImportMeta {
  readonly env: Record<string, string | undefined>;
}

// Stylesheets the theme imports for their side effects; Vite bundles them.
declare module "*.css";
