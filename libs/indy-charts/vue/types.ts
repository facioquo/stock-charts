import type { ApiClientConfig } from "../api";
import type { ChartSettings } from "../config";

export type IndyChartsVueApiOptions = ApiClientConfig;

export interface StockIndicatorChartConfig {
  id?: string;
  uiid?: string | undefined;
  title?: string;
  params?: Record<string, number>;
  results?: string[];
  barCount?: number;
  quoteCount?: number;
  /**
   * Which frames to reserve before the listings load, to avoid a layout shift. The listing's own
   * `chartType` always decides how the chart is drawn.
   */
  chartType?: "overlay" | "oscillator";
  /**
   * Companion indicators drawn in the same chart: overlays on the price panel, oscillators as panes below
   * it. The `with` prop takes precedence.
   */
  with?: string | string[];
  /** Background of annotations and axis labels in this chart. */
  background?: string;
}

export type StockIndicatorChartRegistry = Record<string, StockIndicatorChartConfig>;

/** Whether a chart shows hover tooltips when `defaults.showTooltips` is unset. */
export const DEFAULT_SHOW_TOOLTIPS = false;

export interface IndyChartsVueDefaults {
  indicator?: string;
  barCount?: number;
  quoteCount?: number;
  /** Show hover tooltips. Off unless set. */
  showTooltips?: boolean;
  showRightAxisLabels?: boolean;
  /** Name each line of a multi-line oscillator pane in its legend. Off unless set. */
  showSeriesLegend?: boolean;
}

export interface IndyChartsVueThemeOptions {
  isDarkTheme?: boolean;
  /** Follow VitePress's dark mode toggle. */
  observeVitePressDarkMode?: boolean;
  /** Background of annotations and axis labels in dark mode. */
  darkBackground?: string;
  /** Background of annotations and axis labels in light mode. */
  lightBackground?: string;
}

export interface IndyChartsVueOptions {
  api: IndyChartsVueApiOptions;
  defaults?: IndyChartsVueDefaults;
  theme?: IndyChartsVueThemeOptions;
  indicators?: StockIndicatorChartRegistry;
}

export interface StockIndicatorChartProps {
  indicator?: string;
  /**
   * Identifies this chart: the root element id and the `data-testid` prefix
   * (`stock-indicator-chart-<slug(id)>`) derive from it. Defaults to `config.id`, then `indicator`. Give
   * each instance its own id when a page shows the same indicator twice, and do not change it after mount.
   */
  id?: string;
  config?: StockIndicatorChartConfig;
  barCount?: number;
  withOverlay?: boolean;
  /**
   * Companion indicators drawn in the same chart, sharing its x-axis: overlays on the price panel,
   * oscillators as panes below it. Takes precedence over `config.with`.
   *
   * Example: `<StockIndicatorChart indicator="bb" with="bbPctB" />`.
   */
  with?: string | string[];
  /** Background of annotations and axis labels in this chart. */
  background?: string;
}

export type StockIndicatorChartPhase = "idle" | "loading" | "ready" | "empty" | "error";

export function chartSettingsFromOptions(
  options: IndyChartsVueOptions,
  isDarkTheme: boolean,
  background?: string
): ChartSettings {
  const themeBg = isDarkTheme ? options.theme?.darkBackground : options.theme?.lightBackground;
  return {
    isDarkTheme,
    showTooltips: options.defaults?.showTooltips ?? DEFAULT_SHOW_TOOLTIPS,
    showRightAxisLabels: options.defaults?.showRightAxisLabels,
    showSeriesLegend: options.defaults?.showSeriesLegend,
    // An empty string counts as absent, matching getThemeColors.
    background: background === undefined || background === "" ? themeBg : background
  };
}
