---
"@facioquo/indy-charts": patch
---

Optional properties on `ChartSettings` (`showRightAxisLabels`, `showSeriesLegend`, `background`), `IndicatorResultConfig.fill`, `IndicatorParam.value`, and `StockIndicatorChartConfig.uiid` now accept an explicit `undefined`, so projects compiled with `exactOptionalPropertyTypes` can pass them through. The bundled financial element's `direction` is typed as possibly `undefined`, as it already was at runtime.
