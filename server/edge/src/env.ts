export interface Env {
  QUOTES: R2Bucket;

  /** Its id scopes the shared response cache. */
  CF_VERSION_METADATA: WorkerVersionMetadata;

  RATE_LIMITER: RateLimit;

  /** Comma-separated. An entry may use a `*.` subdomain wildcard. */
  ALLOWED_ORIGINS: string;

  /** Comma-separated, such as "SPY,QQQ". */
  QUOTE_SYMBOLS: string;

  /** Days of daily bars to request. */
  QUOTE_HISTORY_DAYS: string;

  /** Free and paper keys are limited to "iex". */
  ALPACA_FEED?: string;

  PUBLIC_BASE_URL?: string;

  ALPACA_KEY?: string;
  ALPACA_SECRET?: string;
}
