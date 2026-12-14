# Legends

Every chart names what it draws. The price chart lists its overlays, and each oscillator pane names its indicator. A multi-line pane, such as MACD, can also name each of its lines.

## Overlay legend

<ClientOnly>
  <StockIndicatorChart indicator="ema" :with="['bb', 'supertrend']" id="legend-overlays" />
</ClientOnly>

Each overlay gets one entry, in the order it was added. Where the entries fit over the top-left of the plot without covering a candle or line, they stack there in each series' color. Otherwise they move into a block above the plot, each with a swatch in the series' color, wrapping onto more rows as needed. Narrow the window to watch the layout change. Charts 600 px wide or narrower always use the block.

The overlay legend has no setting. It is on for every overlay chart.

## Series legend

<ClientOnly>
  <StockIndicatorChart indicator="macd" id="legend-series" />
</ClientOnly>

With `showSeriesLegend` on, a multi-line oscillator pane follows its indicator label with a swatch and name for each line, wrapping onto more rows on a narrow pane. With it off, the pane shows the indicator label alone. A single-line pane, such as RSI, shows the indicator label either way.

## Source code

::: code-group

```vue [Vue / VitePress]
<ClientOnly>
  <StockIndicatorChart indicator="ema" :with="['bb', 'supertrend']" />
  <StockIndicatorChart indicator="macd" />
</ClientOnly>
```

```typescript [Theme setup]
setupIndyChartsForVue(app, {
  api: { baseUrl: "https://api.example.com" },
  defaults: {
    showSeriesLegend: true // default: false
  },
  indicators: {
    ema: { uiid: "EMA", title: "EMA(20)", params: { lookbackPeriods: 20 } },
    bb: {
      uiid: "BB",
      title: "Bollinger Bands(20,2)",
      params: { lookbackPeriods: 20, standardDeviations: 2 }
    },
    supertrend: {
      uiid: "SUPERTREND",
      title: "SuperTrend(10,3)",
      params: { lookbackPeriods: 10, multiplier: 3 }
    },
    macd: {
      uiid: "MACD",
      title: "MACD(12,26,9)",
      params: { fastPeriods: 12, slowPeriods: 26, signalPeriods: 9 }
    }
  }
});
```

```typescript [Plain TypeScript]
import { ChartManager } from "@facioquo/indy-charts";

export const manager = new ChartManager({
  settings: {
    isDarkTheme: false,
    showTooltips: true,
    showSeriesLegend: true // default: false
  }
});
```

:::

## Key points

1. **Overlay entries stay off the data**: they sit over the plot only where they cover nothing, and otherwise take a block above it.
2. **Series names are opt-in**: set `showSeriesLegend` to name each line of a multi-line pane.
3. **One setting for every chart**: `showSeriesLegend` is a chart setting, and in the Vue adapter a site-wide default.

## Next steps

- See every option and its default in [chart options](/reference/chart-options)
- Compose overlays and oscillators in [oscillator chart](/examples/indicators)
