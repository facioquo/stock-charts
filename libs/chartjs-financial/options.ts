import { Chart, type ChartOptions } from "chart.js";

import { type FinancialPalette } from "./types/financial.types";
import { setFinancialDefaults } from "./helpers/defaults";

interface CandlestickElementDefaults {
  color: FinancialPalette["candle"];
  borderColor: FinancialPalette["candleBorder"];
}

export function applyFinancialElementTheme(palette: FinancialPalette): void {
  setFinancialDefaults(palette);

  const candleDefaults = Chart.defaults.elements as unknown as {
    candlestick: CandlestickElementDefaults;
  };

  candleDefaults.candlestick.color = { ...palette.candle };
  candleDefaults.candlestick.borderColor = { ...palette.candleBorder };
}

/** Applies baseline performance-safe financial chart options. */
export function buildFinancialChartOptions(base: ChartOptions): ChartOptions {
  const { tooltip, ...otherPlugins } = base.plugins ?? {};
  const options: ChartOptions = {
    ...base,
    plugins: tooltip ? { ...otherPlugins, tooltip: { ...tooltip } } : otherPlugins
  };

  options.animation = false;
  if (options.plugins?.tooltip) {
    options.plugins.tooltip.intersect = false;
  }

  return options;
}
