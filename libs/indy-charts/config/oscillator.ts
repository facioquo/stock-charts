import {
  type CartesianScaleOptions,
  type ChartConfiguration,
  type ChartOptions,
  type Tick
} from "chart.js";

import { type ChartSettings } from "./types";
import { baseChartOptions } from "./common";

/**
 * Fewest y-axis ticks at which the first and last labels are dropped. With `ticks.mirror` those labels
 * can clip at the pane edge, but a short pane fits only two or three, so dropping them would leave its
 * axis unreadable.
 */
const MIN_TICKS_TO_TRIM_BOUNDS = 4;

/**
 * Suffixes for large axis labels, largest first, each taken once the biggest label
 * reaches its floor. K waits for 10,000 so a pane in the low thousands keeps plain
 * numbers rather than reading 0.2K to 0.8K.
 */
const AXIS_UNITS = [
  { floor: 1_000_000_000, divisor: 1_000_000_000, suffix: "B" },
  { floor: 1_000_000, divisor: 1_000_000, suffix: "M" },
  { floor: 10_000, divisor: 1_000, suffix: "K" }
] as const;

/** Whether the label at `index` is dropped as a bound; see {@link MIN_TICKS_TO_TRIM_BOUNDS}. */
function isTrimmedBound(index: number, count: number): boolean {
  return count >= MIN_TICKS_TO_TRIM_BOUNDS && (index === 0 || index === count - 1);
}

/**
 * One unit for the whole axis: the largest its biggest drawn label reaches, so 3 billion reads 3B, not
 * 3000M. A trimmed bound is never drawn, so it does not count.
 */
function axisUnit(values: readonly Tick[]): (typeof AXIS_UNITS)[number] | undefined {
  const drawn = values.filter((_, index) => !isTrimmedBound(index, values.length));
  const largest = Math.max(0, ...drawn.map((tick) => Math.abs(tick.value)));
  return AXIS_UNITS.find((unit) => largest >= unit.floor);
}

export function baseOscillatorConfig(settings: ChartSettings): ChartConfiguration {
  const config: ChartConfiguration = {
    type: "line",
    data: {
      datasets: []
    },
    options: baseOscillatorOptions(settings)
  };

  return config;
}

export function baseOscillatorOptions(settings: ChartSettings): ChartOptions {
  const options = baseChartOptions(settings);

  if (options.scales?.["x"]) {
    options.scales["x"].display = false;
  }

  if (!options.scales || !options.scales["y"]) return options;
  const y = options.scales["y"] as CartesianScaleOptions;

  y.ticks.callback = (value: string | number, index, values) => {
    const numValue = typeof value === "string" ? parseFloat(value) : value;
    const v = Math.abs(numValue);

    if (isTrimmedBound(index, values.length)) return null;

    const unit = axisUnit(values);
    if (unit && numValue !== 0)
      return `${String(Number((numValue / unit.divisor).toFixed(2)))}${unit.suffix}`;
    else if (v > 10) return Math.trunc(numValue);
    else if (v > 0.001) return Math.round((numValue + Number.EPSILON) * 100000) / 100000;
    else if (v > 0) return numValue.toExponential(2);
    else return Math.round((numValue + Number.EPSILON) * 100000000) / 100000000;
  };

  return options;
}
