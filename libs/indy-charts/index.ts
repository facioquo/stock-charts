/**
 * Framework-agnostic financial charts for price overlays and indicator oscillators, built on Chart.js.
 *
 * ```ts
 * import {
 * ChartManager,
 * createDefaultSelection,
 * setupIndyCharts
 * } from "@facioquo/indy-charts";
 *
 * setupIndyCharts();
 *
 * const manager = new ChartManager({ settings });
 * manager.initializeOverlay(canvas, quotes, 100);
 *
 * const selection = createDefaultSelection(listing);
 * manager.processSelectionData(selection, listing, rows);
 * manager.displaySelection(selection, listing);
 *
 * // An oscillator also needs its own canvas.
 * if (listing.chartType === "oscillator") {
 *   manager.createOscillator(oscillatorCanvas, selection, listing);
 * }
 * ```
 */

export { setupIndyCharts } from "./setup";

export type {
  ChartConfig,
  ChartFill,
  ChartSettings,
  ChartThreshold,
  ExtendedChartDataset,
  IndicatorDataRow,
  IndicatorDataset,
  IndicatorListing,
  IndicatorParam,
  IndicatorParamConfig,
  IndicatorResult,
  IndicatorResultConfig,
  IndicatorSelection,
  Bar,
  ThemeColors
} from "./config";

export {
  baseChartOptions,
  baseDataset,
  baseOscillatorConfig,
  baseOscillatorOptions,
  baseOverlayConfig,
  baseOverlayOptions,
  commonLegendAnnotation,
  defaultXAxisOptions,
  FONT_FAMILY,
  getThemeColors
} from "./config";

export { ChartManager, OverlayChart, OscillatorChart, clampWindow } from "./charts";
export type { BarWindow, ChartManagerConfig } from "./charts";

export {
  clearApiClientCache,
  createApiClient,
  createOfflineSnapshot,
  fetchOfflineSnapshot,
  loadStaticQuotes,
  loadStaticIndicatorData
} from "./api";
export type {
  ApiClient,
  ApiClientConfig,
  FetchOfflineSnapshotOptions,
  OfflineSnapshotFile,
  OfflineSnapshotOptions,
  RetryConfig
} from "./api";

export {
  MIN_BARS,
  applySelectionTokens,
  calculateOptimalBars,
  createDefaultSelection
} from "./helpers";
