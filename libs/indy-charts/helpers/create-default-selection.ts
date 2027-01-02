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

/** `crypto.randomUUID()` exists only in secure contexts, hence the fallback. */
function nextId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}${crypto.randomUUID()}`;
  }

  localCounter += 1;
  return `${prefix}${String(Date.now())}-${String(localCounter)}`;
}

/**
 * Create an `IndicatorSelection` with the listing's default parameters and empty result datasets.
 *
 * @param paramOverrides - Values by `paramName` that replace the listing's defaults.
 * @param idPrefix - Prefix for the generated id (default `"chart"`).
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

  listedOrEmpty(listing.results).forEach((config: IndicatorResultConfig) => {
    const result: IndicatorResult = {
      label: config.tooltipTemplate,
      color: config.defaultColor,
      dataName: config.dataName,
      displayName: config.displayName,
      lineType: config.lineType,
      lineWidth: typeof config.lineWidth === "number" ? config.lineWidth : 2,
      // Lower draws on top; the price candles are 75 and volume 76, so Order.BehindPrice (80) sits behind both.
      order: config.order ?? listing.order,
      dataset: { type: "line", data: [] }
    };

    selection.results.push(result);
  });

  return selection;
}
