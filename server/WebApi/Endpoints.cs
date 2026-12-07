using System.Globalization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.Extensions.Options;
using WebApi.Services;

namespace WebApi.Controllers;

[ApiController]
[Route("")]
[OutputCache(PolicyName = OutputCachePolicies.IndicatorData)]
public partial class Main(
    IQuoteService quoteService,
    IOptions<CacheSettings> cacheSettings,
    IOptions<ApiSettings> apiSettings,
    IHostEnvironment environment,
    ILogger<Main> logger) : ControllerBase
{
    private readonly IQuoteService quoteFeed = quoteService;
    private readonly TimeSpan cacheDuration = cacheSettings.Value.Duration;
    private readonly string? publicBaseUrl = apiSettings.Value.PublicBaseUrl;

    // Set once any quotes behind this response came from the failover dataset.
    // It stays set for the rest of the request, so one batch selection served
    // from failover keeps the whole batch out of shared caches.
    private bool servedFailover;

    // GLOBALS
    private const int limitLast = 120;

    // Benchmark for BETA, CORRELATION, and PRS. The demo evaluates QQQ against
    // SPY; both are symbols the scheduled quote refresh maintains.
    private const string benchmarkSymbol = "SPY";

    [HttpGet]
    public string Get()
        => "API is functioning nominally.";

    /// <summary>
    /// Timestamp of the newest bar a <c>/quotes</c> response carries, so a
    /// client or operator can tell a stalled dataset from a current one
    /// without parsing the body.
    /// </summary>
    internal const string QuotesAsOfHeader = "X-Quotes-As-Of";

    [HttpGet("quotes")]
    public async Task<IActionResult> GetQuotes()
    {
        IEnumerable<Bar> quotes = Track(await quoteFeed.GetQuotes(HttpContext.RequestAborted));
        List<Bar> served = [.. quotes.TakeLast(limitLast)];
        SetClientCache();

        if (served.Count > 0)
        {
            Response.Headers[QuotesAsOfHeader] = FormatUtc(served.Max(static q => q.Timestamp));
        }

        return Ok(served);
    }

    // Bars parsed from the stored dataset carry a `Z` and arrive as UTC; the
    // bundled backup's are unspecified and are UTC by convention.
    private static string FormatUtc(DateTime timestamp)
    {
        DateTime utc = timestamp.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(timestamp, DateTimeKind.Utc)
            : timestamp.ToUniversalTime();

        return utc.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture);
    }

    [HttpGet("indicators")]
    public IActionResult GetIndicatorCatalog()
    {
        SetClientCache();
        Response.Headers.ETag = "YYYY.MM.DD"; // replaced in build deployment
        Response.Headers.LastModified = DateTime.UtcNow.ToString("R");

        // Behind the edge Worker this container only sees its own internal
        // address, so the public origin comes from configuration when set.
        string baseUrl;

        if (string.IsNullOrWhiteSpace(publicBaseUrl))
        {
            if (!environment.IsDevelopment())
            {
                LogPublicBaseUrlMissing(Request.Scheme, Request.Host.ToString());
            }

            baseUrl = $"{Request.Scheme}://{Request.Host}";
        }
        else
        {
            baseUrl = publicBaseUrl.TrimEnd('/');
        }

        return Ok(Metadata.IndicatorListing(baseUrl));
    }

    private async Task<IActionResult> Get<T>(Func<IReadOnlyList<Bar>, IEnumerable<T>> indicatorFunc)
    {
        try
        {
            IReadOnlyList<Bar> quotes = Track(await quoteFeed.GetQuotes(HttpContext.RequestAborted)).ToList();
            IEnumerable<T> results = indicatorFunc(quotes).TakeLast(limitLast);
            SetClientCache();
            return Ok(results);
        }
        catch (ArgumentOutOfRangeException rex)
        {
            return BadRequest(rex.Message);
        }
    }

    // Fixed benchmark rather than a request parameter: QuoteService serves only
    // the symbols the scheduled refresh maintains, so a caller-supplied symbol
    // would have no data behind it.
    private async Task<IActionResult> GetVsBenchmark<T>(
        Func<IReadOnlyList<Bar>, IReadOnlyList<Bar>, IEnumerable<T>> indicatorFunc)
    {
        try
        {
            // Sequential, not parallel: both reads normally hit the in-memory
            // quote cache, so concurrency would buy nothing.
            List<Bar> quotes = Track(await quoteFeed.GetQuotes(HttpContext.RequestAborted)).ToList();
            List<Bar> benchmark
                = (await quoteFeed.GetQuotes(benchmarkSymbol, HttpContext.RequestAborted)).ToList();

            // Without the benchmark there is no comparison to make. 503 rather
            // than 400 because the data is missing, not the request malformed —
            // and because both chart clients already treat 5xx as transient and
            // degrade to their stale cache, where a 400 surfaces as an error.
            if (benchmark.Count == 0)
            {
                return StatusCode(
                    StatusCodes.Status503ServiceUnavailable,
                    $"Quotes for the {benchmarkSymbol} benchmark are unavailable.");
            }

            IEnumerable<T> results = indicatorFunc(quotes, benchmark).TakeLast(limitLast);
            SetClientCache();
            return Ok(results);
        }
        catch (ArgumentOutOfRangeException rex)
        {
            return BadRequest(rex.Message);
        }
    }

    // Emit a shared-cache directive so browsers and CDN/edge caches (e.g.
    // Cloudflare in front of the doc site) can serve repeat requests without
    // reaching the origin. Mirrors the server-side output-cache lifetime.
    //
    // Vary: Origin is REQUIRED here. These responses carry a per-origin
    // Access-Control-Allow-Origin (CORS). Without advertising the Origin vary, a
    // shared HTTP cache keyed only by URL serves one origin's cached copy — ACAO
    // included — to another origin, which then fails the browser CORS check. The
    // doc site (dotnet.stockindicators.dev) and demo site
    // (charts.stockindicators.dev) are sibling subdomains that share a browser
    // cache partition, so a cross-site refresh would otherwise poison each
    // other's cached quotes/indicators for the whole max-age window. The
    // server-side OutputCache already varies by Origin; this mirrors that to the
    // client. See facioquo/stock-charts#517.
    //
    // A response computed from the failover dataset is marked `no-store`
    // instead: it stands in for data the API could not read, and the edge
    // Worker's shared tier would otherwise keep serving it for as long as the
    // stored quotes stay unchanged.
    private void SetClientCache()
    {
        if (servedFailover)
        {
            Response.Headers.CacheControl = "no-store";
            return;
        }

        Response.Headers.CacheControl = $"public, max-age={(int)cacheDuration.TotalSeconds}";
        if (!Response.Headers.Vary.Contains("Origin"))
        {
            Response.Headers.Append("Vary", "Origin");
        }
    }

    private IEnumerable<Bar> Track(IEnumerable<Bar> quotes)
    {
        servedFailover |= QuoteBackup.IsBackup(quotes);
        return quotes;
    }

    //////////////////////////////////////////
    // INDICATORS (sorted alphabetically)

    [HttpGet("ADL")]
    public Task<IActionResult> GetAdl()
        => Get(static quotes => quotes.ToAdl());

    [HttpGet("ADX")]
    public Task<IActionResult> GetAdx(int lookbackPeriods)
        => Get(quotes => quotes.ToAdx(lookbackPeriods));

    [HttpGet("ALLIGATOR")]
    public Task<IActionResult> GetAlligator(int jawPeriods, int jawOffset, int teethPeriods, int teethOffset, int lipsPeriods, int lipsOffset)
        => Get(quotes => quotes.ToAlligator(jawPeriods, jawOffset, teethPeriods, teethOffset, lipsPeriods, lipsOffset));

    [HttpGet("ALMA")]
    public Task<IActionResult> GetAlma(int lookbackPeriods, double offset, double sigma)
        => Get(quotes => quotes.ToAlma(lookbackPeriods, offset, sigma));

    [HttpGet("AROON")]
    public Task<IActionResult> GetAroon(int lookbackPeriods)
        => Get(quotes => quotes.ToAroon(lookbackPeriods));

    [HttpGet("ATR")]
    public Task<IActionResult> GetAtr(int lookbackPeriods)
        => Get(quotes => quotes.ToAtr(lookbackPeriods));

    [HttpGet("ATR-STOP-CLOSE")]
    public Task<IActionResult> GetAtrStopClose(int lookbackPeriods, double multiplier)
        => Get(quotes => quotes.ToAtrStop(lookbackPeriods, multiplier, EndType.Close));

    [HttpGet("ATR-STOP-HL")]
    public Task<IActionResult> GetAtrStopHL(int lookbackPeriods, double multiplier)
        => Get(quotes => quotes.ToAtrStop(lookbackPeriods, multiplier, EndType.HighLow));

    [HttpGet("AWESOME")]
    public Task<IActionResult> GetAwesome(int fastPeriods, int slowPeriods)
        => Get(quotes => quotes.ToAwesome(fastPeriods, slowPeriods));

    [HttpGet("BB")]
    public Task<IActionResult> GetBollingerBands(int lookbackPeriods, double standardDeviations)
        => Get(quotes => quotes.ToBollingerBands(lookbackPeriods, standardDeviations));

    [HttpGet("BETA")]
    public Task<IActionResult> GetBeta(int lookbackPeriods, BetaType type)
        => GetVsBenchmark((quotes, market) => quotes.ToBeta(market, lookbackPeriods, type));

    [HttpGet("BOP")]
    public Task<IActionResult> GetBop(int smoothPeriods)
        => Get(quotes => quotes.ToBop(smoothPeriods));

    [HttpGet("CCI")]
    public Task<IActionResult> GetCci(int lookbackPeriods)
        => Get(quotes => quotes.ToCci(lookbackPeriods));

    [HttpGet("CHAIKIN")]
    public Task<IActionResult> GetChaikinOsc(int fastPeriods, int slowPeriods)
        => Get(quotes => quotes.ToChaikinOsc(fastPeriods, slowPeriods));

    [HttpGet("CHEXIT-LONG")]
    public Task<IActionResult> GetChandelierLong(int lookbackPeriods, double multiplier)
        => Get(quotes => quotes.ToChandelier(lookbackPeriods, multiplier, Direction.Long));

    [HttpGet("CHEXIT-SHORT")]
    public Task<IActionResult> GetChandelierShort(int lookbackPeriods, double multiplier)
        => Get(quotes => quotes.ToChandelier(lookbackPeriods, multiplier, Direction.Short));

    [HttpGet("CHOP")]
    public Task<IActionResult> GetChop(int lookbackPeriods)
        => Get(quotes => quotes.ToChop(lookbackPeriods));

    [HttpGet("CMF")]
    public Task<IActionResult> GetCmf(int lookbackPeriods)
        => Get(quotes => quotes.ToCmf(lookbackPeriods));

    [HttpGet("CMO")]
    public Task<IActionResult> GetCmo(int lookbackPeriods)
        => Get(quotes => quotes.ToCmo(lookbackPeriods));

    [HttpGet("CORRELATION")]
    public Task<IActionResult> GetCorrelation(int lookbackPeriods)
        => GetVsBenchmark((quotes, market) => quotes.ToCorrelation(market, lookbackPeriods));

    [HttpGet("CRSI")]
    public Task<IActionResult> GetConnorsRsi(int rsiPeriods, int streakPeriods, int rankPeriods)
        => Get(quotes => quotes.ToConnorsRsi(rsiPeriods, streakPeriods, rankPeriods));

    [HttpGet("DEMA")]
    public Task<IActionResult> GetDema(int lookbackPeriods)
        => Get(quotes => quotes.ToDema(lookbackPeriods));

    [HttpGet("DOJI")]
    public Task<IActionResult> GetDoji(double maxPriceChangePercent)
        => Get(quotes => quotes.ToDoji(maxPriceChangePercent));

    [HttpGet("DONCHIAN")]
    public Task<IActionResult> GetDonchian(int lookbackPeriods)
        => Get(quotes => quotes.ToDonchian(lookbackPeriods));

    [HttpGet("DPO")]
    public Task<IActionResult> GetDpo(int lookbackPeriods)
        => Get(quotes => quotes.ToDpo(lookbackPeriods));

    [HttpGet("DYN")]
    public Task<IActionResult> GetDynamic(int lookbackPeriods)
        => Get(quotes => quotes.ToDynamic(lookbackPeriods));

    [HttpGet("ELDER-RAY")]
    public Task<IActionResult> GetElderRay(int lookbackPeriods)
        => Get(quotes => quotes.ToElderRay(lookbackPeriods));

    [HttpGet("EMA")]
    public Task<IActionResult> GetEma(int lookbackPeriods)
        => Get(quotes => quotes.ToEma(lookbackPeriods));

    [HttpGet("EPMA")]
    public Task<IActionResult> GetEpma(int lookbackPeriods)
        => Get(quotes => quotes.ToEpma(lookbackPeriods));

    [HttpGet("FCB")]
    public Task<IActionResult> GetFcb(int windowSpan)
        => Get(quotes => quotes.ToFcb(windowSpan));

    [HttpGet("FISHER")]
    public Task<IActionResult> GetFisher(int lookbackPeriods)
        => Get(quotes => quotes.ToFisherTransform(lookbackPeriods));

    [HttpGet("FORCE")]
    public Task<IActionResult> GetForceIndex(int lookbackPeriods)
        => Get(quotes => quotes.ToForceIndex(lookbackPeriods));

    [HttpGet("FRACTAL")]
    public Task<IActionResult> GetFractal(int windowSpan)
        => Get(quotes => quotes.ToFractal(windowSpan));

    [HttpGet("GATOR")]
    public Task<IActionResult> GetGator()
        => Get(static quotes => quotes.ToGator());

    [HttpGet("HEIKIN-ASHI")]
    public Task<IActionResult> GetHeikinAshi()
        => Get(static quotes => quotes.ToHeikinAshi());

    [HttpGet("HL2")]
    public Task<IActionResult> GetHl2()
        => Get(static quotes => quotes.Use(CandlePart.HL2));

    [HttpGet("HLC3")]
    public Task<IActionResult> GetHlc3()
        => Get(static quotes => quotes.Use(CandlePart.HLC3));

    [HttpGet("HMA")]
    public Task<IActionResult> GetHma(int lookbackPeriods)
        => Get(quotes => quotes.ToHma(lookbackPeriods));

    [HttpGet("HTL")]
    public Task<IActionResult> GetHTL()
        => Get(static quotes => quotes.ToHtTrendline());

    [HttpGet("HURST")]
    public Task<IActionResult> GetHurst(int lookbackPeriods)
        => Get(quotes => quotes.ToHurst(lookbackPeriods));

    [HttpGet("ICHIMOKU")]
    public Task<IActionResult> GetIchimoku(int tenkanPeriods, int kijunPeriods, int senkouBPeriods)
        => Get(quotes => quotes.ToIchimoku(tenkanPeriods, kijunPeriods, senkouBPeriods));

    [HttpGet("KAMA")]
    public Task<IActionResult> GetKama(int erPeriods, int fastPeriods, int slowPeriods)
        => Get(quotes => quotes.ToKama(erPeriods, fastPeriods, slowPeriods));

    [HttpGet("KELTNER")]
    public Task<IActionResult> GetKeltner(int emaPeriods, double multiplier, int atrPeriods)
        => Get(quotes => quotes.ToList().ToKeltner(emaPeriods, multiplier, atrPeriods));

    [HttpGet("KVO")]
    public Task<IActionResult> GetKvo(int fastPeriods, int slowPeriods, int signalPeriods)
        => Get(quotes => quotes.ToKvo(fastPeriods, slowPeriods, signalPeriods));

    [HttpGet("MA-ENV")]
    public Task<IActionResult> GetMaEnvelopes(int lookbackPeriods, double percentOffset)
        => Get(quotes => quotes.ToMaEnvelopes(lookbackPeriods, percentOffset));

    [HttpGet("MACD")]
    public Task<IActionResult> GetMacd(int fastPeriods, int slowPeriods, int signalPeriods)
        => Get(quotes => quotes.ToMacd(fastPeriods, slowPeriods, signalPeriods));

    [HttpGet("MAMA")]
    public Task<IActionResult> GetMama(double fastLimit, double slowLimit)
        => Get(quotes => quotes.ToMama(fastLimit, slowLimit));

    [HttpGet("MARUBOZU")]
    public Task<IActionResult> GetMarubozu(double minBodyPercent)
        => Get(quotes => quotes.ToMarubozu(minBodyPercent));

    [HttpGet("MFI")]
    public Task<IActionResult> GetMfi(int lookbackPeriods)
        => Get(quotes => quotes.ToMfi(lookbackPeriods));

    [HttpGet("OBV")]
    public Task<IActionResult> GetObv()
        => Get(static quotes => quotes.ToObv());

    [HttpGet("OC2")]
    public Task<IActionResult> GetOc2()
        => Get(static quotes => quotes.Use(CandlePart.OC2));

    [HttpGet("OHL3")]
    public Task<IActionResult> GetOhl3()
        => Get(static quotes => quotes.Use(CandlePart.OHL3));

    [HttpGet("OHLC4")]
    public Task<IActionResult> GetOhlc4()
        => Get(static quotes => quotes.Use(CandlePart.OHLC4));

    [HttpGet("PIVOT-POINTS")]
    public Task<IActionResult> GetPivotPoints()
        => Get(static quotes => quotes.ToPivotPoints(BarInterval.Month));

    [HttpGet("PIVOTS")]
    public Task<IActionResult> GetPivots(int leftSpan, int rightSpan, int maxTrendPeriods)
        => Get(quotes => quotes.ToPivots(leftSpan, rightSpan, maxTrendPeriods));

    [HttpGet("PMO")]
    public Task<IActionResult> GetPmo(int timePeriods, int smoothPeriods, int signalPeriods)
        => Get(quotes => quotes.ToPmo(timePeriods, smoothPeriods, signalPeriods));

    [HttpGet("PRS")]
    public Task<IActionResult> GetPrs(int lookbackPeriods)
        => GetVsBenchmark((quotes, market) => quotes.ToPrs(market, lookbackPeriods));

    [HttpGet("PSAR")]
    public Task<IActionResult> GetParabolicSar(double accelerationStep, double maxAccelerationFactor)
        => Get(quotes => quotes.ToParabolicSar(accelerationStep, maxAccelerationFactor));

    [HttpGet("PVO")]
    public Task<IActionResult> GetPvo(int fastPeriods, int slowPeriods, int signalPeriods)
        => Get(quotes => quotes.ToPvo(fastPeriods, slowPeriods, signalPeriods));

    [HttpGet("ROC")]
    public Task<IActionResult> GetRoc(int lookbackPeriods)
        => Get(quotes => quotes.ToRoc(lookbackPeriods));

    [HttpGet("ROCWB")]
    public Task<IActionResult> GetRocWb(int lookbackPeriods, int emaPeriods, int stdDevPeriods)
        => Get(quotes => quotes.ToRocWb(lookbackPeriods, emaPeriods, stdDevPeriods));

    [HttpGet("ROLLING-PIVOTS")]
    public Task<IActionResult> GetRollingPivots(int windowPeriods, int offsetPeriods)
        => Get(quotes => quotes.ToRollingPivots(windowPeriods, offsetPeriods));

    [HttpGet("RSI")]
    public Task<IActionResult> GetRsi(int lookbackPeriods)
        => Get(quotes => quotes.ToRsi(lookbackPeriods));

    [HttpGet("SLOPE")]
    public Task<IActionResult> GetSlope(int lookbackPeriods)
        => Get(quotes => quotes.ToSlope(lookbackPeriods));

    [HttpGet("SMA")]
    public Task<IActionResult> GetSma(int lookbackPeriods)
        => Get(quotes => quotes.ToSma(lookbackPeriods));

    // One endpoint backs the SMA-MAD / SMA-MSE / SMA-MAPE catalog entries. The
    // metrics carry incompatible units (dollars, dollars², fraction), so each
    // listing charts a single metric on its own pane instead of sharing a
    // y-axis. See #475.
    [HttpGet("SMA-ANALYSIS")]
    public Task<IActionResult> GetSmaAnalysis(int lookbackPeriods)
        => Get(quotes => quotes.ToSmaAnalysis(lookbackPeriods));

    [HttpGet("SMI")]
    public Task<IActionResult> GetSmi(int lookbackPeriods, int firstSmoothPeriods, int secondSmoothPeriods, int signalPeriods)
        => Get(quotes => quotes.ToSmi(lookbackPeriods, firstSmoothPeriods, secondSmoothPeriods, signalPeriods));

    [HttpGet("SMMA")]
    public Task<IActionResult> GetSmma(int lookbackPeriods)
        => Get(quotes => quotes.ToSmma(lookbackPeriods));

    [HttpGet("STARC")]
    public Task<IActionResult> GetStarc(int smaPeriods, double multiplier, int atrPeriods)
        => Get(quotes => quotes.ToStarcBands(smaPeriods, multiplier, atrPeriods));

    [HttpGet("STC")]
    public Task<IActionResult> GetStc(int cyclePeriods, int fastPeriods, int slowPeriods)
        => Get(quotes => quotes.ToStc(cyclePeriods, fastPeriods, slowPeriods));

    [HttpGet("STDEV")]
    public Task<IActionResult> GetStdDev(int lookbackPeriods)
        => Get(quotes => quotes.ToStdDev(lookbackPeriods));

    [HttpGet("STDEV-CH")]
    public Task<IActionResult> GetStdDevChannels(int lookbackPeriods, double standardDeviations)
        => Get(quotes => quotes.ToStdDevChannels(lookbackPeriods, standardDeviations));

    [HttpGet("STO")]
    public Task<IActionResult> GetStoch(int lookbackPeriods, int signalPeriods)
        => Get(quotes => quotes.ToStoch(lookbackPeriods, signalPeriods));

    [HttpGet("STORSI")]
    public Task<IActionResult> GetStochRsi(int rsiPeriods, int stochPeriods, int signalPeriods, int smoothPeriods)
        => Get(quotes => quotes.ToStochRsi(rsiPeriods, stochPeriods, signalPeriods, smoothPeriods));

    [HttpGet("SUPERTREND")]
    public Task<IActionResult> GetSuperTrend(int lookbackPeriods, double multiplier)
        => Get(quotes => quotes.ToSuperTrend(lookbackPeriods, multiplier));

    [HttpGet("T3")]
    public Task<IActionResult> GetT3(int lookbackPeriods, double volumeFactor)
        => Get(quotes => quotes.ToT3(lookbackPeriods, volumeFactor));

    [HttpGet("TEMA")]
    public Task<IActionResult> GetTema(int lookbackPeriods)
        => Get(quotes => quotes.ToTema(lookbackPeriods));

    [HttpGet("TR")]
    public Task<IActionResult> GetTr()
        => Get(static quotes => quotes.ToTr());

    [HttpGet("TRIX")]
    public Task<IActionResult> GetTrix(int lookbackPeriods)
        => Get(quotes => quotes.ToTrix(lookbackPeriods));

    [HttpGet("TSI")]
    public Task<IActionResult> GetTsi(int lookbackPeriods, int smoothPeriods, int signalPeriods)
        => Get(quotes => quotes.ToTsi(lookbackPeriods, smoothPeriods, signalPeriods));

    [HttpGet("ULCER")]
    public Task<IActionResult> GetUlcer(int lookbackPeriods)
        => Get(quotes => quotes.ToUlcerIndex(lookbackPeriods));

    [HttpGet("ULTIMATE")]
    public Task<IActionResult> GetUltimate(int shortPeriods, int middlePeriods, int longPeriods)
        => Get(quotes => quotes.ToUltimate(shortPeriods, middlePeriods, longPeriods));

    [HttpGet("VOL-STOP")]
    public Task<IActionResult> GetVolatilityStop(int lookbackPeriods, double multiplier)
        => Get(quotes => quotes.ToVolatilityStop(lookbackPeriods, multiplier));

    [HttpGet("VORTEX")]
    public Task<IActionResult> GetVortex(int lookbackPeriods)
        => Get(quotes => quotes.ToVortex(lookbackPeriods));

    // VWAP anchors to the first candle of the visible window — the same
    // limitLast slice every endpoint returns — so the line always begins at
    // the leftmost visible candle instead of accumulating from the dataset
    // origin (which detaches it from anything on screen). The empty-input
    // guard avoids calling First() on an empty slice.
    // The catalog labels it "VWAP (visible range)" for that reason. Future:
    // once intraday data is available, add a per-session variant (daily
    // reset) labeled "VWAP (session)".
    [HttpGet("VWAP")]
    public Task<IActionResult> GetVwap()
        => Get(static quotes => quotes.Count == 0
            ? []
            : quotes.ToVwap(quotes.TakeLast(limitLast).First().Timestamp));

    [HttpGet("VWMA")]
    public Task<IActionResult> GetVwma(int lookbackPeriods)
        => Get(quotes => quotes.ToVwma(lookbackPeriods));

    [HttpGet("WILLIAMSR")]
    public Task<IActionResult> GetWilliamsR(int lookbackPeriods)
        => Get(quotes => quotes.ToWilliamsR(lookbackPeriods));

    [HttpGet("WMA")]
    public Task<IActionResult> GetWma(int lookbackPeriods)
        => Get(quotes => quotes.ToWma(lookbackPeriods));

    [HttpGet("ZIGZAG-CLOSE")]
    public Task<IActionResult> GetZigZagClose(decimal percentChange)
        => Get(quotes => quotes.ToZigZag(EndType.Close, percentChange));

    [HttpGet("ZIGZAG-HIGHLOW")]
    public Task<IActionResult> GetZigZagHighLow(decimal percentChange)
        => Get(quotes => quotes.ToZigZag(EndType.HighLow, percentChange));

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Api:PublicBaseUrl is not configured; the indicator catalog is falling back to "
            + "the request-derived origin {Scheme}://{Host}, which may be unreachable behind the edge Worker.")]
    private partial void LogPublicBaseUrlMissing(string scheme, string host);
}
