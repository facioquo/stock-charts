import type {
  IndicatorListing,
  IndicatorParam,
  IndicatorParamConfig,
  IndicatorResult,
  IndicatorResultConfig,
  IndicatorSelection
} from "../config";

let localCounter = 0;

/**
 * Listings arrive as JSON or from untyped callers, which may omit the arrays
 * `IndicatorListing` declares, so a missing list reads as empty.
 */
function listedOrEmpty<T>(items: readonly T[] | undefined): readonly T[] {
  return items ?? [];
}

/**
 * Generate a unique ID for a chart selection.
 *
 * Uses `crypto.randomUUID()` when available, otherwise falls back to a
 * timestamp-based counter. An optional {@link prefix} is prepended.
 */
function nextId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}${crypto.randomUUID()}`;
  }

  localCounter += 1;
  return `${prefix}${String(Date.now())}-${String(localCounter)}`;
}

/**
 * Create an `IndicatorSelection` from an `IndicatorListing` with default
 * parameter values and empty result datasets.
 *
 * @param listing - The indicator listing that defines available params and results.
 * @param paramOverrides - Optional record mapping `paramName` to a numeric
 *   value that overrides the listing default.
 * @param idPrefix - Optional prefix for the generated unique ID (default `"chart"`).
 * @returns A fully initialized `IndicatorSelection` ready for API data population.
 */
export function createDefaultSelection(
  listing: IndicatorListing,
  paramOverrides?: Record<string, number>,
  idPrefix: string = "chart"
): IndicatorSelection {
  const selection: IndicatorSelection = {
    ucid: nextId(idPrefix),
    uiid: listing.uiid,
    label: listing.legendTemplate,
    chartType: listing.chartType,
    params: [],
    results: []
  };

  // Hydrate default parameters from the listing, applying any overrides.
  listedOrEmpty(listing.parameters).forEach((config: IndicatorParamConfig) => {
    const param: IndicatorParam = {
      paramName: config.paramName,
      displayName: config.displayName,
      minimum: config.minimum,
      maximum: config.maximum,
      value: paramOverrides?.[config.paramName] ?? config.defaultValue
    };

    selection.params.push(param);
  });

  // Hydrate result placeholders with default colors, labels, and empty datasets.
  listedOrEmpty(listing.results).forEach((config: IndicatorResultConfig) => {
    const result: IndicatorResult = {
      label: config.tooltipTemplate,
      color: config.defaultColor,
      dataName: config.dataName,
      displayName: config.displayName,
      lineType: config.lineType,
      lineWidth: typeof config.lineWidth === "number" ? config.lineWidth : 2,
      // Z-order: lower draws on top, higher draws behind (price candles are
      // 75/76), so e.g. Order.BehindPrice (80) renders the series behind the
      // candles. Falls back to the listing's order, which is the z-order for the
      // whole indicator; a result may override it with its own `order`.
      order: config.order ?? listing.order,
      dataset: { type: "line", data: [] }
    };

    selection.results.push(result);
  });

  return selection;
}
