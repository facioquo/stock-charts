/**
 * Indicators for a visitor with no saved setup. `scripts/generate-offline-snapshot.ts` lists the same
 * overrides, so the snapshot holds a file for each.
 */
export const DEFAULT_INDICATORS: ReadonlyArray<{ uiid: string; lookbackPeriods?: number }> = [
  { uiid: "LINEAR", lookbackPeriods: 50 },
  { uiid: "BB" },
  { uiid: "RSI", lookbackPeriods: 5 },
  { uiid: "ADX" },
  { uiid: "SUPERTREND" },
  { uiid: "MACD" },
  { uiid: "MARUBOZU" }
];
