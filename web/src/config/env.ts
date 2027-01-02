/** `VITE_API_URL` overrides `api`, for previews. */
export interface EnvConfig {
  production: boolean;
  api: string;
  useChartLibrary?: boolean;
}

/** Keep in sync with `PROD_API_URL` in `tests/vitepress/.vitepress/theme/index.ts`. */
const PROD_API_URL = "https://charts-api.stockindicators.dev";

const defaultApi = import.meta.env.PROD ? PROD_API_URL : "http://localhost:8787";

export const env: EnvConfig = {
  production: import.meta.env.PROD,
  api: import.meta.env.VITE_API_URL ?? defaultApi,
  useChartLibrary: false
};
