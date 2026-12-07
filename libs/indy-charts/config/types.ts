import { type ChartDataset, type ScatterDataPoint } from "chart.js";

import { type FinancialDataPoint } from "../types/financial.types";

// CHARTS

/**
 * A single indicator data point: `{ x, y }` for line/bar series, or
 * `{ x, o, h, l, c }` for candle series (lineType "candle"). Both carry a
 * numeric `x` epoch, which is all shared consumers (thresholds, extra-bar
 * padding, window slicing) rely on.
 */
export type IndicatorPoint = ScatterDataPoint | FinancialDataPoint;

/**
 * Indicator datasets are line, bar, or candlestick series. Pinning the data
 * shape lets callers (e.g. createThresholdDataset) read `dataset.data` as
 * `IndicatorPoint[]` without casts, and keeps the shape consistent with
 * `buildDataPoints` / `buildFinancialDataPoints` / `addExtraBars` output.
 */
export type IndicatorDataset = ChartDataset<"line" | "bar" | "candlestick", IndicatorPoint[]> & {
  /** True for a dataset that is drawn but is not a reading, so tooltips leave it out. */
  skipTooltip?: boolean;
};

/**
 * Candlestick-pattern indicators set per-point style arrays
 * (`pointRotation`, `pointBackgroundColor`, `pointBorderColor`). These live on
 * Chart.js's "line" dataset only — the `"line" | "bar"` union in
 * IndicatorDataset narrows them away — so this extension re-adds them as
 * optional for the candlestick-pattern code path. Use IndicatorDataset for
 * everything else.
 */
export type ExtendedChartDataset = IndicatorDataset & {
  pointRotation?: number[];
  pointBackgroundColor?: string[];
  pointBorderColor?: string[];
};

/**
 * Single source of truth for an OHLCV bar, mirroring the
 * FacioQuo.Stock.Indicators .NET `Bar` model. `timestamp` accepts either a
 * `Date` instance or an ISO 8601 string so the same type works for in-memory
 * data, JSON fixtures, and wire responses without a parallel "raw" type.
 * The library normalizes to `Date` at consumption sites that need date
 * arithmetic (see `data/transformers.ts`).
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
 * Indicator data row as returned by the API or supplied as a static fixture.
 * Carries a `timestamp` (string or Date) and an arbitrary set of indicator
 * result fields keyed by `dataName`. `candle` is populated on wire responses
 * and consumed only by the CANDLESTICK_PATTERN category; fixtures for other
 * indicators may omit it.
 */
export interface IndicatorDataRow {
  timestamp?: Date | string;
  candle?: Bar;
  [key: string]: unknown; // For dynamic indicator result values
}

// SETTINGS

export interface ChartSettings {
  isDarkTheme: boolean;
  showTooltips: boolean;
  /**
   * Whether to render mirrored right-axis tick labels.
   * Gridlines still render when disabled.
   */
  showRightAxisLabels?: boolean | undefined;
  /**
   * Name each line of a multi-line oscillator pane in its legend, after the
   * indicator label. Single-line panes keep the indicator label alone.
   */
  showSeriesLegend?: boolean | undefined;
  /** Optional override for annotation and axis-label backdrop background color. */
  background?: string | undefined;
}

// LISTING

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
   * Piecewise-constant level line (e.g. monthly Pivot Points): the value is flat
   * within a window and steps at each boundary. When set, the line renders as a
   * separate horizontal segment per window — the boundary riser is hidden —
   * matching the reference rendering without inserting gap points. Absent
   * (false) for ordinary continuous series.
   */
  segmented?: boolean;
  /**
   * Segmentation strategy when `segmented` is enabled.
   * - `step` (default): break when the level changes between adjacent points.
   * - `slope`: break when the per-point slope changes between adjacent segments.
   */
  segmentMode?: "step" | "slope";
  stack: string;
  lineWidth: number | null;
  defaultColor: string;
  fill?: ChartFill | null | undefined;
  /**
   * Optional per-result z-order override (Chart.js dataset `order`: lower draws
   * on top, higher draws behind). The API does not currently emit this, so it is
   * absent in practice and the series falls back to the listing's `order` (the
   * z-order for the whole indicator). Present here for an eventual per-result
   * override without a breaking type change.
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

// SELECTIONS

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
