/**
 * Scheduled quote refresh — the replacement for the Azure Functions timer
 * trigger that previously wrote daily bars to Blob Storage.
 *
 * Runs entirely in the Workers runtime and never touches the API container, so
 * refreshing quotes does not wake (or bill) it.
 */

import type { Env } from "./env";

const ALPACA_BARS_URL = "https://data.alpaca.markets/v2/stocks/bars";

/** Alpaca is queried up to this recently; the free feed lags real time. */
export const FEED_DELAY_MINUTES = 16;

/** Defensive bound on pagination; ~800 daily bars fit in a single page. */
const MAX_PAGES = 10;

/**
 * Weekdays a dataset may miss before it is reported stale. One is allowed so a
 * single market holiday does not raise a false alarm.
 */
export const STALE_AFTER_MISSED_WEEKDAYS = 2;

const DAY_MS = 24 * 60 * 60_000;

/** A single daily bar as returned by Alpaca. */
interface AlpacaBar {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

interface AlpacaBarsResponse {
  bars?: Record<string, AlpacaBar[]>;
  next_page_token?: string | null;
}

/**
 * The stored dataset shape.
 *
 * PascalCase is load-bearing: the API deserializes with default
 * `JsonSerializerOptions`, which is case-sensitive, so camelCase keys would
 * parse into default-valued bars rather than failing loudly. The shared fixture
 * `server/quote-dataset.contract.json` pins this on both sides.
 */
export interface StoredBar {
  Timestamp: string;
  Open: number;
  High: number;
  Low: number;
  Close: number;
  Volume: number;
}

export function toStoredBars(bars: AlpacaBar[]): StoredBar[] {
  return bars
    .map((bar) => ({
      Timestamp: bar.t,
      Open: bar.o,
      High: bar.h,
      Low: bar.l,
      Close: bar.c,
      Volume: bar.v
    }))
    .sort((a, b) => a.Timestamp.localeCompare(b.Timestamp));
}

/** Object name a symbol's dataset is stored under. */
export function datasetKey(symbol: string): string {
  return `${symbol}-DAILY.json`;
}

/**
 * Counts the weekdays after the newest bar's UTC date, up to and including
 * yesterday's. Daily bars are stamped at the session's 04:00Z, so the UTC date
 * is the session date. Today is never counted: its bar may not exist yet.
 * Market holidays are not known here, which is what the allowance in
 * {@link STALE_AFTER_MISSED_WEEKDAYS} is for.
 */
export function missedWeekdays(newestBar: string, now: Date): number {
  const newest = Date.parse(newestBar);

  if (Number.isNaN(newest)) {
    throw new Error(`Unparseable bar timestamp: ${newestBar}`);
  }

  const today = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  let missed = 0;

  for (let day = Math.floor(newest / DAY_MS) * DAY_MS + DAY_MS; day < today; day += DAY_MS) {
    const weekday = new Date(day).getUTCDay();

    if (weekday !== 0 && weekday !== 6) {
      missed++;
    }
  }

  return missed;
}

/** True when a dataset ending at `newestBar` has stopped advancing. */
export function isStale(newestBar: string, now: Date): boolean {
  return missedWeekdays(newestBar, now) >= STALE_AFTER_MISSED_WEEKDAYS;
}

/**
 * Names the symbols whose stored dataset is missing, empty, or stale. Reads
 * what R2 holds rather than what this run fetched, so a symbol the run
 * skipped is judged by the data the API will actually serve.
 */
export async function staleDatasets(env: Env, symbols: string[], now: Date): Promise<string[]> {
  const stale: string[] = [];

  for (const symbol of symbols) {
    const object = await env.QUOTES.get(datasetKey(symbol));
    const bars = object === null ? [] : await object.json<StoredBar[]>();
    const newest = bars.at(-1)?.Timestamp;

    if (newest === undefined || isStale(newest, now)) {
      console.error(`Stale quote dataset: ${datasetKey(symbol)} ends at ${newest ?? "nothing"}`);
      stale.push(symbol);
    }
  }

  return stale;
}

async function fetchBars(
  env: Env,
  symbols: string[],
  from: Date,
  into: Date
): Promise<Record<string, AlpacaBar[]>> {
  const collected: Record<string, AlpacaBar[]> = {};
  let pageToken: string | null | undefined;
  let page = 0;

  do {
    const url = new URL(ALPACA_BARS_URL);
    url.searchParams.set("symbols", symbols.join(","));
    url.searchParams.set("timeframe", "1Day");
    url.searchParams.set("start", from.toISOString());
    url.searchParams.set("end", into.toISOString());
    url.searchParams.set("limit", "10000");
    url.searchParams.set("feed", env.ALPACA_FEED ?? "iex");

    if (pageToken != null) {
      url.searchParams.set("page_token", pageToken);
    }

    const response = await fetch(url, {
      headers: {
        "APCA-API-KEY-ID": env.ALPACA_KEY ?? "",
        "APCA-API-SECRET-KEY": env.ALPACA_SECRET ?? "",
        accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`Alpaca responded ${String(response.status)}: ${await response.text()}`);
    }

    const payload = await response.json<AlpacaBarsResponse>();

    for (const [symbol, bars] of Object.entries(payload.bars ?? {})) {
      collected[symbol] = [...(collected[symbol] ?? []), ...bars];
    }

    pageToken = payload.next_page_token;
    page += 1;
  } while (pageToken != null && pageToken !== "" && page < MAX_PAGES);

  // Reaching the bound means the dataset would be written truncated, silently
  // shortening chart history. ~800 daily bars fit in one page, so this should
  // never fire — say so loudly if it does rather than publish partial data.
  if (pageToken != null && pageToken !== "") {
    throw new Error(
      `Alpaca pagination exceeded ${String(MAX_PAGES)} pages; refusing to publish a truncated dataset`
    );
  }

  return collected;
}

/**
 * Refreshes every configured symbol's dataset in R2.
 *
 * Missing credentials are not an error: the API falls back to its bundled
 * backup dataset, which is what keeps the demo working for contributors who
 * have not configured Alpaca. This mirrors the previous Functions behaviour.
 */
export async function refreshQuotes(env: Env): Promise<void> {
  if (!env.ALPACA_KEY || !env.ALPACA_SECRET) {
    console.warn(
      "Alpaca credentials not configured. Quote refresh skipped - the API will serve backup data."
    );
    return;
  }

  const symbols = env.QUOTE_SYMBOLS.split(",")
    .map((symbol) => symbol.trim().toUpperCase())
    .filter((symbol) => symbol.length > 0);

  const historyDays = Number.parseInt(env.QUOTE_HISTORY_DAYS, 10) || 800;
  const into = new Date(Date.now() - FEED_DELAY_MINUTES * 60_000);
  const from = new Date(into.getTime() - historyDays * DAY_MS);

  const barsBySymbol = await fetchBars(env, symbols, from, into);

  const results = await Promise.allSettled(
    symbols.map(async (symbol) => {
      const bars = barsBySymbol[symbol];

      if (bars === undefined || bars.length === 0) {
        console.warn(`Skipping ${symbol}: Alpaca returned no bars`);
        return;
      }

      const key = datasetKey(symbol);
      const body = JSON.stringify(toStoredBars(bars));

      // An unchanged dataset is not rewritten, so the object's upload time is
      // when its content last changed. The shared response cache relies on
      // that to keep serving results computed from the current data.
      const current = await env.QUOTES.get(key);

      if (current !== null && (await current.text()) === body) {
        console.log(`Unchanged dataset: ${key} (${String(bars.length)} bars)`);
        return;
      }

      await env.QUOTES.put(key, body, {
        httpMetadata: { contentType: "application/json" }
      });
      console.log(`Updated dataset: ${key} (${String(bars.length)} bars)`);
    })
  );

  // One symbol's R2 write failing must not prevent the others from being
  // published. Every rejection is logged individually before the failure is
  // reported to the caller, so a failed cron invocation still reflects that
  // at least one symbol did not update.
  const failedSymbols: string[] = [];

  // allSettled preserves input order, so each result lines up with its symbol.
  symbols.forEach((symbol, index) => {
    const result = results.at(index);

    if (result?.status === "rejected") {
      failedSymbols.push(symbol);
      console.error(`Failed to update dataset for ${symbol}:`, result.reason);
    }
  });

  if (failedSymbols.length > 0) {
    throw new Error(`Failed to refresh dataset(s) for: ${failedSymbols.join(", ")}`);
  }

  // A run can succeed and still leave a dataset behind: Alpaca can answer with
  // no new bars, or with none at all for a symbol. Failing the invocation is
  // what makes a stalled dataset visible instead of silently served.
  const stale = await staleDatasets(env, symbols, new Date());

  if (stale.length > 0) {
    throw new Error(`Quote dataset(s) not advancing for: ${stale.join(", ")}`);
  }
}
