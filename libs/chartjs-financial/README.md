# @facioquo/chartjs-chart-financial

Candlestick, OHLC, and volume chart types for Chart.js, based on [chartjs/chartjs-chart-financial](https://github.com/chartjs/chartjs-chart-financial).

This package is private to the workspace. [`@facioquo/indy-charts`](../indy-charts) bundles it, and its `setupIndyCharts()` registers these chart types, so its users need nothing from here.

## Quick start

```typescript
import { Chart, registerables } from "chart.js";
import { registerFinancialCharts } from "@facioquo/chartjs-chart-financial";

Chart.register(...registerables);
registerFinancialCharts();

export const chart = new Chart(ctx, {
  type: "candlestick",
  data: {
    datasets: [
      {
        label: "Stock Price",
        data: [
          { x: "2024-01-01", o: 100, h: 110, l: 95, c: 105 },
          { x: "2024-01-02", o: 105, h: 115, l: 103, c: 112 }
        ]
      }
    ]
  }
});
```

## Chart types

- **`candlestick`** and **`ohlc`** take the same `{ x, o, h, l, c }` points.
- **Volume** is a bar dataset: build it with `buildVolumeDataset()`.

## API reference

### Registration

- `registerFinancialCharts()`: Register all financial chart types with Chart.js
- `financialRegisterables`: Array of registerables for manual registration

### Factory functions

- `buildCandlestickDataset(priceData, borderColor)`: Create a candlestick dataset from normalized OHLC points
- `buildVolumeDataset(quotes, extraBars, palette)`: Create a volume dataset with up/down/unchanged candle coloring
- `buildFinancialChartOptions(base)`: Wrap base chart options with financial-safe defaults (animations off, non-intersecting tooltip)
- `applyFinancialElementTheme(palette)`: Apply a `FinancialPalette` to Chart.js global element defaults
- `toFinancialDataPoint(quote)`: Convert a quote-like object to a `FinancialDataPoint`

### Theme

- `COLORS`: Color constants for financial charts
- `getCandleColor(open, close, palette)`: Determine candle color based on price movement
- `getVolumeColor(open, close, palette)`: Determine volume bar color based on price movement
- `getFinancialPalette(mode)`: Get color palette for `'light'` or `'dark'` theme

## Types

- `FinancialDataPoint`: OHLC data structure
- `FinancialDatasetOptions`: Dataset configuration options
- `FinancialPalette`: Color palette definition
- `FinancialThemeMode`: 'light' | 'dark'

## License

Apache-2.0 License - see LICENSE file for details. NOTICE holds the MIT license of the upstream project this code derives from.
