import { type ChartDataset, type ScatterDataPoint } from "chart.js";

import { type FinancialDataPoint } from "../types/financial.types";

/**
 * One data point: `{ x, y }` for line and bar series, `{ x, o, h, l, c }` for candle series. `x` is
 * always a numeric epoch.
 */
export type IndicatorPoint = ScatterDataPoint | FinancialDataPoint;

/** A line, bar, or candlestick series with its data typed as `IndicatorPoint[]`. */
export type IndicatorDataset = ChartDataset<"line" | "bar" | "candlestick", IndicatorPoint[]> & {
  /** True for a dataset that is drawn but is not a reading, so tooltips leave it out. */
  skipTooltip?: boolean;
};

/**
 * An indicator dataset with the per-point style arrays that candlestick-pattern series set. Chart.js
 * declares them on its "line" dataset only.
 */
export type ExtendedChartDataset = IndicatorDataset & {
  pointRotation?: number[];
  pointBackgroundColor?: string[];
  pointBorderColor?: string[];
};

/**
 * An OHLCV bar, mirroring the FacioQuo.Stock.Indicators .NET `Bar` model. `timestamp` accepts a `Date`
 * or an ISO 8601 string, so one type fits in-memory data, JSON fixtures, and wire responses.
 */
export interface Bar {
  timestamp: Date | string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/**
 * One row of indicator data: a `timestamp` and the result fields keyed by `dataName`. Only the
 * CANDLESTICK_PATTERN category reads `candle`, so other fixtures may omit it.
 */
export interface IndicatorDataRow {
  timestamp?: Date | string;
  candle?: Bar;
  [key: string]: unknown; // For dynamic indicator result values
}

export interface ChartSettings {
  isDarkTheme: boolean;
  showTooltips: boolean;
  /** Whether to render mirrored right-axis tick labels. Gridlines render either way. */
  showRightAxisLabels?: boolean | undefined;
  /**
   * Name each line of a multi-line oscillator pane in its legend, after the
   * indicator label. Single-line panes keep the indicator label alone.
   */
  showSeriesLegend?: boolean | undefined;
  /** Overrides the background of annotations and axis labels. */
  background?: string | undefined;
}

export interface IndicatorListing {
  name: string;
  uiid: string;
  legendTemplate: string;
  endpoint: string;
  category: string;
  chartType: string;
  order: number;
  chartConfig: ChartConfig | null;
  parameters: IndicatorParamConfig[];
  results: IndicatorResultConfig[];
}

export interface IndicatorParamConfig {
  displayName: string;
  paramName: string;
  dataType: string;
  defaultValue: number;
  minimum: number;
  maximum: number;
}

export interface IndicatorResultConfig {
  displayName: string;
  tooltipTemplate: string;
  dataName: string;
  dataType: string;
  lineType: string;
  /**
   * Level line (e.g. monthly Pivot Points): the value is flat within a window and steps at each boundary.
   * When set, each window renders as its own segment, without the riser between them.
   */
  segmented?: boolean;
  /**
   * Where a `segmented` line breaks.
   * - `step` (default): when the level changes between adjacent points.
   * - `slope`: when the per-point slope changes between adjacent segments.
   */
  segmentMode?: "step" | "slope";
  stack: string;
  lineWidth: number | null;
  defaultColor: string;
  fill?: ChartFill | null | undefined;
  /**
   * Per-result z-order override (Chart.js `order`: lower draws on top). Defaults to the listing's `order`;
   * the stock-charts API does not emit it.
   */
  order?: number;
}

export interface ChartConfig {
  minimumYAxis: number | null;
  maximumYAxis: number | null;
  thresholds: ChartThreshold[];
}

export interface ChartThreshold {
  value: number;
  color: string;
  style: string;
  fill?: ChartFill | null;
}

export interface ChartFill {
  target: string;
  colorAbove: string;
  colorBelow: string;
}

export interface IndicatorSelection {
  ucid: string;
  uiid: string;
  label: string;
  chartType: string;
  params: IndicatorParam[];
  results: IndicatorResult[];
}

export interface IndicatorParam {
  paramName: string;
  displayName: string;
  minimum: number;
  maximum: number;
  value?: number | undefined;
}

export interface IndicatorResult {
  label: string;
  displayName: string;
  dataName: string;
  color: string;
  lineType: string;
  lineWidth: number;
  order: number;
  dataset: IndicatorDataset;
}
