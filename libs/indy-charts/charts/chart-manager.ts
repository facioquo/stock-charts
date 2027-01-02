import { type ChartDataset } from "chart.js";

import {
  type ChartSettings,
  type ExtendedChartDataset,
  type IndicatorDataRow,
  type IndicatorDataset,
  type IndicatorListing,
  type IndicatorResult,
  type IndicatorResultConfig,
  type IndicatorSelection,
  type Bar
} from "../config/types";

import { baseDataset } from "../config/datasets";
import {
  buildDataPoints,
  buildFinancialDataPoints,
  addExtraBars,
  addExtraFinancialBars
} from "../data/transformers";
import { OverlayChart } from "./overlay-chart";
import { OscillatorChart } from "./oscillator-chart";
import { clampWindow, panWindow, zoomWindow, type BarWindow } from "./window";

const EXTRA_BARS = 6;

const CHART_TYPES = {
  OVERLAY: "overlay",
  OSCILLATOR: "oscillator"
} as const;

/** Cache key for the candlestick and volume datasets in `_allProcessedDatasets`; no selection's `ucid` may equal it. */
const OVERLAY_MAIN_KEY = "overlay-main";

export interface ChartManagerConfig {
  settings: ChartSettings;
  extraBars?: number;
}

export class ChartManager {
  private _overlayChart: OverlayChart | undefined;
  private _oscillators = new Map<string, OscillatorChart>();
  private _selections: IndicatorSelection[] = [];
  private _allQuotes: Bar[] = [];
  private _allProcessedDatasets = new Map<string, ChartDataset[]>();
  private _currentBarCount = 250;
  /** Bars between the window's end and the newest bar; 0 anchors to the newest. */
  private _windowOffset = 0;
  private _settings: ChartSettings;
  private extraBars: number;

  /** Update through updateTheme(), which also redraws the charts. */
  get settings(): ChartSettings {
    return { ...this._settings };
  }

  get overlayChart(): OverlayChart | undefined {
    return this._overlayChart;
  }

  get oscillators(): ReadonlyMap<string, OscillatorChart> {
    return this._oscillators;
  }

  get selections(): ReadonlyArray<IndicatorSelection> {
    return this._selections;
  }

  get allQuotes(): ReadonlyArray<Bar> {
    return this._allQuotes;
  }

  get currentBarCount(): number {
    return this._currentBarCount;
  }

  /** Bars between the end of the visible window and the newest bar; 0 anchors to the newest. */
  get windowOffset(): number {
    return this._windowOffset;
  }

  /** History index of the first visible bar; the `start` argument `setWindow` takes. */
  get windowStart(): number {
    return this.sliceStart;
  }

  constructor(config: ChartManagerConfig) {
    this._settings = { ...config.settings };
    this.extraBars = config.extraBars ?? EXTRA_BARS;
  }

  /**
   * Initialize the overlay chart.
   * @param allQuotes - Full quote history
   * @param barCount - Number of bars to display initially
   */
  initializeOverlay(
    ctx: CanvasRenderingContext2D | HTMLCanvasElement,
    allQuotes: Bar[],
    barCount: number
  ): void {
    this._allQuotes = allQuotes;
    this._currentBarCount = this.normalizeBarCount(barCount);
    this._windowOffset = 0;

    this._overlayChart?.destroy();
    this._overlayChart = new OverlayChart(ctx, this._settings);

    // Chart.js keeps the y-axis range of its first render, so start with the visible bars only.
    const slicedQuotes = allQuotes.slice(this.sliceStart);
    this._overlayChart.render(slicedQuotes, this.extraBars);

    // The full history, for setBarCount() to re-slice.
    const fullDatasets = this._overlayChart.buildFullDatasets(allQuotes, this.extraBars);
    this._allProcessedDatasets.set(OVERLAY_MAIN_KEY, fullDatasets);

    // Re-attach registered overlays: displaySelection() skips a ucid it already holds.
    const overlaySelections = this._selections.filter((s) => s.chartType === CHART_TYPES.OVERLAY);
    overlaySelections.forEach((selection) => {
      this.displayOnOverlay(selection);
    });
  }

  /** Build a selection's datasets. Display is a separate step, so the consumer can create its DOM between the two. */
  processSelectionData(
    selection: IndicatorSelection,
    listing: IndicatorListing,
    data: IndicatorDataRow[]
  ): void {
    selection.results.forEach((result: IndicatorResult) => {
      const resultConfig = listing.results.find(
        (x: IndicatorResultConfig) => x.dataName === result.dataName
      );
      if (!resultConfig) return;

      const dataset = baseDataset(result, resultConfig);

      // Candle points read the row's OHLC fields and take their colors from the themed element defaults.
      if (result.lineType === "candle") {
        const candlePoints = buildFinancialDataPoints(data, result);
        addExtraFinancialBars(candlePoints, this.extraBars);
        dataset.data = candlePoints;
        result.dataset = dataset;
        return;
      }

      const { dataPoints, pointColor, pointRotation, hasConditionalColor } = buildDataPoints(
        data,
        result,
        listing
      );
      addExtraBars(dataPoints, this.extraBars);

      // Bars take per-point colors from `backgroundColor`; lines and points from the point color arrays.
      if (hasConditionalColor) {
        const ext = dataset as ExtendedChartDataset;
        if (dataset.type === "bar") {
          ext.backgroundColor = pointColor;
        } else {
          ext.pointRotation = pointRotation;
          ext.pointBackgroundColor = pointColor;
          ext.pointBorderColor = pointColor;
        }
      }

      dataset.data = dataPoints;
      result.dataset = dataset;
    });

    // structuredClone keeps NaN values, which JSON would turn into null.
    this._allProcessedDatasets.set(
      selection.ucid,
      selection.results.map((result) => structuredClone(result.dataset))
    );
  }

  /**
   * Display a processed selection on the appropriate chart.
   *
   * @throws {Error} if `selection.ucid` equals the key reserved for the overlay's own datasets.
   */
  displaySelection(selection: IndicatorSelection, listing: IndicatorListing): void {
    if (selection.ucid === OVERLAY_MAIN_KEY) {
      throw new Error(
        `displaySelection: ucid "${OVERLAY_MAIN_KEY}" is reserved for internal use; ` +
          `pick a different ucid for this selection.`
      );
    }
    if (this._selections.some((s) => s.ucid === selection.ucid)) return;
    this._selections.push(selection);

    if (listing.chartType === CHART_TYPES.OVERLAY) {
      this.displayOnOverlay(selection);
    }
    // The consumer provides an oscillator's canvas through createOscillator().
  }

  /** Slices before adding, so the indicator aligns with the windowed x-axis from the first paint. */
  private displayOnOverlay(selection: IndicatorSelection): void {
    if (!this._overlayChart) return;

    this.sliceOverlaySelection(selection);

    this._overlayChart.addIndicatorDatasets(selection.results);
    this._overlayChart.updateLegends(this._selections);
    this.syncPriceCandleVisibility();
  }

  /**
   * Hide the price candles while a candle-rendered overlay (e.g. Heikin-Ashi) is displayed: both sit at
   * nearly the same prices. Runs after every overlay add or remove, so the state survives re-creation.
   */
  private syncPriceCandleVisibility(): void {
    if (!this._overlayChart) return;
    const hasCandleOverlay = this._selections.some(
      (s) => s.chartType === CHART_TYPES.OVERLAY && s.results.some((r) => r.lineType === "candle")
    );
    this._overlayChart.setPriceVisibility(!hasCandleOverlay);
  }

  /**
   * Create an oscillator chart for a selection. Call it after processSelectionData() and
   * displaySelection(). The chart takes the overlay's current window, so their x-axes align.
   *
   * @throws {Error} if displaySelection() or processSelectionData() has not been called for this selection.
   */
  createOscillator(
    ctx: CanvasRenderingContext2D | HTMLCanvasElement,
    selection: IndicatorSelection,
    listing: IndicatorListing
  ): OscillatorChart {
    // setBarCount() iterates the registered selections, so an unregistered oscillator would never update.
    if (!this._selections.some((s) => s.ucid === selection.ucid)) {
      throw new Error(
        `createOscillator: selection "${selection.ucid}" has not been registered. ` +
          `Call displaySelection() before createOscillator() to ensure setBarCount() ` +
          `can update this oscillator when the window changes.`
      );
    }

    // Checked even without a window, so the failure does not depend on the viewport.
    const fullDatasets = this._allProcessedDatasets.get(selection.ucid);
    if (!fullDatasets) {
      throw new Error(
        `createOscillator: selection "${selection.ucid}" has no processed datasets. ` +
          `Call processSelectionData() before createOscillator() so the oscillator ` +
          `has data to render.`
      );
    }

    this._oscillators.get(selection.ucid)?.destroy();
    const oscillator = new OscillatorChart(ctx, this._settings);
    oscillator.render(selection, listing);
    this._oscillators.set(selection.ucid, oscillator);

    // render() needed the full history for its threshold datasets; this narrows only what is drawn.
    const totalQuotes = this._allQuotes.length;
    if (totalQuotes > 0 && this._currentBarCount < totalQuotes) {
      oscillator.applySlicedData(
        selection,
        fullDatasets as IndicatorDataset[],
        this.sliceStart,
        this.sliceEnd
      );
    }

    return oscillator;
  }

  /**
   * Set the order of the registered selections. Listed ucids come first, in the
   * order given; unknown ucids are ignored and unlisted selections follow in
   * their existing order. For overlay selections the order is the layering
   * (earlier draws over later, among results with the same `order`; bands carry a higher
   * `order` than lines and stay behind them). The caller orders oscillator canvases itself.
   */
  reorderSelections(ucids: readonly string[]): void {
    const byUcid = new Map(this._selections.map((selection) => [selection.ucid, selection]));
    const listed = ucids.flatMap((ucid) => {
      const selection = byUcid.get(ucid);
      byUcid.delete(ucid);
      return selection ? [selection] : [];
    });
    this._selections.splice(0, this._selections.length, ...listed, ...byUcid.values());

    if (!this._overlayChart) return;
    const overlayResults = this._selections
      .filter((selection) => selection.chartType === CHART_TYPES.OVERLAY)
      .flatMap((selection) => selection.results);
    this._overlayChart.reorderIndicatorDatasets(overlayResults);
    this._overlayChart.updateLegends(this._selections);
  }

  removeSelection(ucid: string): void {
    const sx = this._selections.findIndex((x) => x.ucid === ucid);
    if (sx === -1) return;

    const [selection] = this._selections.splice(sx, 1);
    if (!selection) return;
    this._allProcessedDatasets.delete(ucid);

    if (selection.chartType === CHART_TYPES.OVERLAY) {
      if (this._overlayChart) {
        this._overlayChart.removeIndicatorDatasets(selection.results);
        this._overlayChart.updateLegends(this._selections);
        this.syncPriceCandleVisibility();
        this._overlayChart.chart?.update();
      }
    } else {
      const oscillator = this._oscillators.get(ucid);
      if (oscillator) {
        oscillator.destroy();
        this._oscillators.delete(ucid);
      }
    }
  }

  updateTheme(settings: ChartSettings): void {
    this._settings = { ...settings };

    if (this._overlayChart) {
      this._overlayChart.updateTheme(settings);
      this._overlayChart.updateLegends(this._selections);
      this._overlayChart.chart?.update("none");
    }

    this._oscillators.forEach((oscillator, ucid) => {
      oscillator.updateTheme(settings);
      const selection = this._selections.find((s) => s.ucid === ucid);
      if (selection) {
        oscillator.updateLegend(selection);
      }
      oscillator.chart?.update("none");
    });
  }

  /** Show the newest `barCount` bars, for example after a window resize. Clears any pan offset. */
  setBarCount(barCount: number): void {
    if (this._allQuotes.length === 0) return;

    this.applyWindow(this.normalizeBarCount(barCount), 0);
  }

  /**
   * Show `count` bars starting at history index `start`. `count` is clamped to
   * [20, history length] and `start` to [0, length - count].
   */
  setWindow(start: number, count: number): void {
    if (this._allQuotes.length === 0) return;

    this.setClamped(clampWindow(start, count, this._allQuotes.length));
  }

  /**
   * Shift the window by a signed number of bars, stopping at the history ends.
   * Negative moves toward older bars, positive toward the newest.
   */
  panBy(bars: number): void {
    if (this._allQuotes.length === 0) return;

    this.setClamped(panWindow(this.currentWindow, bars, this._allQuotes.length));
  }

  /**
   * Scale the visible bar count by `factor` (>1 zooms out, <1 zooms in) while
   * the bar at `anchor` (0..1 across the window, default 0.5) stays put.
   */
  zoomBy(factor: number, anchor = 0.5): void {
    if (this._allQuotes.length === 0) return;

    this.setClamped(zoomWindow(this.currentWindow, factor, anchor, this._allQuotes.length));
  }

  private get currentWindow(): BarWindow {
    return { start: this.sliceStart, count: this._currentBarCount };
  }

  private get sliceStart(): number {
    return Math.max(0, this._allQuotes.length - this._currentBarCount - this._windowOffset);
  }

  /**
   * Exclusive end index of the plotted points: the visible bars plus `extraBars` trailing slots, so a pan
   * never changes the bar width. `undefined` reads to the end of the dataset.
   */
  private get sliceEnd(): number | undefined {
    if (this._windowOffset === 0) return undefined;
    return Math.min(
      this.sliceStart + this._currentBarCount + this.extraBars,
      this._allQuotes.length + this.extraBars
    );
  }

  private setClamped(window: BarWindow): void {
    this.applyWindow(window.count, this._allQuotes.length - window.start - window.count);
  }

  /** The one slicing path: every pane shows the stored window. */
  private applyWindow(barCount: number, offset: number): void {
    if (barCount === this._currentBarCount && offset === this._windowOffset) return;
    this._currentBarCount = barCount;
    this._windowOffset = offset;

    const startIndex = this.sliceStart;
    const endIndex = this.sliceEnd;

    const fullMainDatasets = this._allProcessedDatasets.get(OVERLAY_MAIN_KEY);
    if (this._overlayChart && fullMainDatasets) {
      this._overlayChart.applySlicedData(fullMainDatasets, startIndex, endIndex);
    }

    let overlayIndicatorsUpdated = false;
    for (const selection of this._selections) {
      if (selection.chartType !== CHART_TYPES.OVERLAY) continue;
      if (this.sliceOverlaySelection(selection)) overlayIndicatorsUpdated = true;
    }

    if (overlayIndicatorsUpdated && this._overlayChart) {
      this._overlayChart.chart?.update("none");
    }

    // The legend anchors to the y-axis max, which indicator data can move.
    this._overlayChart?.updateLegends(this._selections);

    this._selections.forEach((selection) => {
      if (selection.chartType !== CHART_TYPES.OSCILLATOR) return;

      const fullDatasets = this._allProcessedDatasets.get(selection.ucid);
      const oscillator = this._oscillators.get(selection.ucid);
      if (!fullDatasets || !oscillator) return;

      // The cache holds other dataset types only under OVERLAY_MAIN_KEY.
      oscillator.applySlicedData(
        selection,
        fullDatasets as IndicatorDataset[],
        startIndex,
        endIndex
      );
    });
  }

  /**
   * Slice an overlay selection's datasets and per-bar style arrays to the current window. Returns false
   * when the selection has no cached datasets.
   */
  private sliceOverlaySelection(selection: IndicatorSelection): boolean {
    const fullDatasets = this._allProcessedDatasets.get(selection.ucid);
    if (!fullDatasets) return false;

    const startIndex = this.sliceStart;
    const endIndex = this.sliceEnd;

    selection.results.forEach((result, i) => {
      const full = fullDatasets[i] as ExtendedChartDataset | undefined;
      if (full) {
        result.dataset.data = [...full.data.slice(startIndex, endIndex)];
        const ext = result.dataset as ExtendedChartDataset;
        // Chart.js also allows scalar and scriptable values here; the casts only quiet the compiler.
        if (Array.isArray(full.pointBackgroundColor)) {
          ext.pointBackgroundColor = [
            ...(full.pointBackgroundColor as string[]).slice(startIndex, endIndex)
          ];
        }
        if (Array.isArray(full.pointBorderColor)) {
          ext.pointBorderColor = [
            ...(full.pointBorderColor as string[]).slice(startIndex, endIndex)
          ];
        }
        if (Array.isArray(full.pointRotation)) {
          ext.pointRotation = [...(full.pointRotation as number[]).slice(startIndex, endIndex)];
        }
        if (Array.isArray(full.backgroundColor)) {
          ext.backgroundColor = [...(full.backgroundColor as string[]).slice(startIndex, endIndex)];
        }
      }
    });
    return true;
  }

  /** Resize every chart, one animation frame later so the CSS layout has settled. */
  resize(): void {
    requestAnimationFrame(() => {
      this._overlayChart?.resize();
      this._oscillators.forEach((oscillator) => {
        oscillator.resize();
      });
    });
  }

  destroy(): void {
    this._overlayChart?.destroy();
    this._overlayChart = undefined;

    this._oscillators.forEach((oscillator) => {
      oscillator.destroy();
    });
    this._oscillators.clear();

    this._selections = [];
    this._allProcessedDatasets.clear();
    this._allQuotes = [];
    this._windowOffset = 0;
  }

  private normalizeBarCount(barCount: number): number {
    if (this._allQuotes.length === 0) return 1;

    const normalized = Number.isFinite(barCount) ? Math.floor(barCount) : 1;
    return Math.max(1, Math.min(normalized, this._allQuotes.length));
  }
}
