import { type ScatterDataPoint } from "chart.js";

import { PRICE_DATASET_ORDER } from "@facioquo/chartjs-chart-financial";

import {
  type ChartThreshold,
  type IndicatorDataset,
  type IndicatorResult,
  type IndicatorResultConfig
} from "./types";

const THRESHOLD_ORDER_OFFSET = 100;

export function baseDataset(r: IndicatorResult, c: IndicatorResultConfig): IndicatorDataset {
  switch (r.lineType) {
    case "solid": {
      const lineDataset: IndicatorDataset = {
        label: r.label,
        type: "line",
        data: [],
        yAxisID: "y",
        pointRadius: 0,
        borderWidth: r.lineWidth,
        borderColor: r.color,
        backgroundColor: r.color,
        fill:
          c.fill == null
            ? false
            : {
                target: c.fill.target,
                above: c.fill.colorAbove,
                below: c.fill.colorBelow
              },
        order: r.order
      };
      return lineDataset;
    }

    case "dash": {
      const dashDataset: IndicatorDataset = {
        label: r.label,
        type: "line",
        data: [],
        yAxisID: "y",
        pointRadius: 0,
        borderWidth: r.lineWidth,
        borderDash: [3, 2],
        borderColor: r.color,
        backgroundColor: r.color,
        order: r.order
      };
      return dashDataset;
    }

    case "dots": {
      const dotsDataset: IndicatorDataset = {
        label: r.label,
        type: "line",
        data: [],
        yAxisID: "y",
        pointRadius: r.lineWidth,
        pointBorderWidth: 0,
        pointBorderColor: r.color,
        pointBackgroundColor: r.color,
        showLine: false,
        order: r.order
      };
      return dotsDataset;
    }

    case "bar": {
      const barDataset: IndicatorDataset = {
        label: r.label,
        type: "bar",
        data: [],
        yAxisID: "y",
        borderWidth: 0,
        borderColor: r.color,
        backgroundColor: r.color,
        order: r.order
      };

      if (c.stack) {
        barDataset.stack = c.stack;
      }
      return barDataset;
    }

    case "pointer": {
      const ptDataset: IndicatorDataset = {
        label: r.label,
        type: "line",
        data: [],
        yAxisID: "y",
        pointRadius: r.lineWidth,
        pointBorderWidth: 0,
        pointBorderColor: r.color,
        pointBackgroundColor: r.color,
        pointStyle: "triangle",
        pointRotation: 0,
        showLine: false,
        order: r.order
      };
      return ptDataset;
    }

    case "candle": {
      // OHLC series (e.g. Heikin-Ashi) replace the price candles, so they take the price layer, not the
      // listing's `order`. Colors come from the themed candlestick element defaults.
      const candleDataset: IndicatorDataset = {
        label: r.label,
        type: "candlestick",
        data: [],
        yAxisID: "y",
        order: PRICE_DATASET_ORDER
      };
      return candleDataset;
    }

    case "none": {
      // Hidden, not left out: line offset fills count datasets by index.
      const noneDataset: IndicatorDataset = {
        label: r.label,
        type: "line",
        data: [],
        yAxisID: "y",
        showLine: false,
        skipTooltip: true,
        pointRadius: 0,
        borderWidth: 0,
        borderColor: r.color,
        backgroundColor: r.color,
        fill: false,
        order: r.order
      };
      return noneDataset;
    }
  }

  throw new Error(`Unsupported lineType: "${r.lineType}" for result "${r.dataName}"`);
}

export function createThresholdDataset(
  threshold: ChartThreshold,
  firstResult: IndicatorResult,
  index: number
): IndicatorDataset {
  // Thresholds are datasets, not annotations, because offset fills work only between datasets.
  const lineData: ScatterDataPoint[] = firstResult.dataset.data.map((d) => ({
    x: d.x,
    y: threshold.value
  }));

  return {
    label: "threshold",
    type: "line",
    skipTooltip: true,
    data: lineData,
    yAxisID: "y",
    pointRadius: 0,
    borderWidth: 1.5,
    borderDash: threshold.style === "dash" ? [5, 2] : [],
    borderColor: threshold.color,
    backgroundColor: threshold.color,
    spanGaps: true,
    fill:
      threshold.fill == null
        ? false
        : {
            target: threshold.fill.target,
            above: threshold.fill.colorAbove,
            below: threshold.fill.colorBelow
          },
    order: index + THRESHOLD_ORDER_OFFSET
  };
}
