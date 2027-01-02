import { describe, expect, it } from "vitest";

import { FinancialController } from "./financial.controller";

interface ParsedBar {
  x: number;
  o: number;
  h: number;
  l: number;
  c: number;
}

const iScale = { axis: "x" as const };
const vScale = {};

/** What `getMinMax` returns when it has nothing to contribute to a scale. */
const EMPTY_RANGE = { min: Number.POSITIVE_INFINITY, max: Number.NEGATIVE_INFINITY };

/** `getMinMax` reads only `_cachedMeta`, so a stub stands in for a live chart and canvas. */
function minMax(parsed: ParsedBar[], scale: object = vScale): { min: number; max: number } {
  const stub = {
    _cachedMeta: { iScale, vScale, _parsed: parsed }
  } as unknown as FinancialController;

  return FinancialController.prototype.getMinMax.call(stub, scale);
}

function bar(x: number, o: number, h: number, l: number, c: number): ParsedBar {
  return { x, o, h, l, c };
}

/** Trailing all-NaN padding, as emitted by indy-charts `addExtraFinancialBars`. */
function padding(x: number): ParsedBar {
  return { x, o: NaN, h: NaN, l: NaN, c: NaN };
}

describe("FinancialController.getMinMax", () => {
  it("spans the low/high range of the value scale", () => {
    expect(minMax([bar(1, 100, 110, 95, 105), bar(2, 105, 120, 102, 118)])).toEqual({
      min: 95,
      max: 120
    });
  });

  it("returns first/last index values for the index scale", () => {
    expect(minMax([bar(10, 100, 110, 95, 105), bar(20, 105, 120, 102, 118)], iScale)).toEqual({
      min: 10,
      max: 20
    });
  });

  it("ignores trailing NaN padding bars", () => {
    // One NaN low or high must not poison Math.min/Math.max: an unbounded scale clamps every candle off-canvas.
    const parsed = [bar(1, 100, 110, 95, 105), bar(2, 105, 120, 102, 118), padding(3), padding(4)];

    expect(minMax(parsed)).toEqual({ min: 95, max: 120 });
  });

  it("ignores NaN gaps in the middle of a series", () => {
    const parsed = [bar(1, 100, 110, 95, 105), padding(2), bar(3, 105, 120, 102, 118)];

    expect(minMax(parsed)).toEqual({ min: 95, max: 120 });
  });

  it("scales a long series from its usable bars when one is unusable", () => {
    // One bad bar leaves a hole in place; the others still define the range and keep their own slots.
    const parsed = Array.from({ length: 300 }, (_, i) => bar(i, 100 + i, 104 + i, 99 + i, 103 + i));
    parsed[150] = padding(150);

    expect(minMax(parsed)).toEqual({ min: 99, max: 104 + 299 });
  });

  it("ignores a bar with only one end non-finite", () => {
    // A row with a good low beside a null high draws no wick, so its good end must not stretch the axis.
    const parsed = [
      bar(1, 100, 110, 95, 105),
      { x: 2, o: 105, h: NaN, l: 1, c: 118 },
      { x: 3, o: 105, h: 999, l: NaN, c: 118 }
    ];

    expect(minMax(parsed)).toEqual({ min: 95, max: 110 });
  });

  it("ignores infinite lows and highs", () => {
    const parsed = [bar(1, 100, 110, 95, 105), bar(2, 105, Infinity, -Infinity, 118)];

    expect(minMax(parsed)).toEqual({ min: 95, max: 110 });
  });

  it("claims no range when every bar is non-finite", () => {
    // Chart.js folds ranges with Math.min/Math.max, so an inverted one is a no-op, while a concrete 0-1
    // would drag a co-plotted series' floor down to zero.
    expect(minMax([padding(1), padding(2), padding(3)])).toEqual(EMPTY_RANGE);
  });

  it("claims no range when there is no data at all", () => {
    expect(minMax([])).toEqual(EMPTY_RANGE);
  });

  it("scales a lone bar to its own low/high", () => {
    expect(minMax([bar(1, 100, 110, 95, 105)])).toEqual({ min: 95, max: 110 });
  });

  it("claims no index range below two bars", () => {
    // Two points are needed to describe a span.
    expect(minMax([bar(10, 100, 110, 95, 105)], iScale)).toEqual(EMPTY_RANGE);
    expect(minMax([], iScale)).toEqual(EMPTY_RANGE);
  });
});

describe("FinancialController tooltip label", () => {
  const callbacks = (
    FinancialController.overrides as unknown as {
      plugins: {
        tooltip: {
          callbacks: {
            label: (ctx: {
              parsed: Record<string, number>;
              dataset: { type?: string; label?: string };
              formattedValue: string;
            }) => string;
          };
        };
      };
    }
  ).plugins.tooltip.callbacks;

  it("describes a candle by its open, high, low, and close", () => {
    const label = callbacks.label({
      parsed: { o: 1, h: 3, l: 0, c: 2 },
      dataset: { type: "candlestick" },
      formattedValue: ""
    });

    expect(label).toBe("O: 1  H: 3  L: 0  C: 2");
  });

  it("reports an indicator line under its own label", () => {
    const label = callbacks.label({
      parsed: { y: 101.5 },
      dataset: { type: "line", label: "BB(20,2)" },
      formattedValue: "101.5"
    });

    expect(label).toBe("BB(20,2): 101.5");
  });

  it("leaves bar series such as volume out of the tooltip", () => {
    const label = callbacks.label({
      parsed: { y: 5000 },
      dataset: { type: "bar", label: "Volume" },
      formattedValue: "5000"
    });

    expect(label).toBe("");
  });
});
