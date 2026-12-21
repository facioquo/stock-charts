/*
 * Derived from chartjs-chart-financial (https://github.com/chartjs/chartjs-chart-financial)
 * Version reference: upstream plugin v0.2.x API surface.
 * License: MIT.
 */

import { BarController, defaults } from "chart.js";
import { clipArea, isNullOrUndef, unclipArea } from "chart.js/helpers";

import { computeMinSampleSize } from "../helpers/sample-size";
import { type FinancialDataPoint } from "../types/financial.types";

interface ParsedFinancialLike {
  x: number;
  o: number;
  h: number;
  l: number;
  c: number;
  y?: number | null;
}

interface ControllerMetaLike {
  iScale: {
    axis: "x" | "y";
    _startPixel: number;
    _endPixel: number;
    ticks: unknown[];
    _length?: number;
    left: number;
    right: number;
    top: number;
    bottom: number;
    isHorizontal?: () => boolean;
    getPixelForTick: (index: number) => number;
    getPixelForValue: (value: number) => number;
    getLabelForValue: (value: number) => string;
  };
  vScale: {
    getBasePixel: () => number;
    getPixelForValue: (value: number) => number;
  };
  _parsed: ParsedFinancialLike[];
  data: Array<{ draw: (ctx: CanvasRenderingContext2D) => void }>;
}

interface FinancialControllerInternals {
  _cachedMeta: ControllerMetaLike;
  options: {
    barThickness?: number;
    categoryPercentage: number;
    barPercentage: number;
  };
  _ctx: CanvasRenderingContext2D;
  _ruler?: unknown;
  _getStackCount: () => number;
  _calculateBarIndexPixels: (
    index: number,
    ruler: Ruler,
    options: unknown
  ) => { center: number; size: number };
  chart: {
    ctx: CanvasRenderingContext2D;
    data: {
      datasets: Array<{
        data: FinancialDataPoint[];
      }>;
    };
    chartArea: {
      left: number;
      top: number;
      right: number;
      bottom: number;
    };
  };
  index: number;
}

interface Ruler {
  min: number;
  pixels: number[];
  start: number;
  end: number;
  stackCount: number;
  scale: ControllerMetaLike["iScale"];
  ratio: number;
}

/**
 * The "no data to contribute" range for {@link FinancialController.getMinMax}.
 *
 * Chart.js seeds `Scale.getMinMax` with these same values and folds every
 * dataset in with `Math.min`/`Math.max`, so an inverted range is a no-op:
 * sibling datasets keep their own bounds instead of being widened. Returning a
 * concrete span here — 0-1, say — would instead be a claim that the series
 * holds values in that range, which reads as real data on a price axis and
 * drags any co-plotted series' floor down with it.
 *
 * When nothing at all is on the scale, Chart.js applies its own empty-scale
 * default; that is the framework's call to make, not this controller's.
 */
const EMPTY_RANGE = { min: Number.POSITIVE_INFINITY, max: Number.NEGATIVE_INFINITY };

export class FinancialController extends BarController {
  static overrides = {
    label: "",
    parsing: false,
    hover: {
      mode: "label"
    },
    datasets: {
      categoryPercentage: 0.8,
      barPercentage: 0.9,
      animation: {
        numbers: {
          type: "number",
          properties: ["x", "y", "base", "width", "open", "high", "low", "close"]
        }
      }
    },
    plugins: {
      tooltip: {
        intersect: false,
        mode: "index",
        callbacks: {
          label(ctx: {
            parsed: ParsedFinancialLike;
            dataset: { type?: string; label?: string };
            formattedValue: string;
          }): string {
            const point = ctx.parsed;
            if (!isNullOrUndef(point.y)) {
              // Indicator lines report their own value; bars (volume) stay out of the tooltip.
              return ctx.dataset.type === "line"
                ? `${ctx.dataset.label ?? ""}: ${ctx.formattedValue}`
                : "";
            }

            const { o, h, l, c } = point;
            return `O: ${String(o)}  H: ${String(h)}  L: ${String(l)}  C: ${String(c)}`;
          }
        }
      }
    }
  };

  override getLabelAndValue(index: number): { label: string; value: string } {
    const controller = this as unknown as FinancialControllerInternals;
    const parsed = this.getParsed(index) as ParsedFinancialLike;
    const axis = controller._cachedMeta.iScale.axis;
    const { o, h, l, c } = parsed;

    return {
      label: controller._cachedMeta.iScale.getLabelForValue(parsed[axis] ?? 0),
      value: `O: ${String(o)}  H: ${String(h)}  L: ${String(l)}  C: ${String(c)}`
    };
  }

  override getAllParsedValues(): number[] {
    const controller = this as unknown as FinancialControllerInternals;
    const axis = controller._cachedMeta.iScale.axis;
    return controller._cachedMeta._parsed.map((point) => point[axis] ?? 0);
  }

  override getMinMax(scale: object): { min: number; max: number } {
    const controller = this as unknown as FinancialControllerInternals;
    const parsed = controller._cachedMeta._parsed;
    const axis = controller._cachedMeta.iScale.axis;

    if (scale === controller._cachedMeta.iScale) {
      // Fewer than two bars cannot describe a span, so claim no range at all.
      return parsed.length < 2
        ? EMPTY_RANGE
        : { min: parsed[0]?.[axis] ?? 0, max: parsed[parsed.length - 1]?.[axis] ?? 0 };
    }

    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;

    // Skip non-finite bars. A single NaN low or high would otherwise poison
    // the whole reduction — `Math.min(x, NaN)` is NaN — leaving the value
    // scale with no usable bounds, so Chart.js clamped every candle
    // off-canvas. Callers legitimately pad OHLC series with all-NaN bars to
    // keep them x-aligned with line/bar series that carry the same trailing
    // padding (see indy-charts `addExtraFinancialBars`), and gaps in real data
    // parse the same way.
    //
    // Both ends must be finite for a bar to count. A half-damaged bar draws no
    // high-low wick, so letting its good end stretch the axis would reserve
    // room for something that never appears.
    for (const point of parsed) {
      if (!Number.isFinite(point.l) || !Number.isFinite(point.h)) {
        continue;
      }

      min = Math.min(min, point.l);
      max = Math.max(max, point.h);
    }

    // Nothing finite leaves min/max as EMPTY_RANGE, which is exactly right:
    // damaged or absent bars are simply not drawn and contribute no bounds.
    return { min, max };
  }

  _getRuler(): Ruler {
    const controller = this as unknown as FinancialControllerInternals;
    const iScale = controller._cachedMeta.iScale;
    const axis = iScale.axis;
    const pixels: number[] = [];

    for (let i = 0; i < controller._cachedMeta.data.length; ++i) {
      const parsed = this.getParsed(i) as ParsedFinancialLike;
      pixels.push(iScale.getPixelForValue(parsed[axis] ?? 0));
    }

    const barThickness = controller.options.barThickness;
    const min = computeMinSampleSize(iScale, pixels);

    return {
      min,
      pixels,
      start: iScale._startPixel,
      end: iScale._endPixel,
      stackCount: controller._getStackCount(),
      scale: iScale,
      ratio: barThickness
        ? 1
        : controller.options.categoryPercentage * controller.options.barPercentage
    };
  }

  calculateElementProperties(
    index: number,
    ruler: Ruler,
    reset: boolean,
    options: unknown
  ): {
    base: number;
    x: number;
    y: number;
    width: number;
    open: number;
    high: number;
    low: number;
    close: number;
    direction: "up" | "down" | "unchanged";
  } {
    const controller = this as unknown as FinancialControllerInternals;
    const vScale = controller._cachedMeta.vScale;
    const base = vScale.getBasePixel();
    const iPixels = controller._calculateBarIndexPixels(index, ruler, options);

    // Defensive check for data access
    const data = controller.chart.data.datasets[controller.index]?.data[index];
    if (
      !data ||
      typeof data.o !== "number" ||
      typeof data.h !== "number" ||
      typeof data.l !== "number" ||
      typeof data.c !== "number"
    ) {
      // Return safe defaults if data is missing or invalid
      return {
        base,
        x: iPixels.center,
        y: base,
        width: iPixels.size,
        open: base,
        high: base,
        low: base,
        close: base,
        direction: "unchanged" as const
      };
    }

    const open = vScale.getPixelForValue(data.o);
    const high = vScale.getPixelForValue(data.h);
    const low = vScale.getPixelForValue(data.l);
    const close = vScale.getPixelForValue(data.c);

    const direction = data.c > data.o ? "up" : data.c < data.o ? "down" : "unchanged";

    return {
      base: reset ? base : low,
      x: iPixels.center,
      y: (low + high) / 2,
      width: iPixels.size,
      open,
      high,
      low,
      close,
      direction
    };
  }

  override draw(): void {
    const controller = this as unknown as FinancialControllerInternals;
    const chart = controller.chart;
    const rects = controller._cachedMeta.data;

    clipArea(chart.ctx, chart.chartArea);
    for (const rect of rects) {
      rect.draw(chart.ctx);
    }
    unclipArea(chart.ctx);
  }
}

const currentDefaults = defaults as unknown as {
  financial?: {
    color: { up: string; down: string; unchanged: string };
  };
};

currentDefaults.financial ??= {
  color: {
    up: "rgba(80, 160, 115, 1)",
    down: "rgba(215, 85, 65, 1)",
    unchanged: "rgba(90, 90, 90, 1)"
  }
};
