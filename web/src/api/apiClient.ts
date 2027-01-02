import { createApiClient, fetchOfflineSnapshot } from "@facioquo/indy-charts";
import type {
  IndicatorListing,
  IndicatorParam,
  IndicatorSelection,
  Bar
} from "@facioquo/indy-charts";

import { env } from "../config/env";

/** Where the committed snapshot is served; `pnpm run generate:offline-snapshot` writes it. */
export const SNAPSHOT_URL = "/data/chart-api";

/** `status` is the HTTP status, or `0` for a network failure. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly url: string,
    /** Raw response body text, when present (e.g. a validation message). */
    readonly body?: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** A selection and the catalog entry that defines how to request it. */
export interface SelectionRequest {
  selection: IndicatorSelection;
  listing: IndicatorListing;
}

/** One entry of a `GET /indicators/batch` response. */
interface BatchItem {
  /** The `s` value this item answers; absent from servers that answer strictly in request order. */
  selection?: string;
  status: number;
  data?: unknown;
  error?: string;
}

/**
 * Human-readable message for an API failure. Prefers the response body, which carries the API's
 * parameter validation messages.
 */
export function describeApiError(error: unknown): string {
  if (error instanceof ApiError) return error.body ?? error.message;
  if (error instanceof Error) return error.message;
  return "Unexpected error";
}

/** Most selections per batch request; matches the API's cap. */
export const BATCH_SIZE = 20;

/** Statuses meaning the backend will not answer a batch request, now or at this size. */
export const BATCH_REFUSED: ReadonlySet<number> = new Set([400, 404, 405, 413, 414]);

/**
 * Client for the .NET API. When the API cannot answer, quotes, listings, and rows come from the snapshot
 * at {@link SNAPSHOT_URL}. Once quotes fall back, `isBackupActive` stays on until {@link resetBackup}, so one
 * page load never mixes snapshot candles with live rows, or live candles with snapshot rows.
 *
 * Beside live quotes, an indicator that fails on the network or with a 502, 503, or 504 returns `[]`,
 * which draws as gaps. Any other error is thrown.
 */
export class ApiClient {
  private backupActive = false;
  /** Cleared when the backend refuses the batch route. */
  private batchSupported = true;
  /** Reads the live API, then the snapshot; the snapshot answering turns on backup mode. */
  private readonly snapshotClient = createApiClient({
    baseUrl: env.api,
    retry: { maxAttempts: 2, baseDelayMs: 250 },
    offlineFallback: { baseUrl: SNAPSHOT_URL },
    onOffline: (context) => {
      if (context === "quotes") this.backupActive = true;
      console.warn(`Backend API unavailable, using the offline snapshot for ${context}`);
    }
  });

  get isBackupActive(): boolean {
    return this.backupActive;
  }

  /** Starts a load with live data expected; the load turns backup mode on if the snapshot answers. */
  resetBackup(): void {
    this.backupActive = false;
  }

  async getQuotes(): Promise<Bar[]> {
    return this.snapshotClient.getQuotes();
  }

  async getListings(): Promise<IndicatorListing[]> {
    return this.snapshotClient.getListings();
  }

  async getSelectionData(
    selection: IndicatorSelection,
    listing: IndicatorListing
  ): Promise<unknown[]> {
    const params = new URLSearchParams();
    selection.params.forEach((p: IndicatorParam) => {
      params.set(p.paramName, String(p.value));
    });
    const url = this.buildApiUrl(listing.endpoint, params);

    // Live rows carry current dates, which would not match snapshot candles.
    if (this.backupActive) {
      const rows = await fetchOfflineSnapshot({
        snapshotBaseUrl: SNAPSHOT_URL,
        apiBaseUrl: env.api,
        requestUrl: url
      });
      if (Array.isArray(rows)) return rows as unknown[];
      console.warn("No snapshot rows for indicator", { uiid: selection.uiid });
      return [];
    }

    try {
      return await this.getJson<unknown[]>(url);
    } catch (error) {
      if (!this.isTransientBackendUnavailable(error)) {
        throw error;
      }
      // Snapshot rows would not match live candles, so draw gaps instead.
      console.warn("Backend API unavailable, using empty data for indicator", {
        uiid: selection.uiid,
        status: error instanceof ApiError ? error.status : 0
      });
      return [];
    }
  }

  /**
   * Rows for several selections from `GET /indicators/batch`, as one promise per request in request order.
   * The selections one batch request answers settle together. Any other is fetched on its own through
   * {@link getSelectionData}, and settles later.
   */
  getSelectionsData(requests: readonly SelectionRequest[]): Array<Promise<unknown[]>> {
    if (requests.length < 2 || this.backupActive || !this.batchSupported) {
      return requests.map(({ selection, listing }) => this.getSelectionData(selection, listing));
    }

    // One request per chunk, so a list longer than the server's cap still batches.
    const chunks: Array<Promise<Array<BatchItem | undefined> | undefined>> = [];
    for (let start = 0; start < requests.length; start += BATCH_SIZE) {
      const chunk = requests.slice(start, start + BATCH_SIZE);
      chunks.push(this.fetchBatch(chunk));
    }

    return requests.map(async ({ selection, listing }, index) => {
      const chunk = chunks.at(Math.floor(index / BATCH_SIZE));
      const item = (await chunk)?.at(index % BATCH_SIZE);
      if (item?.status === 200 && Array.isArray(item.data)) return item.data as unknown[];
      return this.getSelectionData(selection, listing);
    });
  }

  /** The `s` value naming one request: its route relative to the API base, then its query. */
  private selectionKey({ selection, listing }: SelectionRequest): string {
    const params = new URLSearchParams();
    selection.params.forEach((p: IndicatorParam) => {
      params.set(p.paramName, String(p.value));
    });
    const url = new URL(this.buildApiUrl(listing.endpoint, params));
    const base = new URL(env.api.endsWith("/") ? env.api : `${env.api}/`);
    const name = url.pathname.startsWith(base.pathname)
      ? url.pathname.slice(base.pathname.length)
      : url.pathname;
    return `${name.replace(/^\/+|\/+$/g, "")}${url.search}`;
  }

  /**
   * One slot per request, in request order. An `undefined` slot, or an `undefined` result for the whole
   * batch, sends the caller to per-selection requests.
   */
  private async fetchBatch(
    requests: readonly SelectionRequest[]
  ): Promise<Array<BatchItem | undefined> | undefined> {
    const keys = requests.map((request) => this.selectionKey(request));
    const query = new URLSearchParams();
    keys.forEach((key) => {
      query.append("s", key);
    });

    try {
      const batchUrl = new URL("indicators/batch", env.api.endsWith("/") ? env.api : `${env.api}/`);
      batchUrl.search = query.toString();
      const body = await this.getJson<unknown>(batchUrl.toString());
      if (!Array.isArray(body) || body.length !== requests.length) return undefined;
      const items = body as BatchItem[];
      // Match by echoed selection, since response order is not guaranteed. A response that echoes nothing is
      // read in request order.
      if (!items.some((item) => typeof item.selection === "string")) return items;
      const bySelection = new Map<string, BatchItem>();
      items.forEach((item) => {
        const key = typeof item.selection === "string" ? item.selection.toLowerCase() : undefined;
        if (key !== undefined && !bySelection.has(key)) bySelection.set(key, item);
      });
      return keys.map((key) => bySelection.get(key.toLowerCase()));
    } catch (error) {
      // A retry would fail the same, so stop asking for this session.
      if (error instanceof ApiError && BATCH_REFUSED.has(error.status)) {
        this.batchSupported = false;
      }
      return undefined;
    }
  }

  private async getJson<T>(url: string): Promise<T> {
    let response: Response;
    try {
      response = await fetch(url, { headers: { Accept: "application/json" } });
    } catch (cause) {
      throw new ApiError(cause instanceof Error ? cause.message : "Network error", 0, url);
    }
    if (!response.ok) {
      let body: string | undefined;
      try {
        body = (await response.text()).trim() || undefined;
      } catch {
        // The body may already be consumed.
        body = undefined;
      }
      throw new ApiError(`Request failed: ${String(response.status)}`, response.status, url, body);
    }
    return (await response.json()) as T;
  }

  private buildApiUrl(endpoint: string, params: URLSearchParams): string {
    const baseUrl = env.api.endsWith("/") ? env.api : `${env.api}/`;
    const url = new URL(endpoint, baseUrl);
    params.forEach((value, key) => {
      url.searchParams.set(key, value);
    });
    return url.toString();
  }

  private isTransientBackendUnavailable(error: unknown): boolean {
    if (!(error instanceof ApiError)) return false;
    return (
      error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504
    );
  }
}

export const apiClient = new ApiClient();
