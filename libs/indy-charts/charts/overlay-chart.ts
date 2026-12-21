import { Chart, type ChartData, type ChartDataset, type ScatterDataPoint } from "chart.js";

import { type ScaleValue } from "chartjs-plugin-annotation";

import {
  applyFinancialElementTheme,
  buildCandlestickDataset,
  buildFinancialChartOptions,
  buildVolumeDataset,
  getFinancialPalette
} from "@facioquo/chartjs-chart-financial";

import { processQuoteData } from "../data/transformers";
import { baseOverlayConfig, baseOverlayOptions } from "../config/overlay";
import {
  LEGEND_FONT_SIZE,
  commonLegendAnnotation,
  legendSwatchAnnotation,
  measureLegendText
} from "../config/annotations";
import {
  LEGEND_BLOCK_MAX_WIDTH,
  LEGEND_BOTTOM_GAP,
  LEGEND_ENTRY_GAP,
  LEGEND_INLINE_TOP,
  LEGEND_ROW_HEIGHT,
  LEGEND_SWATCH_WIDTH,
  layoutLegend
} from "../config/legend";
import {
  type ChartSettings,
  type IndicatorResult,
  type IndicatorSelection,
  type Bar
} from "../config/types";

const CHART_TYPES = {
  OVERLAY: "overlay"
} as const;

export class OverlayChart {
  private _chart: Chart | undefined;
  private volumeAxisSize = 0;
  private _latestLegendSelections: IndicatorSelection[] = [];

  /**
   * Underlying Chart.js instance. Exposed read-only — assigning to this field
   * is a TypeScript error. Read access (theme tweaks, dataset inspection) is
   * supported. **Do not call `chart.destroy()` directly** — use
   * {@link OverlayChart.destroy} so library-level state (legend selections,
   * volume-axis cache) is released alongside the Chart.js teardown.
   */
  get chart(): Chart | undefined {
    return this._chart;
  }

  constructor(
    private readonly ctx: CanvasRenderingContext2D | HTMLCanvasElement,
    private settings: ChartSettings
  ) {}

  /**
   * Initialize the overlay chart with quote data.
   * Returns the full-resolution datasets for use in dynamic slicing.
   */
  render(quotes: Bar[], extraBars: number = 6): ChartDataset[] {
    const palette = getFinancialPalette(this.settings.isDarkTheme ? "dark" : "light");
    applyFinancialElementTheme(palette);

    const { priceData, volumeAxisSize } = processQuoteData(quotes);
    this.volumeAxisSize = volumeAxisSize;

    const chartData: ChartData = {
      datasets: [
        buildCandlestickDataset(priceData, palette.candleBorder),
        buildVolumeDataset(quotes, extraBars, palette)
      ]
    };

    const chartConfig = baseOverlayConfig(volumeAxisSize, this.settings);
    chartConfig.options = buildFinancialChartOptions(chartConfig.options ?? {});
    chartConfig.data = chartData;

    // Re-anchor annotations after Chart.js ResizeObserver has committed the
    // OHLC-derived scale bounds. queueMicrotask defers until after the
    // synchronous chart.update('resize') call completes, avoiding re-entrancy.
    chartConfig.options.onResize = this._onResize;

    if (this._chart) this._chart.destroy();
    this._chart = new Chart(this.ctx, chartConfig);

    // Return deep copy of datasets for dynamic slicing (structuredClone preserves NaN)
    return structuredClone(chartData.datasets);
  }

  /**
   * Build full-history datasets without creating a chart.
   * Use when the chart was initialized with a sliced view but the full
   * dataset is needed so setBarCount() can re-slice across the entire history.
   */
  buildFullDatasets(allQuotes: Bar[], extraBars: number = 6): ChartDataset[] {
    const palette = getFinancialPalette(this.settings.isDarkTheme ? "dark" : "light");
    const { priceData } = processQuoteData(allQuotes);
    const datasets: ChartDataset[] = [
      buildCandlestickDataset(priceData, palette.candleBorder),
      buildVolumeDataset(allQuotes, extraBars, palette)
    ];
    return structuredClone(datasets);
  }

  addIndicatorDatasets(results: IndicatorResult[]): void {
    if (!this._chart) return;
    const chart = this._chart;
    results.forEach((r: IndicatorResult) => {
      chart.data.datasets.push(r.dataset);
    });
    this._chart.update("none");
  }

  removeIndicatorDatasets(results: IndicatorResult[]): void {
    if (!this._chart) return;
    const chart = this._chart;
    results.forEach((result: IndicatorResult) => {
      const dx = chart.data.datasets.indexOf(result.dataset, 0);
      if (dx !== -1) {
        chart.data.datasets.splice(dx, 1);
      }
    });
    this._chart.update("none");
  }

  /**
   * Re-stack the given indicator datasets in the order supplied, after the
   * price and volume datasets. Chart.js draws the lowest (`order`, index) last,
   * on top, so among datasets with the same `order` earlier ones draw over
   * later ones.
   */
  reorderIndicatorDatasets(results: IndicatorResult[]): void {
    if (!this._chart) return;
    const datasets = this._chart.data.datasets;
    const ordered = results.map((result) => result.dataset);
    const rest = datasets.filter((dataset) => !ordered.some((moved) => moved === dataset));
    datasets.splice(0, datasets.length, ...rest, ...ordered);
    this._chart.update("none");
  }

  /**
   * Show or hide the main price candlestick dataset (index 0 — the same
   * invariant `applySlicedData` relies on). Used when a candle-rendered
   * overlay indicator (e.g. Heikin-Ashi) replaces the raw price candles:
   * the transform sits at nearly the same prices, so drawing both just
   * occludes the two series. Hidden datasets are excluded from y-scale
   * bounds and tooltips, so the replacement series drives both.
   */
  setPriceVisibility(visible: boolean): void {
    if (!this._chart) return;
    const price = this._chart.data.datasets[0];
    if (!price || price.type !== "candlestick") return;
    price.hidden = !visible;
    this._chart.update("none");
  }

  updateLegends(overlaySelections: IndicatorSelection[]): void {
    if (!this._chart) return;
    if (!this._chart.scales["x"] || !this._chart.scales["y"]) return;

    this._latestLegendSelections = overlaySelections;
    this._applyLegendAnnotations();
  }

  private readonly _onResize = (): void => {
    if (this._latestLegendSelections.length === 0) return;
    queueMicrotask(() => {
      this._applyLegendAnnotations();
    });
  };

  /**
   * Lay the legend out in a block above the plot: the block's height becomes
   * the chart's top padding, so entries never cover candles or lines. Each
   * entry is a series-coloured swatch plus a label in the theme text colour.
   */
  private _applyLegendAnnotations(): void {
    if (!this._chart) return;
    if (!this._chart.scales["x"] || !this._chart.scales["y"]) return;

    const xPos: ScaleValue = this._chart.scales["x"].min;
    let yPos: ScaleValue = this._chart.scales["y"].max;

    // Selection order, so the legend matches the order indicators were added in.
    const listed = this._latestLegendSelections
      .filter((x) => x.chartType === CHART_TYPES.OVERLAY)
      .filter((selection) => selection.results.length > 0 && selection.results[0] !== undefined);

    const options = this._chart.options;
    if (!options.plugins?.annotation) return;

    if (this._chart.width > LEGEND_BLOCK_MAX_WIDTH) {
      // Judge overlap on the unpadded plot the in-plot legend would sit on.
      yPos = this._dropLegendBlock() ?? yPos;
      if (!this._inlineLegendCoversData(listed)) {
        this._applyInlineLegend(listed, xPos, yPos);
        return;
      }
    }

    const { slots, height } = layoutLegend(
      listed.map((selection) => selection.label),
      (label) => measureLegendText(this._chart?.ctx, label),
      this._legendWidth()
    );

    // Untyped callers can configure a null padding, so read it as unknown.
    const padding: unknown = (options.layout ??= {}).padding;
    options.layout.padding =
      typeof padding === "object" && padding !== null
        ? { ...padding, top: height }
        : { top: height, left: 1, bottom: 0, right: 1 };

    // Row centres sit above the plot top (yPos), inside the reserved padding.
    const rowCentre = (row: number): number =>
      row * LEGEND_ROW_HEIGHT + LEGEND_ROW_HEIGHT / 2 - height;

    // The padding changes the plot height, which can move the y-axis max the legend anchors to.
    this._chart.update("none");
    yPos = this._chart.scales["y"].max;

    options.plugins.annotation.annotations = listed.flatMap((selection, index) => {
      const slot = slots[index];
      const firstResult = selection.results[0];
      if (!slot || !firstResult) return [];

      const label = commonLegendAnnotation(
        selection.label,
        xPos,
        yPos,
        rowCentre(slot.row),
        this.settings
      );
      label.id = "legend" + (index + 1).toString();
      label.xAdjust = slot.x + LEGEND_SWATCH_WIDTH;

      const swatch = legendSwatchAnnotation(
        firstResult.color,
        xPos,
        yPos,
        rowCentre(slot.row),
        slot.x,
        this.settings
      );
      swatch.id = label.id + "-swatch";

      return [swatch, label];
    });

    this._chart.update("none");
  }

  /**
   * Remove the legend block's top padding. Returns the new y-axis max when the
   * plot grew, since a taller plot can move it; otherwise undefined.
   */
  private _dropLegendBlock(): number | undefined {
    const chart = this._chart;
    if (!chart) return undefined;
    const options = chart.options;

    // Untyped callers can configure a null padding, so read it as unknown.
    const padding: unknown = (options.layout ??= {}).padding;
    const hadBlock =
      typeof padding === "object" && padding !== null && "top" in padding && padding.top !== 0;
    options.layout.padding =
      typeof padding === "object" && padding !== null
        ? { ...padding, top: 0 }
        : { top: 0, left: 1, bottom: 0, right: 1 };

    if (!hadBlock) return undefined;
    chart.update("none");
    return chart.scales["y"]?.max;
  }

  /**
   * Whether in-plot legend rows for these entries would cover a drawn point:
   * a candle's high, a line point, or a bar top inside the box the rows take
   * at the plot's top-left. Reads laid-out element pixels, so call it on the
   * unpadded plot.
   */
  private _inlineLegendCoversData(listed: IndicatorSelection[]): boolean {
    const chart = this._chart;
    // A chart not yet laid out has no chartArea, although Chart.js types it as always set.
    const area = chart?.chartArea;
    if (!chart || !area || listed.length === 0) return false;

    const widest = Math.max(
      ...listed.map((selection) => measureLegendText(chart.ctx, selection.label))
    );
    const right = area.left + widest + LEGEND_ENTRY_GAP;
    const bottom =
      area.top +
      LEGEND_INLINE_TOP +
      LEGEND_ROW_HEIGHT * (listed.length - 1) +
      LEGEND_FONT_SIZE +
      LEGEND_BOTTOM_GAP;

    return chart.data.datasets.some(
      (_, index) =>
        chart.isDatasetVisible(index) &&
        chart.getDatasetMeta(index).data.some((element) => {
          if (element.x < area.left || element.x > right) return false;
          // Candles reach up to their high, which sits above their body's y.
          const { high } = element as { high?: unknown };
          const top = typeof high === "number" ? Math.min(high, element.y) : element.y;
          return top < bottom;
        })
    );
  }

  /** Wide charts: one coloured label per entry over the plot's top-left, no reserved padding. */
  private _applyInlineLegend(
    listed: IndicatorSelection[],
    xPos: ScaleValue,
    initialYPos: ScaleValue
  ): void {
    const chart = this._chart;
    const options = chart?.options;
    if (!chart || !options?.plugins?.annotation) return;

    // Dropping the block's padding makes the plot taller, which can move the y-axis max.
    const yPos = this._dropLegendBlock() ?? initialYPos;

    options.plugins.annotation.annotations = listed.map((selection, index) => {
      const annotation = commonLegendAnnotation(
        selection.label,
        xPos,
        yPos,
        LEGEND_INLINE_TOP + LEGEND_ROW_HEIGHT * index,
        this.settings
      );
      annotation.id = "legend" + (index + 1).toString();
      const firstResult = selection.results[0];
      if (firstResult) annotation.color = firstResult.color;
      return annotation;
    });

    chart.update("none");
  }

  /** Entries start at the plot's left edge and must stay clear of the right-hand axis labels. */
  private _legendWidth(): number {
    const chart = this._chart;
    if (!chart) return 0;
    const area = chart.chartArea as { left: number; right: number } | undefined;
    return area ? area.right - area.left : chart.width;
  }

  updateTheme(settings: ChartSettings): void {
    this.settings = settings;
    if (!this._chart) return;

    applyFinancialElementTheme(getFinancialPalette(settings.isDarkTheme ? "dark" : "light"));

    // Set the handler before assigning: Chart.js returns its resolver, not this object, from `options`.
    const options = buildFinancialChartOptions(baseOverlayOptions(this.volumeAxisSize, settings));
    options.onResize = this._onResize;
    this._chart.options = options;
    this._chart.update("none");
  }

  /**
   * Apply sliced datasets from pre-computed full datasets. `endIndex` is
   * exclusive; omit it to run to the newest bar and its extra bars.
   */
  applySlicedData(fullMainDatasets: ChartDataset[], startIndex: number, endIndex?: number): void {
    if (!this._chart) return;

    // Price dataset (candlestick - index 0)
    const fullPrice = fullMainDatasets[0];
    const currentPrice = this._chart.data.datasets[0];
    if (fullPrice && currentPrice && fullPrice.type === "candlestick") {
      currentPrice.data = [...fullPrice.data.slice(startIndex, endIndex)];
    }

    // Volume dataset (bar - index 1)
    const fullVolume = fullMainDatasets[1];
    const currentVolume = this._chart.data.datasets[1];
    if (fullVolume && currentVolume && fullVolume.type === "bar") {
      currentVolume.data = [...fullVolume.data.slice(startIndex, endIndex)];
      if (fullVolume.backgroundColor && Array.isArray(fullVolume.backgroundColor)) {
        currentVolume.backgroundColor = [
          ...(fullVolume.backgroundColor as string[]).slice(startIndex, endIndex)
        ];
      }
    }

    this.fitVolumeAxis();

    // Match OscillatorChart.applySlicedData which also uses "none" — both charts
    // share the same setBarCount() trigger, so they must update with identical
    // semantics to avoid one snapping while the other transitions.
    this._chart.update("none");
  }

  /**
   * Size the volume axis from the bars now on screen, the way render() sizes it
   * from its initial window, so a pan or zoom never leaves the bars clipped or
   * flattened against a maximum measured on a different stretch of history.
   */
  private fitVolumeAxis(): void {
    const volumeAxis = this._chart?.options.scales?.["volumeAxis"];
    const volume = this._chart?.data.datasets[1];
    if (!volumeAxis || volume?.type !== "bar") return;

    const sizes = (volume.data as ScatterDataPoint[]).flatMap((point) =>
      typeof point.y === "number" && Number.isFinite(point.y) ? [point.y] : []
    );
    const mean = sizes.length > 0 ? sizes.reduce((sum, y) => sum + y, 0) / sizes.length : 0;

    this.volumeAxisSize = 20 * mean || 0;
    volumeAxis.max = this.volumeAxisSize;
  }

  resize(): void {
    if (!this._chart) return;
    this._chart.resize();
    this._chart.update("resize");
  }

  /**
   * Tear down this OverlayChart and its underlying Chart.js instance. Releases
   * the cached legend selections, the volume-axis cache, and the Chart.js
   * canvas binding. Always call this from your component's unmount hook — not
   * `chart.destroy()`, which leaves library-level state orphaned.
   */
  destroy(): void {
    if (this._chart) {
      this._chart.destroy();
      this._chart = undefined;
    }
    this._latestLegendSelections = [];
    this.volumeAxisSize = 0;
  }
}
