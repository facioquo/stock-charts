import type { ApiContainer } from "./container";

/** Bindings, vars, and secrets declared in wrangler.jsonc. */
export interface Env {
  /** Where a cache miss is computed: in this Worker unless set to `container`. */
  API_HOST?: string;

  /** Durable Object namespace backing the API container, used when `API_HOST` is `container`. */
  API: DurableObjectNamespace<ApiContainer>;

  /** Quote datasets written by the scheduled refresh. */
  QUOTES: R2Bucket;

  /** The deployed Worker version; its id scopes the shared response cache. */
  CF_VERSION_METADATA: WorkerVersionMetadata;

  /** Per-IP rate limiter guarding the cache-miss path. */
  RATE_LIMITER: RateLimit;

  /** Comma-separated CORS allow list. Entries may use a `*.` subdomain wildcard. */
  ALLOWED_ORIGINS: string;

  /** Comma-separated symbols to refresh, e.g. "SPY,QQQ". */
  QUOTE_SYMBOLS: string;

  /** Days of daily-bar history to request from Alpaca. */
  QUOTE_HISTORY_DAYS: string;

  /** Alpaca market data feed. Free and paper keys are limited to "iex". */
  ALPACA_FEED?: string;

  /**
   * Public origin the API is served at, which the indicator catalog's endpoint
   * URLs start with.
   */
  PUBLIC_BASE_URL?: string;

  /** Alpaca credentials, set with `wrangler secret put`. Absent is tolerated. */
  ALPACA_KEY?: string;
  ALPACA_SECRET?: string;
}
