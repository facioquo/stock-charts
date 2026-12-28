# @facioquo/indy-charts

Framework-agnostic financial charting library for [Chart.js](https://chartjs.org). Renders candlestick + volume price charts, oscillator subcharts, and a wide range of technical indicators against a REST API or your own static data.

## Features

- **Price + volume overlay** — candlestick and volume on a single canvas
- **Oscillator subcharts** — RSI, MACD, Stochastic, etc., standalone or paired with the price chart
- **Technical indicators** — SMA, EMA, RSI, MACD, Bollinger Bands, and more (computed server-side via the stock-charts REST API; this library renders the results)
- **Bring-your-own data** — feed `OverlayChart` a `Bar[]` directly with no API
- **Light + dark themes** — built-in palettes plus per-instance and site-wide background overrides
- **Vue 3 adapter** — optional `<StockIndicatorChart>` component for Vue / VitePress sites
- **Strict TypeScript** — ES2022 target, full type definitions, no `any` in the public surface

## Installation

```bash
npm install @facioquo/indy-charts chart.js chartjs-plugin-annotation
```

Add `vue` only if you intend to use the Vue adapter (`@facioquo/indy-charts/vue`) — most non-Vue consumers do not need it.

## Quick start

The simplest path is `OverlayChart` rendering a candlestick chart against the REST API:

```typescript
import { createApiClient, OverlayChart, setupIndyCharts } from "@facioquo/indy-charts";

setupIndyCharts();

const client = createApiClient({ baseUrl: "https://api.example.com" });
const quotes = await client.getQuotes();

const canvas = document.getElementById("main-chart");
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error("Chart canvas not found");
}

const chart = new OverlayChart(canvas, {
  isDarkTheme: false,
  showTooltips: true,
  showRightAxisLabels: true // Optional: set to false to hide right-axis tick labels
});
chart.render(quotes.slice(-250));

// In your component's unmount / cleanup hook:
chart.destroy(); // NOT chart.chart?.destroy() — see "Teardown contract" below
```

### Teardown contract

`OverlayChart`, `OscillatorChart`, and `ChartManager` all expose a `destroy()`
method that releases the wrapper's cached state (legend selections, threshold
datasets, full quote/dataset history on `ChartManager`) **and** tears down
the underlying Chart.js instance. Always call the wrapper's `destroy()` —
never reach into `chart.chart?.destroy()`, which only tears down Chart.js
and leaks the wrapper's cached state.

### Chart settings

All chart classes accept a `ChartSettings` object:

- **`isDarkTheme`**: applies dark or light color palette
- **`showTooltips`**: enables/disables hover tooltips
- **`showRightAxisLabels`** (optional, defaults to `true`): controls right-axis tick labels. Set to `false` for cleaner standalone charts. Gridlines remain visible regardless.
- **`showSeriesLegend`** (optional, defaults to `false`): names each line of a multi-line oscillator pane, such as ADX or MACD, in its legend with a swatch in the line's color
- **`background`** (optional): overrides annotation and axis-label backdrop color

For indicators, the responsive viewport, and oscillator subcharts, use `ChartManager`:

```typescript
import {
  ChartManager,
  createApiClient,
  createDefaultSelection,
  loadStaticIndicatorData,
  setupIndyCharts
} from "@facioquo/indy-charts";

setupIndyCharts();

const api = createApiClient({ baseUrl: "https://api.example.com" });
const [quotes, listings] = await Promise.all([api.getQuotes(), api.getListings()]);

const priceCanvas = document.getElementById("price-chart");
if (!(priceCanvas instanceof HTMLCanvasElement)) {
  throw new Error("Price chart canvas not found");
}

const manager = new ChartManager({
  settings: {
    isDarkTheme: false,
    showTooltips: true,
    showRightAxisLabels: true // Optional: set to false to hide right-axis tick labels
  }
});
manager.initializeOverlay(priceCanvas, quotes, 250);

// Overlay indicator (EMA) renders on the price canvas.
const ema = listings.find(l => l.uiid === "EMA");
if (!ema) throw new Error("EMA listing not found");
const emaSel = createDefaultSelection(ema, { lookbackPeriods: 20 });
manager.processSelectionData(
  emaSel,
  ema,
  loadStaticIndicatorData(await api.getSelectionData(emaSel, ema))
);
manager.displaySelection(emaSel, ema);

// Oscillator indicator (RSI) renders in its own canvas.
const rsi = listings.find(l => l.uiid === "RSI");
if (!rsi) throw new Error("RSI listing not found");
const rsiSel = createDefaultSelection(rsi, { lookbackPeriods: 14 });
manager.processSelectionData(
  rsiSel,
  rsi,
  loadStaticIndicatorData(await api.getSelectionData(rsiSel, rsi))
);
manager.displaySelection(rsiSel, rsi);

const rsiCanvas = document.getElementById("rsi-chart");
if (!(rsiCanvas instanceof HTMLCanvasElement)) {
  throw new Error("RSI chart canvas not found");
}
manager.createOscillator(rsiCanvas, rsiSel, rsi);
```

## Usage with Vue 3 / VitePress

Register the optional Vue adapter once in your app entry point (e.g. `.vitepress/theme/index.ts` for VitePress, or `main.ts` for plain Vue):

```typescript
import { setupIndyChartsForVue } from "@facioquo/indy-charts/vue";

export default {
  enhanceApp({ app }) {
    setupIndyChartsForVue(app, {
      api: { baseUrl: "https://api.example.com" },
      defaults: { barCount: 250, quoteCount: 250, showTooltips: false },
      indicators: {
        ema: { uiid: "EMA", title: "EMA(20)", params: { lookbackPeriods: 20 } },
        rsi: { uiid: "RSI", params: { lookbackPeriods: 14 }, results: ["rsi"] }
      }
    });
  }
};
```

Use the global component from Markdown / templates. Each instance is self-contained — `:with-overlay="true"` tells **a single oscillator instance** to also render its own price/volume chart above the oscillator panel; it does **not** pair the component with the adjacent `ema` instance.

```vue
<!-- An overlay indicator (EMA) on the price chart. -->
<ClientOnly>
  <StockIndicatorChart indicator="ema" />
</ClientOnly>

<!-- A standalone oscillator (RSI), no price chart. -->
<ClientOnly>
  <StockIndicatorChart indicator="rsi" />
</ClientOnly>

<!-- One instance: price chart + RSI panel stacked together. -->
<ClientOnly>
  <StockIndicatorChart indicator="rsi" :with-overlay="true" />
</ClientOnly>
```

## Public exports

| Export | Purpose |
| --- | --- |
| `setupIndyCharts()` | Register Chart.js controllers + financial chart types (call once at startup) |
| `ChartManager` | Lifecycle orchestrator for overlay + oscillator charts and viewport changes |
| `OverlayChart`, `OscillatorChart` | Lower-level chart classes if you don't need `ChartManager` |
| `createApiClient(config)` | Typed `fetch` client for `GET /quotes`, `GET /indicators`, indicator data; quote and listing responses are shared per URL across clients |
| `clearApiClientCache()` | Drop those shared responses so the next call refetches |
| `loadStaticQuotes`, `loadStaticIndicatorData` | Accept bring-your-own `Bar[]` / `IndicatorDataRow[]` (timestamps as string or Date) |
| `createDefaultSelection`, `applySelectionTokens`, `calculateOptimalBars` | Selection / viewport helpers |
| `getThemeColors`, `baseOverlayConfig`, `baseOscillatorConfig` | Theme + config building blocks |
| `setupIndyChartsForVue` (`/vue` subpath) | Vue 3 adapter that registers `<StockIndicatorChart>` globally |

Full TypeScript definitions ship with the package — no `@types/` install required.

## Serving your own data

The API is optional — `loadStaticQuotes` and `loadStaticIndicatorData` accept your own `Bar[]` and `IndicatorDataRow[]` with no HTTP involved. Point `createApiClient({ baseUrl })` at a server instead and it expects a specific interface, described in **`backing-api.yml`**, which ships in this package:

```bash
# from a consuming project
npx @redocly/cli build-docs node_modules/@facioquo/indy-charts/dist/backing-api.yml
```

`dist/llms.txt` covers the same ground for coding agents, alongside the charting API.

Three required operations and one optional, and the catalog drives the rest:

| Operation | Returns | Called by |
| --- | --- | --- |
| `GET /quotes` | `Bar[]` — OHLCV, oldest first | `getQuotes()` |
| `GET /indicators` | `IndicatorListing[]` — what exists, how to call and draw it | `getListings()` |
| `GET /{indicatorPath}` | `IndicatorDataRow[]` — one row per bar | `getSelectionData()` |
| `GET /indicators/batch` (optional) | One result per selection | `getSelectionsData()` |

There is no fixed list of indicator routes: each catalog entry carries the `endpoint` to call and the `parameters` it accepts, so adding an indicator is a catalog change rather than an interface change. `endpoint` is resolved with `new URL(endpoint, baseUrl)`, so it may be absolute (as the reference server emits) or relative to your `baseUrl`. Return 503 for anything a retry could resolve, and 429 to ask for a slower one — the client retries both with back-off and falls back to its last good response. Every other 4xx is final.

## License

Apache-2.0. The full license text is shipped in the `LICENSE` file alongside this README. The `NOTICE` file holds the license text of the third-party code bundled in this package; include it when you redistribute the package or a site built with it.

## Related projects

- [facioquo/stock-charts](https://github.com/facioquo/stock-charts) — reference website and REST API that pair with this library
- [`@facioquo/chartjs-chart-financial`](https://github.com/facioquo/stock-charts/tree/main/libs/chartjs-financial) — Chart.js financial chart types (bundled inside this package; no separate install required)
- [FacioQuo.Stock.Indicators](https://www.nuget.org/packages/FacioQuo.Stock.Indicators) — .NET indicator computation library that powers the REST API
