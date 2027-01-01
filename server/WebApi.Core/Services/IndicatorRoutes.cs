namespace WebApi.Services;

/// <summary>
/// Every indicator the API serves, keyed by route. A lambda's parameter names and types are the
/// route's query parameters. One that takes <c>market</c> is compared with the benchmark symbol.
/// </summary>
internal static class IndicatorRoutes
{
    /// <summary>The most recent bars every response carries.</summary>
    internal const int LimitLast = 120;

    internal static readonly Dictionary<string, IndicatorRoute> All = new Dictionary<string, Delegate>(StringComparer.Ordinal) {
        ["ADL"] = static (IReadOnlyList<Bar> quotes)
            => quotes.ToAdl(),
        ["ADX"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToAdx(lookbackPeriods),
        ["ALLIGATOR"] = static (IReadOnlyList<Bar> quotes, int jawPeriods, int jawOffset, int teethPeriods, int teethOffset, int lipsPeriods, int lipsOffset)
            => quotes.ToAlligator(jawPeriods, jawOffset, teethPeriods, teethOffset, lipsPeriods, lipsOffset),
        ["ALMA"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double offset, double sigma)
            => quotes.ToAlma(lookbackPeriods, offset, sigma),
        ["AROON"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToAroon(lookbackPeriods),
        ["ATR"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToAtr(lookbackPeriods),
        ["ATR-STOP-CLOSE"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double multiplier)
            => quotes.ToAtrStop(lookbackPeriods, multiplier, EndType.Close),
        ["ATR-STOP-HL"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double multiplier)
            => quotes.ToAtrStop(lookbackPeriods, multiplier, EndType.HighLow),
        ["AWESOME"] = static (IReadOnlyList<Bar> quotes, int fastPeriods, int slowPeriods)
            => quotes.ToAwesome(fastPeriods, slowPeriods),
        ["BB"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double standardDeviations)
            => quotes.ToBollingerBands(lookbackPeriods, standardDeviations),
        ["BETA"] = static (IReadOnlyList<Bar> quotes, IReadOnlyList<Bar> market, int lookbackPeriods, BetaType type)
            => quotes.ToBeta(market, lookbackPeriods, type),
        ["BOP"] = static (IReadOnlyList<Bar> quotes, int smoothPeriods)
            => quotes.ToBop(smoothPeriods),
        ["CCI"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToCci(lookbackPeriods),
        ["CHAIKIN"] = static (IReadOnlyList<Bar> quotes, int fastPeriods, int slowPeriods)
            => quotes.ToChaikinOsc(fastPeriods, slowPeriods),
        ["CHEXIT-LONG"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double multiplier)
            => quotes.ToChandelier(lookbackPeriods, multiplier, Direction.Long),
        ["CHEXIT-SHORT"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double multiplier)
            => quotes.ToChandelier(lookbackPeriods, multiplier, Direction.Short),
        ["CHOP"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToChop(lookbackPeriods),
        ["CMF"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToCmf(lookbackPeriods),
        ["CMO"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToCmo(lookbackPeriods),
        ["CORRELATION"] = static (IReadOnlyList<Bar> quotes, IReadOnlyList<Bar> market, int lookbackPeriods)
            => quotes.ToCorrelation(market, lookbackPeriods),
        ["CRSI"] = static (IReadOnlyList<Bar> quotes, int rsiPeriods, int streakPeriods, int rankPeriods)
            => quotes.ToConnorsRsi(rsiPeriods, streakPeriods, rankPeriods),
        ["DEMA"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToDema(lookbackPeriods),
        ["DOJI"] = static (IReadOnlyList<Bar> quotes, double maxPriceChangePercent)
            => quotes.ToDoji(maxPriceChangePercent),
        ["DONCHIAN"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToDonchian(lookbackPeriods),
        ["DPO"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToDpo(lookbackPeriods),
        ["DYN"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToDynamic(lookbackPeriods),
        ["ELDER-RAY"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToElderRay(lookbackPeriods),
        ["EMA"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToEma(lookbackPeriods),
        ["EPMA"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToEpma(lookbackPeriods),
        ["FCB"] = static (IReadOnlyList<Bar> quotes, int windowSpan)
            => quotes.ToFcb(windowSpan),
        ["FISHER"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToFisherTransform(lookbackPeriods),
        ["FORCE"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToForceIndex(lookbackPeriods),
        ["FRACTAL"] = static (IReadOnlyList<Bar> quotes, int windowSpan)
            => quotes.ToFractal(windowSpan),
        ["GATOR"] = static (IReadOnlyList<Bar> quotes)
            => quotes.ToGator(),
        ["HEIKIN-ASHI"] = static (IReadOnlyList<Bar> quotes)
            => quotes.ToHeikinAshi(),
        ["HL2"] = static (IReadOnlyList<Bar> quotes)
            => quotes.Use(CandlePart.HL2),
        ["HLC3"] = static (IReadOnlyList<Bar> quotes)
            => quotes.Use(CandlePart.HLC3),
        ["HMA"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToHma(lookbackPeriods),
        ["HTL"] = static (IReadOnlyList<Bar> quotes)
            => quotes.ToHtTrendline(),
        ["HURST"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToHurst(lookbackPeriods),
        ["ICHIMOKU"] = static (IReadOnlyList<Bar> quotes, int tenkanPeriods, int kijunPeriods, int senkouBPeriods)
            => quotes.ToIchimoku(tenkanPeriods, kijunPeriods, senkouBPeriods),
        ["KAMA"] = static (IReadOnlyList<Bar> quotes, int erPeriods, int fastPeriods, int slowPeriods)
            => quotes.ToKama(erPeriods, fastPeriods, slowPeriods),
        ["KELTNER"] = static (IReadOnlyList<Bar> quotes, int emaPeriods, double multiplier, int atrPeriods)
            => quotes.ToList().ToKeltner(emaPeriods, multiplier, atrPeriods),
        ["KVO"] = static (IReadOnlyList<Bar> quotes, int fastPeriods, int slowPeriods, int signalPeriods)
            => quotes.ToKvo(fastPeriods, slowPeriods, signalPeriods),
        ["MA-ENV"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double percentOffset)
            => quotes.ToMaEnvelopes(lookbackPeriods, percentOffset),
        ["MACD"] = static (IReadOnlyList<Bar> quotes, int fastPeriods, int slowPeriods, int signalPeriods)
            => quotes.ToMacd(fastPeriods, slowPeriods, signalPeriods),
        ["MAMA"] = static (IReadOnlyList<Bar> quotes, double fastLimit, double slowLimit)
            => quotes.ToMama(fastLimit, slowLimit),
        ["MARUBOZU"] = static (IReadOnlyList<Bar> quotes, double minBodyPercent)
            => quotes.ToMarubozu(minBodyPercent),
        ["MFI"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToMfi(lookbackPeriods),
        ["OBV"] = static (IReadOnlyList<Bar> quotes)
            => quotes.ToObv(),
        ["OC2"] = static (IReadOnlyList<Bar> quotes)
            => quotes.Use(CandlePart.OC2),
        ["OHL3"] = static (IReadOnlyList<Bar> quotes)
            => quotes.Use(CandlePart.OHL3),
        ["OHLC4"] = static (IReadOnlyList<Bar> quotes)
            => quotes.Use(CandlePart.OHLC4),
        ["PIVOT-POINTS"] = static (IReadOnlyList<Bar> quotes)
            => quotes.ToPivotPoints(BarInterval.Month),
        ["PIVOTS"] = static (IReadOnlyList<Bar> quotes, int leftSpan, int rightSpan, int maxTrendPeriods)
            => quotes.ToPivots(leftSpan, rightSpan, maxTrendPeriods),
        ["PMO"] = static (IReadOnlyList<Bar> quotes, int timePeriods, int smoothPeriods, int signalPeriods)
            => quotes.ToPmo(timePeriods, smoothPeriods, signalPeriods),
        ["PRS"] = static (IReadOnlyList<Bar> quotes, IReadOnlyList<Bar> market, int lookbackPeriods)
            => quotes.ToPrs(market, lookbackPeriods),
        ["PSAR"] = static (IReadOnlyList<Bar> quotes, double accelerationStep, double maxAccelerationFactor)
            => quotes.ToParabolicSar(accelerationStep, maxAccelerationFactor),
        ["PVO"] = static (IReadOnlyList<Bar> quotes, int fastPeriods, int slowPeriods, int signalPeriods)
            => quotes.ToPvo(fastPeriods, slowPeriods, signalPeriods),
        ["ROC"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToRoc(lookbackPeriods),
        ["ROCWB"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, int emaPeriods, int stdDevPeriods)
            => quotes.ToRocWb(lookbackPeriods, emaPeriods, stdDevPeriods),
        ["ROLLING-PIVOTS"] = static (IReadOnlyList<Bar> quotes, int windowPeriods, int offsetPeriods)
            => quotes.ToRollingPivots(windowPeriods, offsetPeriods),
        ["RSI"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToRsi(lookbackPeriods),
        ["SLOPE"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToSlope(lookbackPeriods),
        ["SMA"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToSma(lookbackPeriods),
        // One endpoint backs the SMA-MAD / SMA-MSE / SMA-MAPE catalog entries. The
        // metrics carry incompatible units (dollars, dollars², fraction), so each
        // listing charts a single metric on its own pane instead of sharing a
        // y-axis. See #475.
        ["SMA-ANALYSIS"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToSmaAnalysis(lookbackPeriods),
        ["SMI"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, int firstSmoothPeriods, int secondSmoothPeriods, int signalPeriods)
            => quotes.ToSmi(lookbackPeriods, firstSmoothPeriods, secondSmoothPeriods, signalPeriods),
        ["SMMA"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToSmma(lookbackPeriods),
        ["STARC"] = static (IReadOnlyList<Bar> quotes, int smaPeriods, double multiplier, int atrPeriods)
            => quotes.ToStarcBands(smaPeriods, multiplier, atrPeriods),
        ["STC"] = static (IReadOnlyList<Bar> quotes, int cyclePeriods, int fastPeriods, int slowPeriods)
            => quotes.ToStc(cyclePeriods, fastPeriods, slowPeriods),
        ["STDEV"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToStdDev(lookbackPeriods),
        ["STDEV-CH"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double standardDeviations)
            => quotes.ToStdDevChannels(lookbackPeriods, standardDeviations),
        ["STO"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, int signalPeriods)
            => quotes.ToStoch(lookbackPeriods, signalPeriods),
        ["STORSI"] = static (IReadOnlyList<Bar> quotes, int rsiPeriods, int stochPeriods, int signalPeriods, int smoothPeriods)
            => quotes.ToStochRsi(rsiPeriods, stochPeriods, signalPeriods, smoothPeriods),
        ["SUPERTREND"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double multiplier)
            => quotes.ToSuperTrend(lookbackPeriods, multiplier),
        ["T3"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double volumeFactor)
            => quotes.ToT3(lookbackPeriods, volumeFactor),
        ["TEMA"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToTema(lookbackPeriods),
        ["TR"] = static (IReadOnlyList<Bar> quotes)
            => quotes.ToTr(),
        ["TRIX"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToTrix(lookbackPeriods),
        ["TSI"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, int smoothPeriods, int signalPeriods)
            => quotes.ToTsi(lookbackPeriods, smoothPeriods, signalPeriods),
        ["ULCER"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToUlcerIndex(lookbackPeriods),
        ["ULTIMATE"] = static (IReadOnlyList<Bar> quotes, int shortPeriods, int middlePeriods, int longPeriods)
            => quotes.ToUltimate(shortPeriods, middlePeriods, longPeriods),
        ["VOL-STOP"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods, double multiplier)
            => quotes.ToVolatilityStop(lookbackPeriods, multiplier),
        ["VORTEX"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToVortex(lookbackPeriods),
        // VWAP anchors to the first candle of the visible window — the same
        // limitLast slice every endpoint returns — so the line always begins at
        // the leftmost visible candle instead of accumulating from the dataset
        // origin (which detaches it from anything on screen). The empty-input
        // guard avoids calling First() on an empty slice.
        // The catalog labels it "VWAP (visible range)" for that reason. Future:
        // once intraday data is available, add a per-session variant (daily
        // reset) labeled "VWAP (session)".
        ["VWAP"] = static (IReadOnlyList<Bar> quotes)
            => quotes.Count == 0
                ? (IReadOnlyList<VwapResult>)[]
                : quotes.ToVwap(quotes.TakeLast(LimitLast).First().Timestamp),
        ["VWMA"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToVwma(lookbackPeriods),
        ["WILLIAMSR"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToWilliamsR(lookbackPeriods),
        ["WMA"] = static (IReadOnlyList<Bar> quotes, int lookbackPeriods)
            => quotes.ToWma(lookbackPeriods),
        ["ZIGZAG-CLOSE"] = static (IReadOnlyList<Bar> quotes, decimal percentChange)
            => quotes.ToZigZag(EndType.Close, percentChange),
        ["ZIGZAG-HIGHLOW"] = static (IReadOnlyList<Bar> quotes, decimal percentChange)
            => quotes.ToZigZag(EndType.HighLow, percentChange)
    }.ToDictionary(static entry => entry.Key, static entry => new IndicatorRoute(entry.Value), StringComparer.OrdinalIgnoreCase);
}
