import { assert, describe, it, expect } from "vitest";
import { type ScatterDataPoint } from "chart.js";
import {
  processQuoteData,
  buildDataPoints,
  buildFinancialDataPoints,
  addExtraBars,
  addExtraFinancialBars,
  getCandlePointConfiguration
} from "./transformers";
import type { IndicatorDataRow, IndicatorListing, IndicatorResult, Bar } from "../config/types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeQuote(dateStr: string, close = 100, volume = 1000): Bar {
  return {
    timestamp: new Date(dateStr),
    open: close - 1,
    high: close + 2,
    low: close - 3,
    close,
    volume
  };
}

function makeListing(overrides?: Partial<IndicatorListing>): IndicatorListing {
  return {
    name: "SMA",
    uiid: "SMA",
    legendTemplate: "SMA({0})",
    endpoint: "sma",
    category: "overlay",
    chartType: "overlay",
    order: 1,
    chartConfig: null,
    parameters: [],
    results: [
      {
        displayName: "SMA",
        tooltipTemplate: "",
        dataName: "sma",
        dataType: "number",
        lineType: "solid",
        stack: "",
        lineWidth: 2,
        defaultColor: "#FF0000",
        order: 0
      }
    ],
    ...overrides
  };
}

function makeResult(overrides?: Partial<IndicatorResult>): IndicatorResult {
  return {
    displayName: "SMA",
    label: "SMA",
    dataName: "sma",
    color: "#FF0000",
    lineType: "solid",
    lineWidth: 2,
    order: 0,
    dataset: {} as IndicatorResult["dataset"],
    ...overrides
  };
}

function makeRow(dateStr: string, values: Record<string, unknown> = {}): IndicatorDataRow {
  return {
    timestamp: dateStr,
    candle: makeQuote(dateStr),
    ...values
  };
}

/** Listing with one segmented level-line result (e.g. a pivot point level). */
function makeSegmentedListing(dataName: string): IndicatorListing {
  return makeListing({
    results: [
      {
        displayName: dataName,
        tooltipTemplate: "",
        dataName,
        dataType: "number",
        lineType: "solid",
        segmented: true,
        stack: "",
        lineWidth: 2,
        defaultColor: "#FF0000",
        order: 0
      }
    ]
  });
}

/** Listing with one slope-segmented result (e.g. STDEV channels). */
function makeSlopeSegmentedListing(dataName: string): IndicatorListing {
  return makeListing({
    results: [
      {
        displayName: dataName,
        tooltipTemplate: "",
        dataName,
        dataType: "number",
        lineType: "solid",
        segmented: true,
        segmentMode: "slope",
        stack: "",
        lineWidth: 2,
        defaultColor: "#FF0000",
        order: 0
      }
    ]
  });
}

// ---------------------------------------------------------------------------
// processQuoteData
// ---------------------------------------------------------------------------

describe("processQuoteData", () => {
  it("converts quotes to FinancialDataPoint array", () => {
    const quotes = [makeQuote("2024-01-02")];
    const { priceData } = processQuoteData(quotes);

    expect(priceData).toHaveLength(1);
    expect(priceData[0]).toMatchObject({
      o: 99,
      h: 102,
      l: 97,
      c: 100
    });
  });

  it("converts date to epoch timestamp", () => {
    const quotes = [makeQuote("2024-06-15T00:00:00Z")];
    const { priceData } = processQuoteData(quotes);

    expect(priceData[0]?.x).toBe(new Date("2024-06-15T00:00:00Z").valueOf());
  });

  it("calculates volumeAxisSize as 20× average volume", () => {
    const quotes = [makeQuote("2024-01-01", 100, 1000), makeQuote("2024-01-02", 100, 3000)];
    const { volumeAxisSize } = processQuoteData(quotes);

    // avg = (1000+3000)/2 = 2000, 20 × 2000 = 40000
    expect(volumeAxisSize).toBe(40000);
  });

  it("returns volumeAxisSize 0 for empty quotes", () => {
    const { volumeAxisSize, priceData } = processQuoteData([]);

    expect(priceData).toEqual([]);
    expect(volumeAxisSize).toBe(0);
  });

  it("preserves order of quotes", () => {
    const quotes = [
      makeQuote("2024-01-01", 50),
      makeQuote("2024-01-02", 60),
      makeQuote("2024-01-03", 70)
    ];
    const { priceData } = processQuoteData(quotes);

    expect(priceData).toHaveLength(3);
    expect(priceData[0]?.c).toBe(50);
    expect(priceData[2]?.c).toBe(70);
  });

  it("handles zero volume correctly without division error", () => {
    const quotes = [makeQuote("2024-01-01", 100, 0)];
    const { volumeAxisSize } = processQuoteData(quotes);

    expect(volumeAxisSize).toBe(0);
    expect(Number.isFinite(volumeAxisSize)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// buildDataPoints
// ---------------------------------------------------------------------------

describe("buildDataPoints", () => {
  it("maps numeric values to ScatterDataPoint y-axis", () => {
    const data = [makeRow("2024-01-01", { sma: 55.5 })];
    const result = makeResult({ dataName: "sma" });
    const listing = makeListing();

    const { dataPoints } = buildDataPoints(data, result, listing);

    expect(dataPoints).toHaveLength(1);
    expect(dataPoints[0]?.y).toBe(55.5);
  });

  it("uses NaN for null/undefined values", () => {
    const data = [
      makeRow("2024-01-01", { sma: null }),
      makeRow("2024-01-02", { sma: undefined }),
      makeRow("2024-01-03", {}) // 'sma' key missing entirely
    ];
    const result = makeResult({ dataName: "sma" });
    const listing = makeListing();

    const { dataPoints } = buildDataPoints(data, result, listing);

    expect(dataPoints).toHaveLength(3);
    dataPoints.forEach((dp) => {
      expect(dp.y).toBeNaN();
    });
  });

  it("converts date strings to epoch timestamps", () => {
    const data = [makeRow("2024-06-15T00:00:00Z", { sma: 50 })];
    const result = makeResult({ dataName: "sma" });
    const listing = makeListing();

    const { dataPoints } = buildDataPoints(data, result, listing);

    expect(dataPoints[0]?.x).toBe(new Date("2024-06-15T00:00:00Z").valueOf());
  });

  it("returns empty arrays for empty data", () => {
    const result = makeResult();
    const listing = makeListing();

    const { dataPoints, pointColor, pointRotation } = buildDataPoints([], result, listing);

    expect(dataPoints).toEqual([]);
    expect(pointColor).toEqual([]);
    expect(pointRotation).toEqual([]);
  });

  it("assigns defaultColor from listing results config", () => {
    const data = [makeRow("2024-01-01", { sma: 50 })];
    const result = makeResult({ dataName: "sma" });
    const listing = makeListing({
      results: [
        {
          displayName: "SMA",
          tooltipTemplate: "",
          dataName: "sma",
          dataType: "number",
          lineType: "solid",
          stack: "",
          lineWidth: 2,
          defaultColor: "#ABCDEF",
          order: 0
        }
      ]
    });

    const { pointColor } = buildDataPoints(data, result, listing);

    expect(pointColor[0]).toBe("#ABCDEF");
  });

  it("falls back to GRAY when result config not found in listing", () => {
    const data = [makeRow("2024-01-01", { sma: 50 })];
    const result = makeResult({ dataName: "sma" });
    const listing = makeListing({ results: [] }); // no matching results config

    const { pointColor } = buildDataPoints(data, result, listing);

    expect(pointColor[0]).toBe("#9E9E9E"); // COLORS.GRAY
  });

  it("sets rotation to 0 for non-candlestick-pattern indicators", () => {
    const data = [makeRow("2024-01-01", { sma: 50 })];
    const result = makeResult({ dataName: "sma" });
    const listing = makeListing({ category: "overlay" });

    const { pointRotation } = buildDataPoints(data, result, listing);

    expect(pointRotation[0]).toBe(0);
  });

  // Candlestick pattern tests

  it("applies candle point config for candlestick-pattern category", () => {
    const candle = makeQuote("2024-01-01", 100);
    const data: IndicatorDataRow[] = [{ timestamp: "2024-01-01", candle, signal: 42, match: 100 }];
    const result = makeResult({ dataName: "signal" });
    const listing = makeListing({ category: "candlestick-pattern" });

    const { dataPoints, pointColor, pointRotation } = buildDataPoints(data, result, listing);

    // match=100 → bullish → green, rotation 0, yValue = 0.99 * candle.low
    expect(dataPoints[0]?.y).toBeCloseTo(0.99 * candle.low);
    expect(pointColor[0]).toBe("#2E7D32"); // COLORS.GREEN
    expect(pointRotation[0]).toBe(0);
  });

  it("applies bearish candle config for match=-100", () => {
    const candle = makeQuote("2024-01-01", 100);
    const data: IndicatorDataRow[] = [{ timestamp: "2024-01-01", candle, signal: 42, match: -100 }];
    const result = makeResult({ dataName: "signal" });
    const listing = makeListing({ category: "candlestick-pattern" });

    const { dataPoints, pointColor, pointRotation } = buildDataPoints(data, result, listing);

    // match=-100 → bearish → red, rotation 180, yValue = 1.01 * candle.high
    expect(dataPoints[0]?.y).toBeCloseTo(1.01 * candle.high);
    expect(pointColor[0]).toBe("#DD2C00"); // COLORS.RED
    expect(pointRotation[0]).toBe(180);
  });

  it("falls back to neutral candle config when match is not a number", () => {
    const candle = makeQuote("2024-01-01", 100);
    const data: IndicatorDataRow[] = [
      // Non-numeric `match` (string here, but also covers null/undefined/missing)
      // should coerce to 0 → neutral default config.
      { timestamp: "2024-01-01", candle, signal: 42, match: "bullish" }
    ];
    const result = makeResult({ dataName: "signal" });
    const listing = makeListing({ category: "candlestick-pattern" });

    const { pointColor, pointRotation } = buildDataPoints(data, result, listing);

    expect(pointColor[0]).toBe("#9E9E9E"); // COLORS.GRAY (default match=0)
    expect(pointRotation[0]).toBe(0);
  });

  // Expanding/contracting histogram tests (e.g. Gator Oscillator)

  it("colors expanding histogram bars green and contracting bars red", () => {
    const data: IndicatorDataRow[] = [
      { timestamp: "2024-01-01", upper: 5, upperIsExpanding: true },
      { timestamp: "2024-01-02", upper: 3, upperIsExpanding: false }
    ];
    const result = makeResult({ dataName: "upper" });
    const listing = makeListing({
      category: "price-trend",
      results: [
        {
          displayName: "Upper",
          tooltipTemplate: "",
          dataName: "upper",
          dataType: "number",
          lineType: "bar",
          stack: "gator",
          lineWidth: 2,
          defaultColor: "#000000",
          order: 0
        }
      ]
    });

    const { pointColor, hasConditionalColor } = buildDataPoints(data, result, listing);

    expect(hasConditionalColor).toBe(true);
    expect(pointColor[0]).toBe("#2E7D32"); // COLORS.GREEN (expanding)
    expect(pointColor[1]).toBe("#DD2C00"); // COLORS.RED (contracting)
  });

  it("uses the static color and flags no conditional color without an expanding field", () => {
    const data = [makeRow("2024-01-01", { sma: 50 })];
    const result = makeResult({ dataName: "sma" });
    const listing = makeListing({ category: "overlay" });

    const { pointColor, hasConditionalColor } = buildDataPoints(data, result, listing);

    expect(hasConditionalColor).toBe(false);
    expect(pointColor[0]).toBe("#FF0000"); // listing result defaultColor
  });

  it("ignores a non-boolean expanding field and falls back to the static color", () => {
    const data: IndicatorDataRow[] = [{ timestamp: "2024-01-01", upper: 5, upperIsExpanding: 1 }];
    const result = makeResult({ dataName: "upper" });
    const listing = makeListing({
      category: "price-trend",
      results: [
        {
          displayName: "Upper",
          tooltipTemplate: "",
          dataName: "upper",
          dataType: "number",
          lineType: "bar",
          stack: "gator",
          lineWidth: 2,
          defaultColor: "#123456",
          order: 0
        }
      ]
    });

    const { pointColor, hasConditionalColor } = buildDataPoints(data, result, listing);

    expect(hasConditionalColor).toBe(false);
    expect(pointColor[0]).toBe("#123456");
  });

  it("throws when a row is missing `timestamp`", () => {
    const data: IndicatorDataRow[] = [{ candle: makeQuote("2024-01-01"), sma: 50 }];
    const result = makeResult({ dataName: "sma" });
    const listing = makeListing();

    expect(() => buildDataPoints(data, result, listing)).toThrow(
      /Indicator row missing 'timestamp' field/
    );
  });

  it("throws on an invalid timestamp string rather than silently emitting NaN", () => {
    const data: IndicatorDataRow[] = [
      { timestamp: "not-a-date", candle: makeQuote("2024-01-01"), sma: 50 }
    ];
    const result = makeResult({ dataName: "sma" });
    const listing = makeListing();

    expect(() => buildDataPoints(data, result, listing)).toThrow(
      /Indicator row has invalid timestamp for "sma": not-a-date/
    );
  });

  // Segmented level lines (e.g. monthly Pivot Points): the value is flat within
  // a window and steps at each boundary. The first point of every new window is
  // replaced with NaN so Chart.js breaks the line, rendering one horizontal
  // segment per window. Replacing (not inserting) keeps the data index-aligned.
  it("breaks segmented level lines at each window boundary", () => {
    // two flat windows (10, then 20) — boundary at the first 20.
    const data: IndicatorDataRow[] = [
      makeRow("2024-01-01", { pp: 10 }),
      makeRow("2024-01-02", { pp: 10 }),
      makeRow("2024-01-03", { pp: 20 }),
      makeRow("2024-01-04", { pp: 20 })
    ];
    const result = makeResult({ dataName: "pp" });
    const listing = makeListing({
      results: [
        {
          displayName: "Pivot Point",
          tooltipTemplate: "",
          dataName: "pp",
          dataType: "number",
          lineType: "solid",
          segmented: true,
          stack: "",
          lineWidth: 2,
          defaultColor: "#FF0000",
          order: 0
        }
      ]
    });

    const { dataPoints } = buildDataPoints(data, result, listing);
    const ys = dataPoints.map((p) => p.y);

    expect(ys[0]).toBe(10); // first window kept whole
    expect(ys[1]).toBe(10);
    expect(Number.isNaN(ys[2])).toBe(true); // boundary point nulled to break line
    expect(ys[3]).toBe(20); // remainder of the new window
  });

  it("does not break ordinary (non-segmented) lines when values change", () => {
    const data: IndicatorDataRow[] = [
      makeRow("2024-01-01", { sma: 10 }),
      makeRow("2024-01-02", { sma: 20 })
    ];
    const result = makeResult({ dataName: "sma" });
    const listing = makeListing(); // segmented not set

    const { dataPoints } = buildDataPoints(data, result, listing);

    expect(dataPoints.map((p) => p.y)).toEqual([10, 20]);
  });

  it("preserves the first real value after a leading null warmup window", () => {
    // pivots have no value until a full prior window exists (leading nulls).
    const data: IndicatorDataRow[] = [
      makeRow("2024-01-01", {}),
      makeRow("2024-01-02", {}),
      makeRow("2024-01-03", { pp: 10 }),
      makeRow("2024-01-04", { pp: 10 })
    ];

    const { dataPoints } = buildDataPoints(
      data,
      makeResult({ dataName: "pp" }),
      makeSegmentedListing("pp")
    );
    const ys = dataPoints.map((p) => p.y);

    expect(Number.isNaN(ys[0])).toBe(true); // warmup
    expect(Number.isNaN(ys[1])).toBe(true);
    expect(ys[2]).toBe(10); // first real value is a window start, not a boundary
    expect(ys[3]).toBe(10);
  });

  it("resumes level tracking across a mid-series gap without a false break", () => {
    // a missing day inside a window must not be mistaken for a window boundary.
    const data: IndicatorDataRow[] = [
      makeRow("2024-01-01", { pp: 10 }),
      makeRow("2024-01-02", {}),
      makeRow("2024-01-03", { pp: 10 }),
      makeRow("2024-01-04", { pp: 20 })
    ];

    const { dataPoints } = buildDataPoints(
      data,
      makeResult({ dataName: "pp" }),
      makeSegmentedListing("pp")
    );
    const ys = dataPoints.map((p) => p.y);

    expect(ys[0]).toBe(10);
    expect(Number.isNaN(ys[1])).toBe(true); // the gap itself
    expect(ys[2]).toBe(10); // same window resumes — not nulled as a boundary
    expect(Number.isNaN(ys[3])).toBe(true); // genuine boundary into the 20 window
  });

  it("breaks every step when the level changes on consecutive points", () => {
    const data: IndicatorDataRow[] = [
      makeRow("2024-01-01", { pp: 10 }),
      makeRow("2024-01-02", { pp: 20 }),
      makeRow("2024-01-03", { pp: 30 })
    ];

    const { dataPoints } = buildDataPoints(
      data,
      makeResult({ dataName: "pp" }),
      makeSegmentedListing("pp")
    );
    const ys = dataPoints.map((p) => p.y);

    expect(ys[0]).toBe(10);
    expect(Number.isNaN(ys[1])).toBe(true);
    expect(Number.isNaN(ys[2])).toBe(true);
  });

  it("breaks slope-segmented lines only when slope changes", () => {
    // Two linear windows: +1 slope then +2 slope.
    const data: IndicatorDataRow[] = [
      makeRow("2024-01-01", { upperChannel: 10 }),
      makeRow("2024-01-02", { upperChannel: 11 }),
      makeRow("2024-01-03", { upperChannel: 12 }),
      makeRow("2024-01-04", { upperChannel: 14 }),
      makeRow("2024-01-05", { upperChannel: 16 })
    ];

    const { dataPoints } = buildDataPoints(
      data,
      makeResult({ dataName: "upperChannel" }),
      makeSlopeSegmentedListing("upperChannel")
    );
    const ys = dataPoints.map((p) => p.y);

    expect(ys[0]).toBe(10);
    expect(ys[1]).toBe(11);
    expect(ys[2]).toBe(12);
    expect(Number.isNaN(ys[3])).toBe(true); // slope changed at new segment start
    expect(ys[4]).toBe(16);
  });
});

// ---------------------------------------------------------------------------
// addExtraBars
// ---------------------------------------------------------------------------

describe("addExtraBars", () => {
  it("appends the requested number of extra bars", () => {
    const dataPoints: ScatterDataPoint[] = [
      { x: new Date("2024-01-05").valueOf(), y: 100 } // Friday
    ];

    addExtraBars(dataPoints, 3);

    expect(dataPoints).toHaveLength(4); // 1 original + 3 extra
  });

  it("skips weekends (Saturday and Sunday)", () => {
    // 2024-01-05 is a Friday
    const dataPoints: ScatterDataPoint[] = [
      { x: new Date("2024-01-05T00:00:00Z").valueOf(), y: 100 }
    ];

    addExtraBars(dataPoints, 3);

    // Extra bars should be Mon 2024-01-08, Tue 2024-01-09, Wed 2024-01-10
    const extraDates = dataPoints.slice(1).map((dp) => new Date(dp.x as number));

    extraDates.forEach((d) => {
      // addExtraBars uses UTC day arithmetic so the cadence is deterministic
      // across client timezones — assert with getUTCDay() to match.
      const day = d.getUTCDay();
      expect(day).not.toBe(0); // not Sunday (UTC)
      expect(day).not.toBe(6); // not Saturday (UTC)
    });
  });

  it("sets extra bars y-value to NaN", () => {
    const dataPoints: ScatterDataPoint[] = [{ x: new Date("2024-01-05").valueOf(), y: 100 }];

    addExtraBars(dataPoints, 2);

    expect(dataPoints[1]?.y).toBeNaN();
    expect(dataPoints[2]?.y).toBeNaN();
  });

  it("handles empty dataPoints array (falls back to today)", () => {
    const dataPoints: ScatterDataPoint[] = [];

    addExtraBars(dataPoints, 2);

    expect(dataPoints).toHaveLength(2);
    dataPoints.forEach((dp) => {
      expect(dp.y).toBeNaN();
      expect(typeof dp.x).toBe("number");
    });
  });

  it("does nothing when extraBars is 0", () => {
    const dataPoints: ScatterDataPoint[] = [{ x: new Date("2024-01-05").valueOf(), y: 100 }];

    addExtraBars(dataPoints, 0);

    expect(dataPoints).toHaveLength(1);
  });

  it("produces strictly increasing timestamps", () => {
    const dataPoints: ScatterDataPoint[] = [{ x: new Date("2024-01-05").valueOf(), y: 100 }];

    addExtraBars(dataPoints, 5);

    for (let i = 1; i < dataPoints.length; i++) {
      expect(dataPoints[i]?.x as number).toBeGreaterThan(dataPoints[i - 1]?.x as number);
    }
  });

  it("advances from Friday to Monday correctly", () => {
    // 2024-01-05 is a Friday
    const dataPoints: ScatterDataPoint[] = [
      { x: new Date("2024-01-05T12:00:00Z").valueOf(), y: 100 }
    ];

    addExtraBars(dataPoints, 1);

    const nextDate = new Date(dataPoints[1]?.x as number);
    // Should be Monday (day 1) in UTC — addExtraBars advances via setUTCDate.
    expect(nextDate.getUTCDay()).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// getCandlePointConfiguration
// ---------------------------------------------------------------------------

describe("getCandlePointConfiguration", () => {
  const candle = makeQuote("2024-01-01", 100);

  it("returns bearish config for match=-100", () => {
    const config = getCandlePointConfiguration(-100, candle);

    expect(config.yValue).toBeCloseTo(1.01 * candle.high);
    expect(config.color).toBe("#DD2C00"); // COLORS.RED
    expect(config.rotation).toBe(180);
  });

  it("returns bullish config for match=100", () => {
    const config = getCandlePointConfiguration(100, candle);

    expect(config.yValue).toBeCloseTo(0.99 * candle.low);
    expect(config.color).toBe("#2E7D32"); // COLORS.GREEN
    expect(config.rotation).toBe(0);
  });

  it("returns neutral/default config for match=0", () => {
    const config = getCandlePointConfiguration(0, candle);

    expect(config.yValue).toBeCloseTo(0.99 * candle.low);
    expect(config.color).toBe("#9E9E9E"); // COLORS.GRAY
    expect(config.rotation).toBe(0);
  });

  it("returns neutral config for any other match value", () => {
    const config = getCandlePointConfiguration(50, candle);

    expect(config.yValue).toBeCloseTo(0.99 * candle.low);
    expect(config.color).toBe("#9E9E9E");
    expect(config.rotation).toBe(0);
  });

  it("applies multiplier correctly for bearish (high × 1.01)", () => {
    const q = makeQuote("2024-01-01", 200); // high = 202
    const config = getCandlePointConfiguration(-100, q);

    expect(config.yValue).toBe(1.01 * 202);
  });

  it("applies multiplier correctly for bullish (low × 0.99)", () => {
    const q = makeQuote("2024-01-01", 200); // low = 197
    const config = getCandlePointConfiguration(100, q);

    expect(config.yValue).toBe(0.99 * 197);
  });
});

// ---------------------------------------------------------------------------
// buildFinancialDataPoints
// ---------------------------------------------------------------------------

describe("buildFinancialDataPoints", () => {
  const result = makeResult({ dataName: "close", lineType: "candle" });

  it("maps rows to { x, o, h, l, c } points from fixed OHLC fields", () => {
    const rows: IndicatorDataRow[] = [
      { timestamp: "2024-01-02", open: 101, high: 104, low: 99, close: 103 }
    ];

    const points = buildFinancialDataPoints(rows, result);

    expect(points).toEqual([
      { x: new Date("2024-01-02").valueOf(), o: 101, h: 104, l: 99, c: 103 }
    ]);
  });

  it("keeps 1:1 row alignment, mapping missing OHLC fields to NaN", () => {
    // Window slicing is index-based, so warmup rows must become NaN
    // placeholders (drawn as gaps) rather than being dropped.
    const rows: IndicatorDataRow[] = [
      { timestamp: "2024-01-02" },
      { timestamp: "2024-01-03", open: 101, high: 104, low: 99, close: 103 }
    ];

    const points = buildFinancialDataPoints(rows, result);

    expect(points).toHaveLength(2);
    expect(points[0]?.o).toBeNaN();
    expect(points[0]?.h).toBeNaN();
    expect(points[0]?.l).toBeNaN();
    expect(points[0]?.c).toBeNaN();
    expect(points[1]?.c).toBe(103);
  });

  it("treats explicit null OHLC as a gap, the same as a missing field", () => {
    // The .NET API emits null (not a missing key, and never NaN) for warmup and
    // unavailable periods, so nulls arrive here in normal operation.
    const rows: IndicatorDataRow[] = [
      { timestamp: "2024-01-02", open: null, high: null, low: null, close: null },
      { timestamp: "2024-01-03", open: 101, high: 104, low: 99, close: 103 }
    ];

    const points = buildFinancialDataPoints(rows, result);

    expect(points).toHaveLength(2);
    expect(points[0]?.l).toBeNaN();
    expect(points[1]?.l).toBe(99);
  });

  it("keeps every slot when a single bar in a long series is unusable", () => {
    // One bad bar leaves a hole in place; it must not drop the slot and shift
    // every later bar left. Positions come from each row's own timestamp, so
    // the surrounding bars stay exactly where they were.
    const rows: IndicatorDataRow[] = Array.from({ length: 300 }, (_, i) => ({
      timestamp: new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString(),
      open: 100 + i,
      high: 104 + i,
      low: 99 + i,
      close: 103 + i
    }));
    const holed = rows[150];
    assert.isDefined(holed);
    rows[150] = { ...holed, open: null, high: null, low: null, close: null };

    const points = buildFinancialDataPoints(rows, result);

    expect(points).toHaveLength(300);
    expect(points[150]?.l).toBeNaN();
    expect(points.filter((p) => Number.isNaN(p.l))).toHaveLength(1);
    // Neighbours keep their own values, and every slot keeps its own x.
    expect(points[149]?.l).toBe(99 + 149);
    expect(points[151]?.l).toBe(99 + 151);
    expect(points.map((p) => p.x)).toEqual(
      rows.map((r) => new Date(r.timestamp as string).valueOf())
    );
  });

  it("throws when a row is missing its timestamp", () => {
    const rows: IndicatorDataRow[] = [{ open: 101, high: 104, low: 99, close: 103 }];

    expect(() => buildFinancialDataPoints(rows, result)).toThrow(/missing 'timestamp'/);
  });

  it("throws when a row has an unparseable timestamp", () => {
    const rows: IndicatorDataRow[] = [
      { timestamp: "not-a-date", open: 101, high: 104, low: 99, close: 103 }
    ];

    expect(() => buildFinancialDataPoints(rows, result)).toThrow(/invalid timestamp/);
  });
});

// ---------------------------------------------------------------------------
// addExtraFinancialBars
// ---------------------------------------------------------------------------

describe("addExtraFinancialBars", () => {
  it("pads with all-NaN OHLC points on future business days", () => {
    const points = [{ x: new Date("2024-06-14T00:00:00Z").valueOf(), o: 1, h: 2, l: 0, c: 1 }]; // Friday

    addExtraFinancialBars(points, 2);

    expect(points).toHaveLength(3);
    // Friday → Monday → Tuesday (weekend skipped)
    expect(points[1]?.x).toBe(new Date("2024-06-17T00:00:00Z").valueOf());
    expect(points[2]?.x).toBe(new Date("2024-06-18T00:00:00Z").valueOf());
    [points[1], points[2]].forEach((p) => {
      expect(p?.o).toBeNaN();
      expect(p?.h).toBeNaN();
      expect(p?.l).toBeNaN();
      expect(p?.c).toBeNaN();
    });
  });

  it("produces the same padded x values as addExtraBars for shared axes", () => {
    // Candle and line datasets on the same chart must stay x-aligned, so the
    // two padding paths must walk identical business-day cadences.
    const start = new Date("2024-06-13T00:00:00Z").valueOf();
    const linePoints: ScatterDataPoint[] = [{ x: start, y: 5 }];
    const candlePoints = [{ x: start, o: 1, h: 2, l: 0, c: 1 }];

    addExtraBars(linePoints, 4);
    addExtraFinancialBars(candlePoints, 4);

    expect(candlePoints.map((p) => p.x)).toEqual(linePoints.map((p) => p.x));
  });
});
