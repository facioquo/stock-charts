# @facioquo/indy-charts

> Quick-reference idiomatic syntax for `@facioquo/indy-charts` — framework-agnostic
> financial charts on Chart.js, with an optional Vue 3 adapter and an optional
> backing HTTP API you can host yourself.
> Chart.js reference: <https://www.chartjs.org/docs/latest/>
> Backing API contract: `backing-api.yml`, shipped in this package.

Two things ship here: the charts, and the shape of the server they can read from. Use the first without the second unless you want indicators computed for you.

## The rule that governs everything below

**Data goes in through one of two doors, and mixing them is the mistake to avoid.**

Either you supply bars and indicator rows yourself (`loadStaticQuotes`, `loadStaticIndicatorData`), or you point the client at a server implementing `backing-api.yml` (`createApiClient`). Both produce the same `Bar[]` and `IndicatorDataRow[]`, and every chart class takes it from there.

Nothing in the rendering path knows which door the data came through. When a chart looks wrong, that is where to start: the data reached it, or it did not.

## Setup

Register the Chart.js controllers once, at application start, before constructing any chart.

```typescript
import { setupIndyCharts } from "@facioquo/indy-charts";

setupIndyCharts();
```

Calling it more than once is harmless. Never calling it produces a Chart.js "controller not registered" error at the first render, not at import.

Peer dependencies you install yourself:

```bash
npm install @facioquo/indy-charts chart.js chartjs-plugin-annotation
```

Add `vue` only for the Vue adapter.

## Charts

`ChartManager` is the default. It owns the overlay chart, any oscillator panes, the responsive viewport, and the teardown of all of them.

```typescript
import { ChartManager, createDefaultSelection, loadStaticIndicatorData } from "@facioquo/indy-charts";

const manager = new ChartManager({
  settings: { isDarkTheme: false, showTooltips: true }
});
manager.initializeOverlay(priceCanvas, quotes, 250);

const listing = listings.find(l => l.uiid === "EMA");
if (!listing) throw new Error("EMA listing not found");
const selection = createDefaultSelection(listing, { lookbackPeriods: 20 });
manager.processSelectionData(selection, listing, loadStaticIndicatorData(rows));
manager.displaySelection(selection, listing);
```

Reach for `OverlayChart` or `OscillatorChart` directly only when you want one canvas and no viewport management.

### Zooming and panning

Do not add a zoom plugin or rebuild datasets to show older bars. The manager's window drives every pane, so overlay and oscillators stay aligned and each y-axis rescales to the visible bars.

```typescript
manager.panBy(-30);          // 30 bars toward older history
manager.zoomBy(0.5, 0.5);    // half the bars, the centre bar stays put
manager.setWindow(120, 60);  // 60 bars starting at history index 120
export const offset = manager.windowOffset; // bars behind the newest bar; 0 when anchored
```

Counts clamp to `MIN_BARS` (20) up to the history length (the whole history when it is shorter than 20), and the window never leaves the history. `clampWindow(start, count, length)` returns the window a request will become, so a caller can show the bounds before applying them. `setBarCount` re-anchors to the newest bar and drops any pan, so to resize without losing a pan, keep the right edge fixed with `setWindow(manager.windowStart + manager.currentBarCount - count, count)`; `setBarCount` also accepts counts below 20, which the next `panBy` or `zoomBy` raises to 20. The window is not persisted: `initializeOverlay` resets it, so reapply it after you re-initialize.

### Teardown

Call the wrapper's `destroy()`, never `chart.chart?.destroy()`. The latter tears down Chart.js and leaves the wrapper holding legend selections, threshold datasets, and the full quote history.

```typescript
manager.destroy();
```

### Where a chart renders

`chartType` on the listing decides, and you do not override it: `overlay` draws on the price canvas, `oscillator` needs its own canvas via `manager.createOscillator(canvas, selection, listing)`.

## Vue and VitePress

Register once in the app entry, then use the component anywhere.

```typescript
import { setupIndyChartsForVue } from "@facioquo/indy-charts/vue";

export default {
  enhanceApp({ app }) {
    setupIndyChartsForVue(app, {
      api: { baseUrl: "https://api.example.com" },
      indicators: {
        rsi: { uiid: "RSI", params: { lookbackPeriods: 14 }, results: ["rsi"] }
      }
    });
  }
};
```

```vue
<ClientOnly>
  <StockIndicatorChart indicator="rsi" :with-overlay="true" />
</ClientOnly>
```

`<ClientOnly>` is required in VitePress: the charts need a canvas, and there is none during static rendering.

`:with-overlay` tells **that one instance** to render a price chart above its oscillator. It does not pair the component with a sibling instance.

The component renders its sized chart frames on mount, before any data arrives, and lays loading and error messages over them, so the page does not shift when the chart draws. Pane types come from the listings once `GET /indicators` has loaded. Before that, `:with-overlay` implies an oscillator and anything else is assumed to be an overlay. Add `chartType: "oscillator"` to a registry entry to make a first, uncached view exact. A registry `chartType` is a layout-only hint: the listing's `chartType` still decides how the chart is drawn.

## The backing API

Optional. Skip this whole section if you supply your own data.

`createApiClient({ baseUrl })` expects three operations, plus an optional fourth, specified in `backing-api.yml`:

| Operation | Returns | Client method |
| --- | --- | --- |
| `GET /quotes` | `Bar[]`, oldest first | `getQuotes()` |
| `GET /indicators` | `IndicatorListing[]` | `getListings()` |
| Each listing's `endpoint` | `IndicatorDataRow[]` | `getSelectionData()` |
| `GET /indicators/batch` (optional) | One result per selection | `getSelectionsData()` |

The batch lets a page load every chart's rows in one request. Without the route the client falls back to one request per indicator, so a server need not implement it. Callers restoring several indicators should call `getSelectionsData()` rather than `getSelectionData()` in a loop.

Mistakes the types do not show:

- `getSelectionsData()` returns an **array of promises**, one per request, not one promise. Use `await Promise.all(client.getSelectionsData(requests))`.
- One request is not always one network call: fewer than 2 selections are not batched, and more than 20 are sent as several batch requests. A server must accept at least 20 `s` values.
- Echo each `s` value as `selection` on its batch item. The client matches by it, so a cache or proxy that reorders repeated `s` values cannot misattribute rows; without it the client trusts request order.
- The batch gets a single attempt; a failed or unreadable batch falls back to one retrying request per selection.
- A `400`, `404`, `405`, `413` or `414` from the batch route stops the client asking for it again, so answer a selection you cannot run with its own `207` item rather than rejecting the request with a `400`. A `429` or `5xx` does not.
- Answer `200` only when every selection succeeded, and `207` otherwise: a `207` is never cached, and the client takes only its `200` items.

Preview the contract:

```bash
npx @redocly/cli build-docs node_modules/@facioquo/indy-charts/dist/backing-api.yml
```

### The catalog is the interface

There is no fixed list of indicator routes. `GET /indicators` returns entries that each carry the `endpoint` to call and the `parameters` it accepts, and the client builds every indicator request from that. Adding an indicator is a catalog change; the HTTP contract does not move.

Entries do not map one-to-one onto routes — several may share an endpoint and differ only in which `results` they chart.

### Resolving `endpoint`

The client computes `new URL(listing.endpoint, baseUrl)`. An absolute `endpoint` is fetched as given and ignores `baseUrl`; a relative one resolves against it. Both work.

Behind a proxy, emit your public origin. A server that echoes the address it saw the request arrive on sends the browser somewhere it cannot reach.

### Status codes the client acts on

Return **503** for anything a retry could fix, and **429** to ask for a slower one. The client retries both with exponential back-off, honours `Retry-After`, and falls back to its last good response. Every other 4xx is final and surfaces to the user.

That distinction is the one thing most worth getting right when implementing this interface: a source that is briefly unavailable and reports it as, say, a 404 turns a recoverable gap into a broken chart.

### Serving your own

Any server answering the three required operations works. A reference implementation of the .NET side lives in <https://github.com/facioquo/stock-charts>; `backing-api.yml` is what yours conforms to.

Responses are camelCase, timestamps ISO 8601. Each indicator row carries a `timestamp` plus one field per `dataName` the listing declares, `null` where the indicator has not warmed up.

## Resilience

The client retries and caches on its own once configured:

```typescript
createApiClient({
  baseUrl: "https://api.example.com",
  retry: { maxAttempts: 3, baseDelayMs: 200 },
  staleCache: true
});
```

`staleCache` keeps the last good response per URL in `sessionStorage` and serves it when a fetch fails. It is per-tab and empty for a first-time visitor, so it covers a blip rather than an origin that is gone.

Every client in the page shares quote and listing responses, keyed by URL. Several charts on one page make one `GET /quotes` and one `GET /indicators` between them, and later calls reuse the result. A failed request is not kept. Three consequences:

- A settled response is not refreshed until you call `clearApiClientCache()`. A refresh button, an interval, or a Node or SSR process that calls `createApiClient` directly keeps the first body, so clear the cache before refetching.
- The first caller's retry settings govern a request that later clients join. A client with `retry: false` or a different `maxAttempts` can get another client's policy.
- A call answered from a settled response never reaches the `staleCache` fallback. A fetch that goes out, such as the page's first after a reload, one after a failure, or one after `clearApiClientCache()`, still serves the stale copy when it fails.

For an origin that is gone, ship a snapshot with your site and point `offlineFallback: { baseUrl }` at it. Three things to know first:

- `onError` still fires when the snapshot serves the data. Do not wire it to an error banner over a chart that rendered; use `onOffline` to learn the snapshot answered.
- Each call waits out the live request's retries before the snapshot is read, and the snapshot is not remembered. For a dead origin, set `retry: false` or a low `maxAttempts` next to `offlineFallback`.
- Snapshot files match the package version that wrote them. Regenerate them when upgrading.

Build the files with `createOfflineSnapshot(config)` at build time against the live API. It returns `{ path, data }` files; write each `data` as JSON to `path` under a folder you serve. The client falls back to the snapshot after the live request and `staleCache`. The snapshot holds every catalog indicator at its default parameters, so a request with other parameters has no file; pass `selections` to capture those. A missing file is ignored, which keeps server-side rendering safe. Never hand-write the paths.

## What this package exports

| Export | Purpose |
| --- | --- |
| `setupIndyCharts()` | Register Chart.js controllers and financial chart types |
| `setupIndyChartsForVue(app, config)` | Vue adapter (`/vue` subpath), registers `<StockIndicatorChart>` |
| `ChartManager` | Overlay + oscillators + viewport, with teardown |
| `OverlayChart`, `OscillatorChart` | Single-canvas classes |
| `createApiClient(config)` | Client for the backing-API operations |
| `clearApiClientCache()` | Drop the quote and listing responses shared across clients |
| `createOfflineSnapshot(config, options)` | Build the snapshot files `offlineFallback` reads |
| `fetchOfflineSnapshot({ snapshotBaseUrl, apiBaseUrl, requestUrl })` | Read one snapshot file without a live request. `requestUrl` is the absolute URL the live client would request, under `apiBaseUrl`. Resolves to the parsed JSON, typed `unknown` (validate it), or `undefined` when the file is missing or unreadable |
| `loadStaticQuotes`, `loadStaticIndicatorData` | Bring-your-own `Bar[]` / `IndicatorDataRow[]` |
| `createDefaultSelection`, `applySelectionTokens`, `calculateOptimalBars` | Selection and viewport helpers |
| `getThemeColors`, `baseOverlayConfig`, `baseOscillatorConfig` | Theme and config building blocks |

Types ship with the package. `Bar` is the quote type — `timestamp`, `open`, `high`, `low`, `close`, `volume` — and is what `getQuotes()` returns and `loadStaticQuotes()` accepts.
