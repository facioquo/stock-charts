/**
 * Slugifies a chart identifier the way `<StockIndicatorChart>` derives its element id and `data-testid`
 * prefix.
 *
 * @example
 * slug("HtTrendline"); // "httrendline"
 * slug("BB(20, 2)");   // "bb-20-2"
 */
export function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const STOCK_INDICATOR_CHART_TESTID_PREFIX = "stock-indicator-chart";

/**
 * The `data-testid` prefix `<StockIndicatorChart>` gives a chart with this `id` or `indicator`.
 *
 * @example
 * const root = page.locator(`[data-testid="${getTestIdPrefix("RSI")}-root"]`);
 */
export function getTestIdPrefix(idOrIndicator: string): string {
  return `${STOCK_INDICATOR_CHART_TESTID_PREFIX}-${slug(idOrIndicator)}`;
}
