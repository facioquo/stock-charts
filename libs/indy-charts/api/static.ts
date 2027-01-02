import { type Bar, type IndicatorDataRow } from "../config/types";

/**
 * Loads static quote data synchronously, for static site generation or build-time rendering. Returns a
 * new array with every timestamp as a `Date`.
 */
export function loadStaticQuotes(quotes: Bar[]): Bar[] {
  return quotes.map((q, index) => ({
    timestamp: normalizeTimestamp(q.timestamp, index),
    open: q.open,
    high: q.high,
    low: q.low,
    close: q.close,
    volume: q.volume
  }));
}

function normalizeTimestamp(value: Date | string, index: number): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error(`Invalid timestamp at index ${String(index)}: "${value.toString()}"`);
    }
    return value;
  }
  return parseTimestamp(value, index);
}

function parseTimestamp(value: string, index: number): Date {
  const date = new Date(value.trim());
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid timestamp at index ${String(index)}: "${value}"`);
  }
  return date;
}

/** Returns static indicator rows unchanged; the counterpart of {@link loadStaticQuotes}. */
export function loadStaticIndicatorData(data: IndicatorDataRow[]): IndicatorDataRow[] {
  return data;
}
