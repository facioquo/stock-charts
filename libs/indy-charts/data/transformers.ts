import { type ScatterDataPoint } from "chart.js";

import { type FinancialDataPoint } from "../types/financial.types";
import { COLORS } from "../theme/colors";
import {
  type IndicatorDataRow,
  type IndicatorListing,
  type IndicatorResult,
  type Bar
} from "../config/types";

const CANDLE_HIGH_MULTIPLIER = 1.01;
const CANDLE_LOW_MULTIPLIER = 0.99;
const SEGMENT_EPSILON = 1e-8;

const CATEGORIES = {
  CANDLESTICK_PATTERN: "candlestick-pattern"
} as const;

export function processQuoteData(quotes: Bar[]): {
  priceData: FinancialDataPoint[];
  volumeAxisSize: number;
} {
  const priceData: FinancialDataPoint[] = [];
  let sumVol = 0;

  quotes.forEach((q: Bar) => {
    priceData.push({
      x: new Date(q.timestamp).valueOf(),
      o: q.open,
      h: q.high,
      l: q.low,
      c: q.close
    });

    sumVol += q.volume;
  });

  const volumeAxisSize = 20 * (sumVol / Math.max(1, quotes.length)) || 0;

  return { priceData, volumeAxisSize };
}

export function buildDataPoints(
  data: IndicatorDataRow[],
  result: IndicatorResult,
  listing: IndicatorListing
): {
  dataPoints: ScatterDataPoint[];
  pointColor: string[];
  pointRotation: number[];
  hasConditionalColor: boolean;
} {
  const dataPoints: ScatterDataPoint[] = [];
  const pointColor: string[] = [];
  const pointRotation: number[] = [];
  let hasConditionalColor = false;

  const resultConfig = listing.results.find((x) => x.dataName === result.dataName);

  // A segmented line breaks where the first value of each new window becomes NaN. Replacing the value,
  // not inserting one, keeps the dataset index-aligned with the quotes for window slicing. On a series
  // that changes at every point this would blank everything after the first value.
  const segmented = resultConfig?.segmented === true;
  const segmentMode = resultConfig?.segmentMode ?? "step";
  let previousLevel: number | undefined;
  let previousSlope: number | undefined;

  data.forEach((row) => {
    const rawValue: unknown = row[result.dataName];
    let yValue = typeof rawValue === "number" ? rawValue : undefined;

    // Fixture rows may omit the `candle` field that the API sends.
    if (yValue !== undefined && listing.category === CATEGORIES.CANDLESTICK_PATTERN && row.candle) {
      const rawMatch = row["match"];
      const matchValue = typeof rawMatch === "number" ? rawMatch : 0;
      const candleConfig = getCandlePointConfiguration(matchValue, row.candle);
      yValue = candleConfig.yValue;
      pointColor.push(candleConfig.color);
      pointRotation.push(candleConfig.rotation);
      hasConditionalColor = true;
    } else {
      // Histograms such as the Gator Oscillator are green while widening and red while narrowing.
      const expandingColor = resolveExpandingColor(row, result.dataName);
      if (expandingColor) {
        pointColor.push(expandingColor);
        hasConditionalColor = true;
      } else {
        pointColor.push(resultConfig?.defaultColor ?? COLORS.GRAY);
      }
      pointRotation.push(0);
    }

    if (typeof yValue !== "number") {
      yValue = NaN;
      previousLevel = undefined;
      previousSlope = undefined;
    } else if (segmented) {
      if (segmentMode === "slope") {
        const currentLevel = yValue;
        if (previousLevel !== undefined) {
          const slope = currentLevel - previousLevel;
          const isBoundary =
            previousSlope !== undefined && !nearlyEqual(slope, previousSlope, SEGMENT_EPSILON);
          previousSlope = slope;
          previousLevel = currentLevel;
          if (isBoundary) {
            yValue = NaN;
          }
        } else {
          previousLevel = currentLevel;
          previousSlope = undefined;
        }
      } else {
        const isBoundary =
          previousLevel !== undefined && !nearlyEqual(yValue, previousLevel, SEGMENT_EPSILON);
        previousLevel = yValue;
        if (isBoundary) {
          yValue = NaN;
        }
      }
    }
    if (row.timestamp == null) {
      throw new Error(`Indicator row missing 'timestamp' field for "${result.dataName}"`);
    }
    const x = new Date(row.timestamp).valueOf();
    if (!Number.isFinite(x)) {
      throw new Error(
        `Indicator row has invalid timestamp for "${result.dataName}": ${String(row.timestamp)}`
      );
    }
    dataPoints.push({ x, y: yValue });
  });

  return { dataPoints, pointColor, pointRotation, hasConditionalColor };
}

function nearlyEqual(a: number, b: number, epsilon: number): boolean {
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= epsilon * scale;
}

/**
 * The per-bar color of a series with a companion `<dataName>IsExpanding` flag: green while the value
 * grows, red while it shrinks. `undefined` without the flag, so callers use the static color.
 */
function resolveExpandingColor(row: IndicatorDataRow, dataName: string): string | undefined {
  const flag = row[`${dataName}IsExpanding`];
  if (typeof flag !== "boolean") return undefined;
  return flag ? COLORS.GREEN : COLORS.RED;
}

/**
 * Builds OHLC points for a candle-rendered result (lineType "candle", e.g. Heikin-Ashi) from the row's
 * `open`/`high`/`low`/`close` fields. A non-numeric field becomes NaN, drawn as a gap, because window
 * slicing needs rows and quotes to stay index-aligned.
 */
export function buildFinancialDataPoints(
  data: IndicatorDataRow[],
  result: IndicatorResult
): FinancialDataPoint[] {
  return data.map((row) => {
    if (row.timestamp == null) {
      throw new Error(`Indicator row missing 'timestamp' field for "${result.dataName}"`);
    }
    const x = new Date(row.timestamp).valueOf();
    if (!Number.isFinite(x)) {
      throw new Error(
        `Indicator row has invalid timestamp for "${result.dataName}": ${String(row.timestamp)}`
      );
    }
    return {
      x,
      o: numberOrNaN(row.open),
      h: numberOrNaN(row.high),
      l: numberOrNaN(row.low),
      c: numberOrNaN(row.close)
    };
  });
}

function numberOrNaN(value: unknown): number {
  return typeof value === "number" ? value : NaN;
}

/**
 * Trailing x-axis timestamps past the last data point, one business day per bar. UTC methods keep the
 * dates the same in every client time zone.
 */
function extraBarTimestamps(
  dataPoints: ReadonlyArray<{ x: number | null }>,
  extraBars: number
): number[] {
  const maxTime =
    dataPoints.length > 0
      ? Math.max(
          ...dataPoints.map((h) => {
            const dateTime = h.x != null ? new Date(h.x).getTime() : 0;
            return Number.isFinite(dateTime) ? dateTime : 0;
          })
        )
      : 0;

  const baseDate = maxTime > 0 ? new Date(maxTime) : new Date();

  const timestamps: number[] = [];
  for (let i = 0; i < extraBars; i++) {
    do {
      baseDate.setUTCDate(baseDate.getUTCDate() + 1);
    } while (baseDate.getUTCDay() === 0 || baseDate.getUTCDay() === 6);
    timestamps.push(baseDate.valueOf());
  }
  return timestamps;
}

export function addExtraBars(dataPoints: ScatterDataPoint[], extraBars: number): void {
  extraBarTimestamps(dataPoints, extraBars).forEach((x) => dataPoints.push({ x, y: NaN }));
}

/**
 * Candle-series counterpart of {@link addExtraBars}: pads with all-NaN points, which draw nothing and
 * show no tooltip, so candle and line datasets stay x-aligned.
 */
export function addExtraFinancialBars(dataPoints: FinancialDataPoint[], extraBars: number): void {
  extraBarTimestamps(dataPoints, extraBars).forEach((x) =>
    dataPoints.push({ x, o: NaN, h: NaN, l: NaN, c: NaN })
  );
}

export function getCandlePointConfiguration(
  match: number,
  candle: Bar
): { yValue: number; color: string; rotation: number } {
  switch (match) {
    case -100:
      return {
        yValue: CANDLE_HIGH_MULTIPLIER * candle.high,
        color: COLORS.RED,
        rotation: 180
      };
    case 100:
      return {
        yValue: CANDLE_LOW_MULTIPLIER * candle.low,
        color: COLORS.GREEN,
        rotation: 0
      };
    default:
      return {
        yValue: CANDLE_LOW_MULTIPLIER * candle.low,
        color: COLORS.GRAY,
        rotation: 0
      };
  }
}
