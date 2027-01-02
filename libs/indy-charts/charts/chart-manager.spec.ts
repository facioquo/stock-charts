import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest";

import type { Chart, ChartDataset } from "chart.js";

import { ChartManager } from "./chart-manager";
import { createDefaultSelection } from "../helpers/create-default-selection";
import type { OverlayChart } from "./overlay-chart";
import type { OscillatorChart } from "./oscillator-chart";
import type {
  ChartSettings,
  IndicatorDataRow,
  IndicatorListing,
  IndicatorSelection,
  Bar
} from "../config/types";

/** The `Chart` fields that chart-manager reads. */
type MockChartShape = Pick<Chart, "data" | "options" | "scales" | "update" | "destroy">;

// OverlayChart and OscillatorChart create Chart.js instances, which need a canvas.

vi.mock("./overlay-chart", () => {
  const MockOverlayChart = vi.fn(function mockOverlayChart(this: object) {
    return Object.assign(this, createMockOverlay());
  });
  return { OverlayChart: MockOverlayChart };
});

vi.mock("./oscillator-chart", () => {
  const MockOscillatorChart = vi.fn(function mockOscillatorChart(this: object) {
    return Object.assign(this, createMockOscillator());
  });
  return { OscillatorChart: MockOscillatorChart };
});

function createMockOverlay() {
  const priceDataset = { type: "candlestick" as const, data: [] as unknown[] };
  const volumeDataset = {
    type: "bar" as const,
    data: [] as unknown[],
    backgroundColor: [] as string[]
  };
  const datasets = [priceDataset, volumeDataset];

  return {
    chart: {
      data: { datasets: [...datasets] },
      options: { plugins: { annotation: { annotations: {} } } },
      scales: { x: { min: 0 }, y: { max: 100 } },
      update: vi.fn(),
      destroy: vi.fn()
    } as unknown as Chart,
    render: vi.fn<OverlayChart["render"]>().mockImplementation((quotes: Bar[]) => {
      const priceData = quotes.map((q) => ({
        x: new Date(q.timestamp).valueOf(),
        o: q.open,
        h: q.high,
        l: q.low,
        c: q.close
      }));
      const volumeData = quotes.map((q) => ({
        x: new Date(q.timestamp).valueOf(),
        y: q.volume
      }));
      const bgColors = quotes.map(() => "#0f0");

      const full = [
        { type: "candlestick" as const, data: priceData },
        { type: "bar" as const, data: volumeData, backgroundColor: bgColors }
      ];

      priceDataset.data = [...priceData];
      volumeDataset.data = [...volumeData];

      return structuredClone(full);
    }),
    addIndicatorDatasets: vi.fn(),
    removeIndicatorDatasets: vi.fn(),
    reorderIndicatorDatasets: vi.fn(),
    setPriceVisibility: vi.fn(),
    updateLegends: vi.fn(),
    updateTheme: vi.fn(),
    buildFullDatasets: vi.fn().mockImplementation((quotes: Bar[]) => {
      const priceData = quotes.map((q) => ({
        x: new Date(q.timestamp).valueOf(),
        o: q.open,
        h: q.high,
        l: q.low,
        c: q.close
      }));
      const volumeData = quotes.map((q) => ({
        x: new Date(q.timestamp).valueOf(),
        y: q.volume
      }));
      const bgColors = quotes.map(() => "#0f0");
      return structuredClone([
        { type: "candlestick" as const, data: priceData },
        { type: "bar" as const, data: volumeData, backgroundColor: bgColors }
      ]);
    }),
    applySlicedData: vi.fn<OverlayChart["applySlicedData"]>().mockImplementation(function (
      this: { chart?: MockChartShape },
      fullDS: ChartDataset[],
      start: number
    ) {
      if (!this.chart) return;
      fullDS.forEach((full, i) => {
        const target = this.chart?.data.datasets[i];
        if (target && Array.isArray(full.data)) {
          target.data = full.data.slice(start);
        }
      });
    }),
    resize: vi.fn(),
    destroy: vi.fn()
  };
}

function createMockOscillator() {
  return {
    chart: {
      data: { datasets: [] },
      options: { plugins: { annotation: { annotations: {} } } },
      scales: { x: { min: 0 }, y: { max: 100 } },
      update: vi.fn(),
      destroy: vi.fn()
    } as unknown as Chart,
    render: vi.fn<OscillatorChart["render"]>(),
    updateLegend: vi.fn<OscillatorChart["updateLegend"]>(),
    updateTheme: vi.fn<OscillatorChart["updateTheme"]>(),
    applySlicedData: vi.fn<OscillatorChart["applySlicedData"]>(),
    resize: vi.fn<OscillatorChart["resize"]>(),
    destroy: vi.fn<OscillatorChart["destroy"]>()
  };
}

type MockOverlay = ReturnType<typeof createMockOverlay>;
type MockOscillator = ReturnType<typeof createMockOscillator>;

/** The mocked module hands back mock instances under the real class types. */
function asMockOverlay(chart: OverlayChart | undefined): MockOverlay | undefined {
  return chart as unknown as MockOverlay | undefined;
}

function asMockOscillator(chart: OscillatorChart): MockOscillator {
  return chart as unknown as MockOscillator;
}

function makeQuotes(count: number): Bar[] {
  const quotes: Bar[] = [];
  const start = new Date("2024-01-02");

  for (let i = 0; i < count; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const base = 100 + i * 0.5;
    quotes.push({
      timestamp: d,
      open: base,
      high: base + 2,
      low: base - 2,
      close: base + 1,
      volume: 1_000_000 + i * 10_000
    });
  }
  return quotes;
}

function makeOverlayListing(overrides?: Partial<IndicatorListing>): IndicatorListing {
  return {
    uiid: "SMA",
    name: "Simple Moving Average",
    legendTemplate: "SMA([P1])",
    endpoint: "sma",
    category: "moving-average",
    chartType: "overlay",
    order: 1,
    chartConfig: null,
    parameters: [
      {
        paramName: "lookbackPeriods",
        displayName: "Periods",
        minimum: 1,
        maximum: 200,
        defaultValue: 20
      }
    ],
    results: [
      {
        dataName: "sma",
        displayName: "SMA",
        tooltipTemplate: "SMA: $VALUE",
        defaultColor: "#4169E1",
        lineType: "solid",
        lineWidth: 2,
        dataType: "number",
        stack: "",
        order: 1
      }
    ],
    ...overrides
  } as IndicatorListing;
}

function makeOscillatorListing(overrides?: Partial<IndicatorListing>): IndicatorListing {
  return {
    uiid: "RSI",
    name: "Relative Strength Index",
    legendTemplate: "RSI([P1])",
    endpoint: "rsi",
    category: "oscillator",
    chartType: "oscillator",
    order: 2,
    chartConfig: {
      minimumYAxis: 0,
      maximumYAxis: 100,
      thresholds: [
        { value: 70, color: "#FF0000", style: "dash", fill: null },
        { value: 30, color: "#00FF00", style: "dash", fill: null }
      ]
    },
    parameters: [
      {
        paramName: "lookbackPeriods",
        displayName: "Periods",
        minimum: 1,
        maximum: 200,
        defaultValue: 14
      }
    ],
    results: [
      {
        dataName: "rsi",
        displayName: "RSI",
        tooltipTemplate: "RSI: $VALUE",
        defaultColor: "#8E24AA",
        lineType: "solid",
        lineWidth: 2,
        dataType: "number",
        stack: "",
        order: 1
      }
    ],
    ...overrides
  } as IndicatorListing;
}

function makeSelection(listing: IndicatorListing, ucid: string): IndicatorSelection {
  // The production mapper supplies the defaults, so the fixture cannot drift from them. The generated id
  // is replaced so assertions can name it.
  return { ...createDefaultSelection(listing), ucid };
}

function makeIndicatorData(quotes: Bar[]): IndicatorDataRow[] {
  return quotes.map((q, index) => ({
    timestamp: new Date(q.timestamp).toISOString(),
    candle: q,
    sma: q.close * 0.99,
    rsi: 50 + (index % 10) // Deterministic value derived from index, not Math.random()
  }));
}

const defaultSettings: ChartSettings = {
  isDarkTheme: false,
  showTooltips: true
};

describe("ChartManager", () => {
  let mgr: ChartManager;

  beforeEach(() => {
    mgr = new ChartManager({ settings: defaultSettings });
  });

  afterEach(() => {
    mgr.destroy();
  });

  describe("constructor", () => {
    it("stores settings from config", () => {
      expect(mgr.settings).toEqual(defaultSettings);
    });

    it("does not expose mutable settings references", () => {
      const externalSettings: ChartSettings = { isDarkTheme: false, showTooltips: true };
      const custom = new ChartManager({ settings: externalSettings });

      externalSettings.isDarkTheme = true;
      const exposedSettings = custom.settings;
      exposedSettings.showTooltips = false;

      expect(custom.settings).toEqual({ isDarkTheme: false, showTooltips: true });
      custom.destroy();
    });

    it("starts with empty selections and no overlay chart", () => {
      expect(mgr.selections).toHaveLength(0);
      expect(mgr.overlayChart).toBeUndefined();
      expect(mgr.oscillators.size).toBe(0);
    });

    it("defaults currentBarCount to 250", () => {
      expect(mgr.currentBarCount).toBe(250);
    });

    it("accepts custom extraBars", () => {
      const custom = new ChartManager({ settings: defaultSettings, extraBars: 10 });
      expect(custom.settings).toEqual(defaultSettings);
      custom.destroy();
    });
  });

  describe("initializeOverlay", () => {
    it("creates an overlay chart and stores quotes", () => {
      const quotes = makeQuotes(100);
      const ctx = {} as CanvasRenderingContext2D;

      mgr.initializeOverlay(ctx, quotes, 50);

      expect(mgr.overlayChart).toBeDefined();
      expect(mgr.allQuotes).toHaveLength(100);
      expect(mgr.currentBarCount).toBe(50);
    });

    it("calls OverlayChart.render with sliced quotes and buildFullDatasets with all quotes", () => {
      const quotes = makeQuotes(80);
      const ctx = {} as CanvasRenderingContext2D;

      mgr.initializeOverlay(ctx, quotes, 40);

      const overlay = mgr.overlayChart as unknown as MockOverlay;
      const renderArg = vi.mocked(overlay.render).mock.calls[0]?.[0];
      expect(renderArg).toHaveLength(40);
      expect(vi.mocked(overlay.render).mock.calls[0]?.[1]).toBe(6); // default extraBars
      expect(overlay.buildFullDatasets).toHaveBeenCalledWith(quotes, 6);
    });

    it("renders with sliced quotes (no separate applySlicedData on init)", () => {
      const quotes = makeQuotes(100);
      const ctx = {} as CanvasRenderingContext2D;

      mgr.initializeOverlay(ctx, quotes, 30);

      const overlay = mgr.overlayChart as unknown as MockOverlay;
      const renderArg = vi.mocked(overlay.render).mock.calls[0]?.[0];
      expect(renderArg).toHaveLength(30);
      expect(overlay.applySlicedData).not.toHaveBeenCalled();
    });

    it("normalizes the initial bar count before slicing", () => {
      const quotes = makeQuotes(100);
      const ctx = {} as CanvasRenderingContext2D;

      mgr.initializeOverlay(ctx, quotes, 0);

      const overlay = mgr.overlayChart as unknown as MockOverlay;
      expect(mgr.currentBarCount).toBe(1);
      const renderArg = vi.mocked(overlay.render).mock.calls[0]?.[0];
      expect(renderArg).toHaveLength(1);
      expect(overlay.applySlicedData).not.toHaveBeenCalled();
    });

    it("destroys a previous overlay before creating a new one", () => {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(50), 25);
      const firstOverlay = mgr.overlayChart as unknown as MockOverlay;

      mgr.initializeOverlay(ctx, makeQuotes(60), 30);

      expect(firstOverlay.destroy).toHaveBeenCalled();
      expect(mgr.allQuotes).toHaveLength(60);
    });
  });

  describe("processSelectionData", () => {
    it("populates selection.results[].dataset.data from indicator rows", () => {
      const listing = makeOverlayListing();
      const selection = makeSelection(listing, "sel-1");
      const quotes = makeQuotes(50);
      const data = makeIndicatorData(quotes);

      mgr.processSelectionData(selection, listing, data);

      expect(selection.results[0]?.dataset.data.length).toBeGreaterThan(0);
    });

    it("builds OHLC candle datasets from row open/high/low/close fields", () => {
      // Points read the row's OHLC fields, stay 1:1 with the rows plus trailing padding, and skip the
      // per-point color arrays.
      const listing = makeOverlayListing({
        uiid: "HEIKIN-ASHI",
        category: "price-transform",
        chartConfig: null,
        parameters: [],
        results: [
          {
            dataName: "close",
            displayName: "Heikin-Ashi",
            tooltipTemplate: "HA",
            defaultColor: "#4169E1",
            lineType: "candle",
            lineWidth: 2,
            dataType: "number",
            stack: "",
            order: 1
          }
        ]
      });
      const selection = makeSelection(listing, "ha-1");
      const quotes = makeQuotes(5);
      const data: IndicatorDataRow[] = quotes.map((q) => ({
        timestamp: new Date(q.timestamp).toISOString(),
        open: q.open,
        high: q.high,
        low: q.low,
        close: q.close
      }));

      mgr.processSelectionData(selection, listing, data);

      const dataset = selection.results[0]?.dataset;
      const [firstQuote] = quotes;
      assert.isDefined(dataset);
      assert.isDefined(firstQuote);
      expect(dataset.type).toBe("candlestick");
      // 5 rows + EXTRA_BARS (6)
      expect(dataset.data).toHaveLength(11);
      expect(dataset.data[0]).toEqual({
        x: new Date(firstQuote.timestamp).valueOf(),
        o: firstQuote.open,
        h: firstQuote.high,
        l: firstQuote.low,
        c: firstQuote.close
      });
      // trailing padding is invisible all-NaN OHLC
      const padded = dataset.data[10] as { o: number; c: number };
      expect(padded.o).toBeNaN();
      expect(padded.c).toBeNaN();
      // Coloring comes from themed element defaults, not point arrays.
      expect(dataset).not.toHaveProperty("pointBackgroundColor");
      expect(dataset.backgroundColor).toBeUndefined();
    });

    it("colors histogram bars per the <dataName>IsExpanding flags", () => {
      // Color shows whether each bar is expanding (green) or contracting (red).
      const listing = makeOscillatorListing({
        uiid: "GATOR",
        category: "price-trend",
        chartConfig: null,
        parameters: [],
        results: [
          {
            dataName: "upper",
            displayName: "Upper",
            tooltipTemplate: "Upper",
            defaultColor: "#2E7D32",
            lineType: "bar",
            lineWidth: 2,
            dataType: "number",
            stack: "gator",
            order: 1
          },
          {
            dataName: "lower",
            displayName: "Lower",
            tooltipTemplate: "Lower",
            defaultColor: "#DD2C00",
            lineType: "bar",
            lineWidth: 2,
            dataType: "number",
            stack: "gator",
            order: 2
          }
        ]
      });
      const selection = makeSelection(listing, "gator-1");
      const quotes = makeQuotes(4);
      const data: IndicatorDataRow[] = quotes.map((q, i) => ({
        timestamp: new Date(q.timestamp).toISOString(),
        upper: 5 + i,
        lower: -(5 + i),
        upperIsExpanding: i % 2 === 0,
        lowerIsExpanding: i % 2 === 1
      }));

      mgr.processSelectionData(selection, listing, data);

      const upperBg = selection.results[0]?.dataset.backgroundColor as string[];
      const lowerBg = selection.results[1]?.dataset.backgroundColor as string[];
      expect(selection.results[0]?.dataset.type).toBe("bar");
      expect(upperBg.slice(0, 4)).toEqual(["#2E7D32", "#DD2C00", "#2E7D32", "#DD2C00"]);
      expect(lowerBg.slice(0, 4)).toEqual(["#DD2C00", "#2E7D32", "#DD2C00", "#2E7D32"]);
    });

    it("stores a deep copy for later resizing", () => {
      const listing = makeOverlayListing();
      const selection = makeSelection(listing, "sel-2");
      const quotes = makeQuotes(30);
      const ctx = {} as CanvasRenderingContext2D;

      mgr.initializeOverlay(ctx, quotes, 15);
      mgr.processSelectionData(selection, listing, makeIndicatorData(quotes));
      mgr.displaySelection(selection, listing);

      const [firstResult] = selection.results;
      assert.isDefined(firstResult);
      firstResult.dataset.data = [];
      mgr.setBarCount(20);

      expect(selection.results[0]?.dataset.data.length).toBeGreaterThan(0);
    });
  });

  describe("displaySelection", () => {
    it("registers an overlay selection and adds datasets to the overlay chart", () => {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(50), 25);

      const listing = makeOverlayListing();
      const selection = makeSelection(listing, "sel-overlay");
      mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(50)));

      mgr.displaySelection(selection, listing);

      expect(mgr.selections).toHaveLength(1);
      expect(mgr.selections[0]?.ucid).toBe("sel-overlay");

      const overlay = mgr.overlayChart as unknown as MockOverlay;
      expect(overlay.addIndicatorDatasets).toHaveBeenCalled();
      expect(overlay.updateLegends).toHaveBeenCalled();
    });

    it("hides the price candles while a candle overlay is displayed and restores on removal", () => {
      // Candle-rendered overlays replace the price candles, since both sit at nearly the same prices.
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(50), 25);
      const overlay = mgr.overlayChart as unknown as MockOverlay;

      const listing = makeOverlayListing({
        uiid: "HEIKIN-ASHI",
        category: "price-transform",
        parameters: [],
        results: [
          {
            dataName: "close",
            displayName: "Heikin-Ashi",
            tooltipTemplate: "HA",
            defaultColor: "#4169E1",
            lineType: "candle",
            lineWidth: 2,
            dataType: "number",
            stack: "",
            order: 1
          }
        ]
      });
      const selection = makeSelection(listing, "ha-vis");
      const quotes = makeQuotes(50);
      mgr.processSelectionData(
        selection,
        listing,
        quotes.map((q) => ({
          timestamp: new Date(q.timestamp).toISOString(),
          open: q.open,
          high: q.high,
          low: q.low,
          close: q.close
        }))
      );

      mgr.displaySelection(selection, listing);
      expect(overlay.setPriceVisibility).toHaveBeenLastCalledWith(false);

      mgr.removeSelection("ha-vis");
      expect(overlay.setPriceVisibility).toHaveBeenLastCalledWith(true);
    });

    it("keeps the price candles visible for ordinary line overlays", () => {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(50), 25);
      const overlay = mgr.overlayChart as unknown as MockOverlay;

      const listing = makeOverlayListing();
      const selection = makeSelection(listing, "sma-vis");
      mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(50)));

      mgr.displaySelection(selection, listing);

      expect(overlay.setPriceVisibility).toHaveBeenLastCalledWith(true);
    });

    it("does not register the same ucid twice", () => {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(50), 25);

      const listing = makeOverlayListing();
      const selection = makeSelection(listing, "dup");
      mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(50)));

      mgr.displaySelection(selection, listing);
      mgr.displaySelection(selection, listing);

      expect(mgr.selections).toHaveLength(1);
    });

    it("registers an oscillator selection without creating a chart", () => {
      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "sel-osc");
      mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(30)));

      mgr.displaySelection(selection, listing);

      expect(mgr.selections).toHaveLength(1);
      expect(mgr.oscillators.size).toBe(0); // not yet — consumer calls createOscillator
    });

    it("rejects the reserved 'overlay-main' ucid", () => {
      // "overlay-main" keys the candlestick datasets in the same cache as the selections.
      const listing = makeOscillatorListing();
      const colliding = makeSelection(listing, "overlay-main");
      mgr.processSelectionData(colliding, listing, makeIndicatorData(makeQuotes(30)));

      expect(() => {
        mgr.displaySelection(colliding, listing);
      }).toThrow(/reserved for internal use/);
    });
  });

  describe("createOscillator", () => {
    it("creates and stores an oscillator for a registered selection", () => {
      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "osc-1");
      mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(30)));
      mgr.displaySelection(selection, listing);

      const ctx = {} as CanvasRenderingContext2D;
      const osc = asMockOscillator(mgr.createOscillator(ctx, selection, listing));

      expect(osc).toBeDefined();
      expect(mgr.oscillators.size).toBe(1);
      expect(osc.render).toHaveBeenCalledWith(selection, listing);
    });

    it("throws if selection is not registered via displaySelection", () => {
      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "not-registered");
      const ctx = {} as CanvasRenderingContext2D;

      expect(() => mgr.createOscillator(ctx, selection, listing)).toThrow(/not been registered/);
    });

    it("throws when processSelectionData was skipped (regardless of windowing)", () => {
      // The throw must not depend on the viewport, or it would show on phones only.
      const ctx = {} as CanvasRenderingContext2D;
      const listing = makeOscillatorListing();

      mgr.initializeOverlay(ctx, makeQuotes(100), 50);
      const windowedSel = makeSelection(listing, "osc-missing-windowed");
      mgr.displaySelection(windowedSel, listing);
      expect(() => mgr.createOscillator(ctx, windowedSel, listing)).toThrow(
        /has no processed datasets/
      );

      const fresh = new ChartManager({ settings: defaultSettings });
      const standaloneSel = makeSelection(listing, "osc-missing-standalone");
      fresh.displaySelection(standaloneSel, listing);
      expect(() => fresh.createOscillator(ctx, standaloneSel, listing)).toThrow(
        /has no processed datasets/
      );
      fresh.destroy();
    });

    it("destroys a previous oscillator for the same ucid", () => {
      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "osc-replace");
      mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(30)));
      mgr.displaySelection(selection, listing);

      const ctx = {} as CanvasRenderingContext2D;
      const first = asMockOscillator(mgr.createOscillator(ctx, selection, listing));
      mgr.createOscillator(ctx, selection, listing);

      expect(first.destroy).toHaveBeenCalled();
      expect(mgr.oscillators.size).toBe(1);
    });

    it("renders with full data and does not slice when no overlay window is set", () => {
      // Without an overlay there is no window to align to, so nothing is sliced.
      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "osc-standalone");
      mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(30)));
      mgr.displaySelection(selection, listing);

      const ctx = {} as CanvasRenderingContext2D;
      const osc = asMockOscillator(mgr.createOscillator(ctx, selection, listing));

      expect(osc.render).toHaveBeenCalledWith(selection, listing);
      expect(osc.applySlicedData).not.toHaveBeenCalled();
    });

    it("slices oscillator on initial create to align with a windowed overlay", () => {
      // A new oscillator must take the overlay's current window, or its x-axis would span the full history.
      const ctx = {} as CanvasRenderingContext2D;
      const quotes = makeQuotes(100);
      mgr.initializeOverlay(ctx, quotes, 50); // allQuotes=100, currentBarCount=50

      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "osc-overlay-viewport");
      mgr.processSelectionData(selection, listing, makeIndicatorData(quotes));
      mgr.displaySelection(selection, listing);

      const osc = asMockOscillator(mgr.createOscillator(ctx, selection, listing));

      expect(osc.render).toHaveBeenCalledWith(selection, listing);
      expect(osc.applySlicedData).toHaveBeenCalledWith(selection, expect.any(Array), 50, undefined);
      // A wrong cache key would pass undefined, which expect.any(Array) alone does not catch.
      const passedDatasets = vi.mocked(osc.applySlicedData).mock.calls[0]?.[1];
      assert.isDefined(passedDatasets);
      expect(passedDatasets.length).toBe(selection.results.length);
      expect(passedDatasets.every((ds) => Array.isArray(ds.data) && ds.data.length > 0)).toBe(true);
    });

    it("does not slice on initial create when currentBarCount covers all quotes", () => {
      // Every quote is already visible, so a slice would only cost a chart update.
      const ctx = {} as CanvasRenderingContext2D;
      const quotes = makeQuotes(50);
      mgr.initializeOverlay(ctx, quotes, 50); // allQuotes=50, currentBarCount=50

      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "osc-full-window");
      mgr.processSelectionData(selection, listing, makeIndicatorData(quotes));
      mgr.displaySelection(selection, listing);

      const osc = asMockOscillator(mgr.createOscillator(ctx, selection, listing));

      expect(osc.render).toHaveBeenCalledWith(selection, listing);
      expect(osc.applySlicedData).not.toHaveBeenCalled();
    });
  });

  describe("removeSelection", () => {
    it("removes an overlay selection and its datasets from the chart", () => {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(50), 25);

      const listing = makeOverlayListing();
      const selection = makeSelection(listing, "rm-overlay");
      mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(50)));
      mgr.displaySelection(selection, listing);

      mgr.removeSelection("rm-overlay");

      expect(mgr.selections).toHaveLength(0);
      const overlay = mgr.overlayChart as unknown as MockOverlay;
      expect(overlay.removeIndicatorDatasets).toHaveBeenCalledWith(selection.results);
    });

    it("removes an oscillator selection and destroys its chart", () => {
      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "rm-osc");
      mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(30)));
      mgr.displaySelection(selection, listing);

      const ctx = {} as CanvasRenderingContext2D;
      const osc = asMockOscillator(mgr.createOscillator(ctx, selection, listing));

      mgr.removeSelection("rm-osc");

      expect(mgr.selections).toHaveLength(0);
      expect(osc.destroy).toHaveBeenCalled();
      expect(mgr.oscillators.size).toBe(0);
    });

    it("is a no-op for unknown ucid", () => {
      mgr.removeSelection("nonexistent");
      expect(mgr.selections).toHaveLength(0);
    });
  });

  describe("reorderSelections", () => {
    function addOverlays(ucids: string[]): IndicatorSelection[] {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(50), 25);
      const listing = makeOverlayListing();
      return ucids.map((ucid) => {
        const selection = makeSelection(listing, ucid);
        mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(50)));
        mgr.displaySelection(selection, listing);
        return selection;
      });
    }

    it("orders selections and restacks the overlay datasets to match", () => {
      const [a, b, c] = addOverlays(["a", "b", "c"]);
      assert.isDefined(a);
      assert.isDefined(b);
      assert.isDefined(c);
      const overlay = mgr.overlayChart as unknown as MockOverlay;

      mgr.reorderSelections(["c", "a", "b"]);

      expect(mgr.selections.map((s) => s.ucid)).toEqual(["c", "a", "b"]);
      expect(overlay.reorderIndicatorDatasets).toHaveBeenCalledWith([
        ...c.results,
        ...a.results,
        ...b.results
      ]);
      expect(overlay.updateLegends).toHaveBeenLastCalledWith(mgr.selections);
    });

    it("ignores unknown ucids and keeps unlisted selections after the listed ones", () => {
      addOverlays(["a", "b", "c"]);

      mgr.reorderSelections(["c", "nope"]);

      expect(mgr.selections.map((s) => s.ucid)).toEqual(["c", "a", "b"]);
    });

    it("leaves oscillators out of the overlay stack", () => {
      const [a] = addOverlays(["a"]);
      assert.isDefined(a);
      const listing = makeOscillatorListing();
      const osc = makeSelection(listing, "osc");
      mgr.processSelectionData(osc, listing, makeIndicatorData(makeQuotes(50)));
      mgr.displaySelection(osc, listing);
      const overlay = mgr.overlayChart as unknown as MockOverlay;

      mgr.reorderSelections(["osc", "a"]);

      expect(mgr.selections.map((s) => s.ucid)).toEqual(["osc", "a"]);
      expect(overlay.reorderIndicatorDatasets).toHaveBeenCalledWith([...a.results]);
    });
  });

  describe("updateTheme", () => {
    it("updates settings on the manager", () => {
      const dark: ChartSettings = { isDarkTheme: true, showTooltips: false };
      mgr.updateTheme(dark);

      expect(mgr.settings).toEqual(dark);
    });

    it("propagates theme to overlay chart", () => {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(50), 25);

      const dark: ChartSettings = { isDarkTheme: true, showTooltips: true };
      mgr.updateTheme(dark);

      const overlay = mgr.overlayChart as unknown as MockOverlay;
      expect(overlay.updateTheme).toHaveBeenCalledWith(dark);
      expect(overlay.updateLegends).toHaveBeenCalled();
    });

    it("propagates theme to all oscillators", () => {
      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "theme-osc");
      mgr.processSelectionData(selection, listing, makeIndicatorData(makeQuotes(30)));
      mgr.displaySelection(selection, listing);

      const ctx = {} as CanvasRenderingContext2D;
      const osc = asMockOscillator(mgr.createOscillator(ctx, selection, listing));

      const dark: ChartSettings = { isDarkTheme: true, showTooltips: true };
      mgr.updateTheme(dark);

      expect(osc.updateTheme).toHaveBeenCalledWith(dark);
      expect(osc.updateLegend).toHaveBeenCalledWith(selection);
    });
  });

  describe("setBarCount", () => {
    it("is a no-op when no quotes are loaded", () => {
      mgr.setBarCount(100);
      expect(mgr.currentBarCount).toBe(250); // unchanged from default
    });

    it("updates currentBarCount and calls overlay applySlicedData", () => {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(100), 50);
      const overlay = mgr.overlayChart as unknown as MockOverlay;

      vi.mocked(overlay.applySlicedData).mockClear();

      mgr.setBarCount(30);

      expect(mgr.currentBarCount).toBe(30);
      expect(overlay.applySlicedData).toHaveBeenCalledWith(expect.any(Array), 70, undefined);
    });

    it("clamps barCount to [1, totalQuotes]", () => {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(50), 25);

      mgr.setBarCount(0);
      expect(mgr.currentBarCount).toBe(1);

      mgr.setBarCount(999);
      expect(mgr.currentBarCount).toBe(50);
    });

    it("is a no-op when barCount matches current", () => {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(100), 50);
      const overlay = mgr.overlayChart as unknown as MockOverlay;

      vi.mocked(overlay.applySlicedData).mockClear();

      mgr.setBarCount(50);
      expect(overlay.applySlicedData).not.toHaveBeenCalled();
    });

    it("slices overlay indicator datasets for windowed alignment", () => {
      const ctx = {} as CanvasRenderingContext2D;
      const quotes = makeQuotes(100);
      mgr.initializeOverlay(ctx, quotes, 50);

      const listing = makeOverlayListing();
      const selection = makeSelection(listing, "slice-test");
      mgr.processSelectionData(selection, listing, makeIndicatorData(quotes));
      mgr.displaySelection(selection, listing);

      const originalLength = selection.results[0]?.dataset.data.length;
      expect(originalLength).toBeGreaterThan(0);

      mgr.setBarCount(20);

      // 100 quotes + 6 extra bars, sliced from index 80.
      const slicedLength = selection.results[0]?.dataset.data.length;
      expect(slicedLength).toBeLessThanOrEqual(20 + 6); // +6 for extraBars
    });

    it("slices a bar dataset's backgroundColor array in sync with the window", () => {
      const ctx = {} as CanvasRenderingContext2D;
      const quotes = makeQuotes(100);
      mgr.initializeOverlay(ctx, quotes, 50);

      // Colors must follow the window like the data, or they shift against the visible bars.
      const listing = makeOverlayListing({
        uiid: "GATOR-OVERLAY",
        category: "price-trend",
        parameters: [],
        results: [
          {
            dataName: "upper",
            displayName: "Upper",
            tooltipTemplate: "Upper",
            defaultColor: "#000000",
            lineType: "bar",
            lineWidth: 2,
            dataType: "number",
            stack: "g",
            order: 1
          }
        ]
      });
      const selection = makeSelection(listing, "bg-slice");
      const data: IndicatorDataRow[] = quotes.map((q, i) => ({
        timestamp: new Date(q.timestamp).toISOString(),
        upper: i,
        upperIsExpanding: i % 2 === 0
      }));
      mgr.processSelectionData(selection, listing, data);
      mgr.displaySelection(selection, listing);

      mgr.setBarCount(20);

      const bg = selection.results[0]?.dataset.backgroundColor as string[];
      expect(bg).toHaveLength(20);
      expect(bg[0]).toBe("#2E7D32"); // quote 80 is expanding → green
    });

    it("updates oscillator charts via applySlicedData", () => {
      const ctx = {} as CanvasRenderingContext2D;
      const quotes = makeQuotes(100);
      mgr.initializeOverlay(ctx, quotes, 50);

      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "osc-slice");
      mgr.processSelectionData(selection, listing, makeIndicatorData(quotes));
      mgr.displaySelection(selection, listing);
      const osc = asMockOscillator(mgr.createOscillator(ctx, selection, listing));

      mgr.setBarCount(30);

      expect(osc.applySlicedData).toHaveBeenCalledWith(selection, expect.any(Array), 70, undefined);
    });

    it("handles non-finite barCount gracefully", () => {
      const ctx = {} as CanvasRenderingContext2D;
      mgr.initializeOverlay(ctx, makeQuotes(50), 25);

      mgr.setBarCount(Infinity);
      expect(mgr.currentBarCount).toBe(1);

      mgr.setBarCount(25);
      expect(mgr.currentBarCount).toBe(25);

      mgr.setBarCount(NaN);
      expect(mgr.currentBarCount).toBe(1);
    });
  });

  describe("window", () => {
    const ctx = {} as CanvasRenderingContext2D;

    /** Overlay + one overlay indicator + one oscillator over `total` quotes. */
    function setup(total: number, barCount: number) {
      const quotes = makeQuotes(total);
      mgr.initializeOverlay(ctx, quotes, barCount);

      const overlayListing = makeOverlayListing();
      const overlaySelection = makeSelection(overlayListing, "win-overlay");
      mgr.processSelectionData(overlaySelection, overlayListing, makeIndicatorData(quotes));
      mgr.displaySelection(overlaySelection, overlayListing);

      const oscListing = makeOscillatorListing();
      const oscSelection = makeSelection(oscListing, "win-osc");
      mgr.processSelectionData(oscSelection, oscListing, makeIndicatorData(quotes));
      mgr.displaySelection(oscSelection, oscListing);
      const osc = asMockOscillator(mgr.createOscillator(ctx, oscSelection, oscListing));

      const overlay = mgr.overlayChart as unknown as MockOverlay;
      vi.mocked(overlay.applySlicedData).mockClear();
      vi.mocked(osc.applySlicedData).mockClear();

      return { overlay, osc, overlaySelection, oscSelection };
    }

    it("is anchored to the newest bar by default", () => {
      mgr.initializeOverlay(ctx, makeQuotes(100), 50);
      expect(mgr.windowOffset).toBe(0);
    });

    it("setWindow slices every pane to the same range", () => {
      const { overlay, osc, overlaySelection, oscSelection } = setup(200, 50);

      mgr.setWindow(60, 40);

      expect(mgr.currentBarCount).toBe(40);
      expect(mgr.windowOffset).toBe(100); // 200 - (60 + 40)
      expect(overlay.applySlicedData).toHaveBeenCalledWith(expect.any(Array), 60, 106);
      expect(osc.applySlicedData).toHaveBeenCalledWith(oscSelection, expect.any(Array), 60, 106);
      // The visible bars plus the trailing slots that keep the x-axis span constant.
      expect(overlaySelection.results[0]?.dataset.data).toHaveLength(46);
    });

    it("setWindow clamps count and start", () => {
      setup(200, 50);

      mgr.setWindow(-5, 5);
      expect(mgr.currentBarCount).toBe(20);
      expect(mgr.windowOffset).toBe(180);

      mgr.setWindow(500, 80);
      expect(mgr.currentBarCount).toBe(80);
      expect(mgr.windowOffset).toBe(0);

      mgr.setWindow(0, 9999);
      expect(mgr.currentBarCount).toBe(200);
      expect(mgr.windowOffset).toBe(0);
    });

    it("setWindow is a no-op when no quotes are loaded", () => {
      mgr.setWindow(10, 30);
      expect(mgr.currentBarCount).toBe(250);
      expect(mgr.windowOffset).toBe(0);
    });

    it("windowStart reports the first visible bar's history index", () => {
      setup(200, 50);
      expect(mgr.windowStart).toBe(150);

      mgr.panBy(-30);
      expect(mgr.windowStart).toBe(120);

      mgr.setWindow(mgr.windowStart, 80);
      expect(mgr.windowStart).toBe(120);
      expect(mgr.currentBarCount).toBe(80);
    });

    it("plots the same number of points anchored and one bar behind", () => {
      const { overlay } = setup(200, 50);
      const plotted = (): number => {
        const [, start, end] = vi.mocked(overlay.applySlicedData).mock.calls.at(-1) ?? [];
        return (end ?? 200 + 6) - (start as number);
      };

      mgr.panBy(-1);
      const behind = plotted();
      mgr.panBy(1);

      expect(mgr.windowOffset).toBe(0);
      expect(behind).toBe(50 + 6);
    });

    it("panBy moves the window and clamps at both history ends", () => {
      const { overlay, osc, oscSelection } = setup(200, 50);

      mgr.panBy(-30);
      expect(mgr.windowOffset).toBe(30);
      expect(overlay.applySlicedData).toHaveBeenLastCalledWith(expect.any(Array), 120, 176);
      expect(osc.applySlicedData).toHaveBeenLastCalledWith(
        oscSelection,
        expect.any(Array),
        120,
        176
      );

      mgr.panBy(-1000);
      expect(mgr.windowOffset).toBe(150);

      mgr.panBy(1000);
      expect(mgr.windowOffset).toBe(0);
      expect(mgr.currentBarCount).toBe(50);
    });

    it("zoomBy scales the bar count around the anchor", () => {
      const { overlay } = setup(400, 50);

      // anchor 0.5 would start at round(375 - 50) = 325, but the window already ends at
      // the newest bar, so start is pulled back to 300.
      mgr.zoomBy(2);
      expect(mgr.currentBarCount).toBe(100);
      expect(mgr.windowOffset).toBe(0);

      mgr.panBy(-100);
      mgr.zoomBy(0.5, 0);
      expect(mgr.currentBarCount).toBe(50);
      // Left edge stays at index 200 (400 - 100 - 100).
      expect(overlay.applySlicedData).toHaveBeenLastCalledWith(expect.any(Array), 200, 256);
    });

    it("zoomBy respects the minimum and maximum bar counts", () => {
      setup(200, 50);

      mgr.zoomBy(0.001);
      expect(mgr.currentBarCount).toBe(20);

      mgr.zoomBy(1000);
      expect(mgr.currentBarCount).toBe(200);
      expect(mgr.windowOffset).toBe(0);
    });

    it("setBarCount re-anchors to the newest bar", () => {
      const { overlay } = setup(200, 50);

      mgr.panBy(-40);
      expect(mgr.windowOffset).toBe(40);

      mgr.setBarCount(50);

      expect(mgr.windowOffset).toBe(0);
      expect(overlay.applySlicedData).toHaveBeenLastCalledWith(expect.any(Array), 150, undefined);
    });

    it("slices a selection added after the window moved to that window", () => {
      const quotes = makeQuotes(200);
      mgr.initializeOverlay(ctx, quotes, 50);
      mgr.panBy(-30); // visible bars 120..169

      const overlayListing = makeOverlayListing();
      const overlaySelection = makeSelection(overlayListing, "late-overlay");
      mgr.processSelectionData(overlaySelection, overlayListing, makeIndicatorData(quotes));
      mgr.displaySelection(overlaySelection, overlayListing);

      const points = overlaySelection.results[0]?.dataset.data as { y: number }[];
      expect(points).toHaveLength(56); // 50 visible bars + 6 trailing slots
      const [quote120, quote169] = [quotes[120], quotes[169]];
      assert.isDefined(quote120);
      assert.isDefined(quote169);
      expect(points[0]?.y).toBeCloseTo(quote120.close * 0.99);
      expect(points[49]?.y).toBeCloseTo(quote169.close * 0.99);

      const oscListing = makeOscillatorListing();
      const oscSelection = makeSelection(oscListing, "late-osc");
      mgr.processSelectionData(oscSelection, oscListing, makeIndicatorData(quotes));
      mgr.displaySelection(oscSelection, oscListing);
      const osc = asMockOscillator(mgr.createOscillator(ctx, oscSelection, oscListing));

      expect(osc.applySlicedData).toHaveBeenCalledWith(oscSelection, expect.any(Array), 120, 176);
    });
  });

  describe("destroy", () => {
    it("destroys overlay and oscillators and clears state", () => {
      const ctx = {} as CanvasRenderingContext2D;
      const quotes = makeQuotes(50);
      mgr.initializeOverlay(ctx, quotes, 25);

      const listing = makeOscillatorListing();
      const selection = makeSelection(listing, "dest-osc");
      mgr.processSelectionData(selection, listing, makeIndicatorData(quotes));
      mgr.displaySelection(selection, listing);
      const osc = asMockOscillator(mgr.createOscillator(ctx, selection, listing));

      const overlay = asMockOverlay(mgr.overlayChart);

      mgr.destroy();

      expect(overlay?.destroy).toHaveBeenCalled();
      expect(osc.destroy).toHaveBeenCalled();
      expect(mgr.overlayChart).toBeUndefined();
      expect(mgr.oscillators.size).toBe(0);
      expect(mgr.selections).toHaveLength(0);
      expect(mgr.allQuotes).toHaveLength(0);
    });

    it("is safe to call when nothing was initialized", () => {
      expect(() => {
        mgr.destroy();
      }).not.toThrow();
    });
  });
});
