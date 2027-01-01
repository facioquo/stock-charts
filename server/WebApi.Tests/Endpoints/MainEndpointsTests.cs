using Microsoft.Extensions.Logging;
using Moq;

namespace WebApi.Tests.Endpoints;

/// <summary>
/// The quotes, catalog, and indicator routes, requested through the API's HTTP endpoint.
/// </summary>
public class MainEndpointsTests
{
    private readonly Mock<IQuoteService> _quoteServiceMock = new();

    private Task<ApiResponse> Get(string url) => ApiHost.Get(_quoteServiceMock.Object, url);

    private static List<T> Rows<T>(ApiResponse result) => ApiHost.Rows<T>(result);

    [Theory]
    [InlineData("nope")]
    [InlineData("indicators/nope")]
    public async Task Get_UnknownRoute_ReturnsNotFound(string route)
        => Assert.Equal(404, (await Get(route)).Status);

    [Theory]
    [InlineData("RSI?lookbackPeriods=abc")]
    [InlineData("RSI?lookbackPeriods=")]
    [InlineData("RSI?lookbackPeriods=1.5")]
    public async Task Get_MalformedParameter_ReturnsBadRequestWithoutCaching(string url)
    {
        ApiResponse result = await Get(url);

        Assert.Equal(400, result.Status);
        Assert.False(result.Headers.ContainsKey("Cache-Control"));
    }

    [Fact]
    public async Task GetQuotes_WithValidData_ReturnsOkResult()
    {
        // Arrange
        Bar[] sampleQuotes = new[]
        {
            new Bar(DateTime.UtcNow, 100m, 102m, 99m, 101m, 1000000),
            new Bar(DateTime.UtcNow.AddDays(-1), 99m, 101m, 98m, 100m, 900000)
        };

        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("quotes");

        // Assert
        Assert.Equal(200, result.Status);
        Assert.False(result.Body.IsEmpty);
    }

    [Fact]
    public async Task GetQuotes_SetsPublicCacheWithVaryOrigin()
    {
        // Arrange
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync([new Bar(DateTime.UtcNow, 100m, 102m, 99m, 101m, 1_000_000)]);

        // Act
        ApiResponse result = await Get("quotes");

        // Assert — these responses are cached `public` AND carry a per-origin
        // Access-Control-Allow-Origin, so they MUST advertise `Vary: Origin`.
        // Without it a shared/browser cache serves one origin's cached copy (ACAO
        // included) to a sibling same-site origin, breaking CORS for the whole
        // max-age window (regression guard for #517).
        Assert.Contains("Origin", result.Headers["Vary"], StringComparison.OrdinalIgnoreCase);

        string cacheControl = result.Headers["Cache-Control"];
        Assert.Contains("public", cacheControl, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("max-age", cacheControl, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task GetQuotes_FromFailover_IsNotStored()
    {
        // Arrange — the service hands out the failover dataset itself when
        // stored quotes cannot be read.
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(QuoteBackup.BackupQuotes);

        // Act
        ApiResponse result = await Get("quotes");

        // Assert — a public entry would outlive the outage in shared caches.
        Assert.Equal("no-store", result.Headers["Cache-Control"]);
    }

    [Fact]
    public async Task GetIndicator_FromFailover_IsNotStored()
    {
        // Arrange
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(QuoteBackup.BackupQuotes);

        // Act
        ApiResponse result = await Get("EMA?lookbackPeriods=20");

        // Assert — still served, just never stored.
        Assert.Equal(200, result.Status);
        Assert.Equal("no-store", result.Headers["Cache-Control"]);
    }

    [Fact]
    public async Task GetQuotes_SetsAsOfHeaderToNewestBar()
    {
        // Arrange — out of order, so the header must name the newest bar
        // rather than the last one listed.
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync([
                new Bar(new DateTime(2026, 10, 6, 4, 0, 0, DateTimeKind.Utc), 100m, 102m, 99m, 101m, 1_000_000),
                new Bar(new DateTime(2026, 10, 5, 4, 0, 0, DateTimeKind.Utc), 99m, 101m, 98m, 100m, 900_000)
            ]);

        // Act
        ApiResponse result = await Get("quotes");

        // Assert
        Assert.Equal("2026-10-06T04:00:00Z", result.Headers["X-Quotes-As-Of"]);
    }

    [Fact]
    public async Task GetQuotes_WithUnspecifiedKind_StampsAsOfAsUtc()
    {
        // Arrange — the bundled backup dataset parses without a UTC marker.
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync([new Bar(new DateTime(2018, 12, 31), 100m, 102m, 99m, 101m, 1_000_000)]);

        // Act
        ApiResponse result = await Get("quotes");

        // Assert
        Assert.Equal("2018-12-31T00:00:00Z", result.Headers["X-Quotes-As-Of"]);
    }

    [Fact]
    public async Task GetQuotes_WithNoBars_OmitsAsOfHeader()
    {
        // Arrange
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        // Act
        ApiResponse result = await Get("quotes");

        // Assert
        Assert.False(result.Headers.ContainsKey("X-Quotes-As-Of"));
    }

    [Fact]
    public async Task EveryCatalogIndicator_AnswersItsDefaultParameters()
    {
        _quoteServiceMock.Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>())).ReturnsAsync(QuoteBackup.BackupQuotes);
        _quoteServiceMock.Setup(static q => q.GetQuotes("SPY", It.IsAny<CancellationToken>())).ReturnsAsync(QuoteBackup.BackupQuotes);

        foreach (Models.IndicatorListing listing in Metadata.IndicatorListing(string.Empty))
        {
            string query = string.Join('&', listing.Parameters.Select(static p => FormattableString.Invariant($"{p.ParamName}={p.DefaultValue}")));
            ApiResponse result = await Get($"{listing.Endpoint.Trim('/')}?{query}");

            Assert.True(result.Status == 200, $"{listing.Uiid} answered {result.Status}");
            Assert.NotEmpty(Rows<object>(result));
        }
    }

    [Theory]
    [InlineData("1e1")]
    [InlineData("10.0")]
    public async Task GetZigZag_ReadsADecimalInAnyForm(string percentChange)
    {
        _quoteServiceMock.Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>())).ReturnsAsync(QuoteBackup.BackupQuotes);

        ApiResponse expected = await Get("ZIGZAG-CLOSE?percentChange=10");
        ApiResponse result = await Get($"ZIGZAG-CLOSE?percentChange={percentChange}");

        Assert.Equal(200, result.Status);
        Assert.Equal(expected.Body.ToArray(), result.Body.ToArray());
    }

    [Theory]
    [InlineData("indicators", 1)]
    [InlineData("INDICATORS/", 1)]
    [InlineData("indicators/batch", 0)]
    public async Task GetIndicatorCatalog_WithoutPublicBaseUrlInProduction_Warns(string url, int warnings)
    {
        Mock<ILogger<ChartsApi>> logger = new();
        logger.Setup(static l => l.IsEnabled(LogLevel.Warning)).Returns(true);

        _ = await ApiHost.Get(_quoteServiceMock.Object, url, productionLogger: logger.Object);

        Assert.Equal(warnings, logger.Invocations.Count(static call => call.Method.Name == nameof(ILogger.Log)));
    }

    [Fact]
    public async Task GetIndicatorCatalog_ReturnsOkResultWithMetadata()
    {
        // Act
        ApiResponse result = await Get("indicators");

        // Assert
        Assert.Equal(200, result.Status);
        Assert.False(result.Body.IsEmpty);
    }

    [Fact]
    public async Task GetIndicatorCatalog_WithPublicBaseUrlConfigured_UsesConfiguredOriginNotRequestHost()
    {
        // Arrange — behind the edge Worker the container only sees its own
        // internal request host, so a configured PublicBaseUrl must win over
        // whatever host the request arrived on.
        ApiSettings settings = new() { PublicBaseUrl = "https://charts.stockindicators.dev/" };

        // Act
        ApiResponse result = await ApiHost.Get(_quoteServiceMock.Object, "indicators", settings);

        // Assert
        Assert.Equal(200, result.Status);
        List<Models.IndicatorListing> listings = Rows<Models.IndicatorListing>(result);
        Assert.NotEmpty(listings);
        Assert.All(listings, static l => Assert.StartsWith("https://charts.stockindicators.dev/", l.Endpoint, StringComparison.Ordinal));
    }

    [Fact]
    public async Task GetAdl_WithValidQuotes_ReturnsOkResult()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("ADL");

        // Assert
        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetAdx_WithValidParameters_ReturnsOkResult()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("ADX?lookbackPeriods=14");

        // Assert
        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetRsi_WithValidParameters_ReturnsOkResult()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("RSI?lookbackPeriods=14");

        // Assert
        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetMacd_WithValidParameters_ReturnsOkResult()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("MACD?fastPeriods=12&slowPeriods=26&signalPeriods=9");

        // Assert
        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetBollingerBands_WithValidParameters_ReturnsOkResult()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("BB?lookbackPeriods=20&standardDeviations=2.0");

        // Assert
        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetSma_WithValidParameters_ReturnsOkResult()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("SMA?lookbackPeriods=20");

        // Assert
        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetVwap_WithValidQuotes_ReturnsOkResult()
    {
        // Arrange — generate enough quotes so TakeLast(limitLast) has a first element
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("VWAP");

        // Assert — anchor is the first of the last limitLast (120) quotes, so the
        // sliced response carries exactly 120 results, every one with a computed
        // (non-null) VWAP. A bare status-code check would let a regression that
        // returns fewer rows or leaks pre-anchor nulls pass silently.
        Assert.Equal(200, result.Status);
        List<VwapResult> vwap = Rows<VwapResult>(result);
        Assert.Equal(120, vwap.Count);
        Assert.All(vwap, static r => Assert.NotNull(r.Vwap));
        // Anchor contract: the line must begin at the first candle of the visible
        // window. A regression that anchors at the dataset origin (the prior bug
        // that stretched the shared x-axis and crushed every chart) would surface
        // here as a mismatched first timestamp.
        Assert.Equal(sampleQuotes.TakeLast(120).First().Timestamp, vwap[0].Timestamp);
    }

    [Fact]
    public async Task GetVwap_WithFewerThanLimitLastQuotes_ReturnsOkResult()
    {
        // Arrange — fewer quotes than the limitLast window; all should be visible
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("VWAP");

        // Assert — fewer quotes than the window means the anchor falls on the
        // first quote, so all 50 rows are visible and every VWAP is computed.
        Assert.Equal(200, result.Status);
        List<VwapResult> vwap = Rows<VwapResult>(result);
        Assert.Equal(50, vwap.Count);
        Assert.All(vwap, static r => Assert.NotNull(r.Vwap));
        // With fewer quotes than the window, the anchor falls on the very first quote.
        Assert.Equal(sampleQuotes[0].Timestamp, vwap[0].Timestamp);
    }

    [Fact]
    public async Task GetVwap_WithEmptyQuotes_ReturnsOkEmptyResult()
    {
        // Arrange
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        // Act — should not throw despite empty collection
        ApiResponse result = await Get("VWAP");

        // Assert — empty input is guarded before First(), yielding an empty 200.
        Assert.Equal(200, result.Status);
        List<VwapResult> vwap = Rows<VwapResult>(result);
        Assert.Empty(vwap);
    }

    [Fact]
    public async Task GetHl2_ComputesMedianPrice_ReturnsOkResult()
    {
        // Arrange — HL2 = (high + low) / 2. With the sample generator
        // (high = base + 2, low = base - 2) the median collapses to base.
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("HL2");

        // Assert — the visible window carries the limitLast slice, every value
        // computed from the expected (high + low) / 2 formula.
        Assert.Equal(200, result.Status);
        List<TimeValue> values = Rows<TimeValue>(result);
        Assert.Equal(120, values.Count);
        Assert.All(values.Zip(sampleQuotes.TakeLast(120)), static pair =>
            Assert.Equal((double)(pair.Second.High + pair.Second.Low) / 2, pair.First.Value, 6));
    }

    [Fact]
    public async Task GetHlc3_ComputesTypicalPrice_ReturnsOkResult()
    {
        // Arrange — HLC3 = (high + low + close) / 3.
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("HLC3");

        // Assert
        Assert.Equal(200, result.Status);
        List<TimeValue> values = Rows<TimeValue>(result);
        Assert.Equal(120, values.Count);
        Assert.All(values.Zip(sampleQuotes.TakeLast(120)), static pair =>
            Assert.Equal((double)(pair.Second.High + pair.Second.Low + pair.Second.Close) / 3, pair.First.Value, 6));
    }

    [Fact]
    public async Task GetOc2_ComputesOpenCloseAverage_ReturnsOkResult()
    {
        // Arrange — OC2 = (open + close) / 2.
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("OC2");

        // Assert
        Assert.Equal(200, result.Status);
        List<TimeValue> values = Rows<TimeValue>(result);
        Assert.Equal(120, values.Count);
        Assert.All(values.Zip(sampleQuotes.TakeLast(120)), static pair =>
            Assert.Equal((double)(pair.Second.Open + pair.Second.Close) / 2, pair.First.Value, 6));
    }

    [Fact]
    public async Task GetOhl3_ComputesOpenHighLowAverage_ReturnsOkResult()
    {
        // Arrange — OHL3 = (open + high + low) / 3.
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("OHL3");

        // Assert
        Assert.Equal(200, result.Status);
        List<TimeValue> values = Rows<TimeValue>(result);
        Assert.Equal(120, values.Count);
        Assert.All(values.Zip(sampleQuotes.TakeLast(120)), static pair =>
            Assert.Equal((double)(pair.Second.Open + pair.Second.High + pair.Second.Low) / 3, pair.First.Value, 6));
    }

    [Fact]
    public async Task GetOhlc4_ComputesAveragePrice_ReturnsOkResult()
    {
        // Arrange — OHLC4 = (open + high + low + close) / 4.
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("OHLC4");

        // Assert
        Assert.Equal(200, result.Status);
        List<TimeValue> values = Rows<TimeValue>(result);
        Assert.Equal(120, values.Count);
        Assert.All(values.Zip(sampleQuotes.TakeLast(120)), static pair =>
            Assert.Equal((double)(pair.Second.Open + pair.Second.High + pair.Second.Low + pair.Second.Close) / 4, pair.First.Value, 6));
    }

    [Fact]
    public async Task GetGator_WithValidQuotes_ReturnsOkResult()
    {
        // Arrange — Gator derives from the Alligator, which needs ~121 periods
        // of warmup, so generate well beyond that.
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("GATOR");

        // Assert — the catalog exposes upper/lower histograms; confirm the
        // endpoint returns the GatorResult series for the visible window.
        Assert.Equal(200, result.Status);
        List<GatorResult> gator = Rows<GatorResult>(result);
        Assert.Equal(120, gator.Count);
    }

    [Fact]
    public async Task GetPivotPoints_WithValidQuotes_ReturnsOkResult()
    {
        // Arrange — monthly pivot points need at least two windows of warmup.
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("PIVOT-POINTS");

        // Assert
        Assert.Equal(200, result.Status);
        List<PivotPointsResult> pivots = Rows<PivotPointsResult>(result);
        Assert.Equal(120, pivots.Count);
    }

    [Fact]
    public async Task GetPivots_WithValidParameters_ReturnsOkResult()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act — leftSpan, rightSpan, maxTrendPeriods
        ApiResponse result = await Get("PIVOTS?leftSpan=2&rightSpan=2&maxTrendPeriods=20");

        // Assert
        Assert.Equal(200, result.Status);
        List<PivotsResult> pivots = Rows<PivotsResult>(result);
        Assert.Equal(120, pivots.Count);
    }

    [Fact]
    public async Task GetPivots_WithInvalidParameters_ReturnsBadRequest()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act — maxTrendPeriods must exceed leftSpan; the library throws and the
        // Get<T> helper surfaces it as a 400 rather than a 500.
        ApiResponse result = await Get("PIVOTS?leftSpan=2&rightSpan=2&maxTrendPeriods=1");

        // Assert
        Assert.Equal(400, result.Status);
    }

    [Fact]
    public async Task GetRollingPivots_WithValidParameters_ReturnsOkResult()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act — windowPeriods, offsetPeriods
        ApiResponse result = await Get("ROLLING-PIVOTS?windowPeriods=11&offsetPeriods=9");

        // Assert
        Assert.Equal(200, result.Status);
        List<RollingPivotsResult> pivots = Rows<RollingPivotsResult>(result);
        Assert.Equal(120, pivots.Count);
    }

    [Fact]
    public async Task GetHeikinAshi_WithValidQuotes_ReturnsOkResult()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("HEIKIN-ASHI");

        // Assert — rows stay 1:1 with the visible quote window (the client's
        // index-based window slicing depends on it), and every row carries the
        // full OHLC set the candle renderer reads.
        Assert.Equal(200, result.Status);
        List<HeikinAshiResult> ha = Rows<HeikinAshiResult>(result);
        Assert.Equal(120, ha.Count);
        Assert.All(ha, static r => {
            Assert.NotEqual(default, r.Open);
            Assert.NotEqual(default, r.High);
            Assert.NotEqual(default, r.Low);
            Assert.NotEqual(default, r.Close);
        });
    }

    [Fact]
    public void HeikinAshiListing_RendersAsCandleOverlay()
    {
        // The candle line type reads open/high/low/close from each row. The
        // overlay chart type puts the transform on the price chart, where the
        // client hides the raw price candles while it is displayed — the
        // transform replaces them rather than coexisting (#498).
        Models.IndicatorListing listing = Metadata
            .IndicatorListing("https://localhost")
            .Single(static l => l.Uiid == "HEIKIN-ASHI");

        Assert.Equal("overlay", listing.ChartType);
        Models.IndicatorResultConfig result = Assert.Single(listing.Results);
        Assert.Equal("candle", result.LineType);
        Assert.Equal("close", result.DataName);
    }

    [Fact]
    public async Task GetSmaAnalysis_WithValidParameters_ReturnsOkResult()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act
        ApiResponse result = await Get("SMA-ANALYSIS?lookbackPeriods=14");

        // Assert — the response carries all four metrics (sma, mad, mse, mape)
        // for the visible window; the catalog splits them into per-metric
        // listings client-side, so the endpoint itself stays whole.
        Assert.Equal(200, result.Status);
        List<SmaAnalysisResult> analysis = Rows<SmaAnalysisResult>(result);
        Assert.Equal(120, analysis.Count);
        Assert.All(analysis, static r => {
            Assert.NotNull(r.Mad);
            Assert.NotNull(r.Mse);
            Assert.NotNull(r.Mape);
        });
    }

    [Fact]
    public async Task GetSmaAnalysis_WithInvalidParameters_ReturnsBadRequest()
    {
        // Arrange
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // Act — lookbackPeriods below the library minimum surfaces as 400 via
        // the Get<T> helper, not a 500.
        ApiResponse result = await Get("SMA-ANALYSIS?lookbackPeriods=0");

        // Assert
        Assert.Equal(400, result.Status);
    }

    [Theory]
    [InlineData("SMA-MAD", "mad")]
    [InlineData("SMA-MAPE", "mape")]
    [InlineData("SMA-MSE", "mse")]
    public void SmaAnalysisListings_ExposeOneMetricEach(string uiid, string dataName)
    {
        // The metrics have incompatible units (dollars, fraction, dollars²), so
        // each listing must chart exactly one metric on its own pane (#475). A
        // regression that recombines them would revive the unreadable shared
        // y-axis this split exists to prevent.
        Models.IndicatorListing listing = Metadata
            .IndicatorListing("https://localhost")
            .Single(l => l.Uiid == uiid);

        Assert.Equal("oscillator", listing.ChartType);
        Assert.EndsWith("/SMA-ANALYSIS/", listing.Endpoint, StringComparison.Ordinal);
        Models.IndicatorResultConfig result = Assert.Single(listing.Results);
        Assert.Equal(dataName, result.DataName);
    }

    [Fact]
    public void PivotPointsListing_MarksAllLevelsSegmented()
    {
        // monthly Pivot Points are piecewise-constant level lines: the client
        // renders one horizontal segment per month, so every result opts in.
        Models.IndicatorListing listing = Metadata
            .IndicatorListing("https://localhost")
            .Single(static l => l.Uiid == "PIVOT-POINTS");

        // assert the count first so Assert.All cannot pass vacuously on an
        // empty result set (7 levels: R3-R1, PP, S1-S3).
        Assert.Equal(7, listing.Results.Count);
        Assert.All(listing.Results, static r => {
            Assert.True(r.Segmented);
            Assert.Equal("step", r.SegmentMode);
        });
    }

    [Fact]
    public void RollingPivotsListing_LeavesLevelsContinuous()
    {
        // rolling pivots recompute every bar (no flat windows), so they render
        // as ordinary continuous lines and must not be segmented.
        Models.IndicatorListing listing = Metadata
            .IndicatorListing("https://localhost")
            .Single(static l => l.Uiid == "ROLLING-PIVOTS");

        // assert the count first so Assert.All cannot pass vacuously on an
        // empty result set (7 levels: R3-R1, PP, S1-S3).
        Assert.Equal(7, listing.Results.Count);
        Assert.All(listing.Results, static r => Assert.False(r.Segmented));
    }

    [Fact]
    public void StandardDeviationChannelsListing_MarksAllResultsSlopeSegmented()
    {
        Models.IndicatorListing listing = Metadata
            .IndicatorListing("https://localhost")
            .Single(static l => l.Uiid == "STDEV-CH");

        // upper, centerline, lower
        Assert.Equal(3, listing.Results.Count);
        Assert.All(listing.Results, static r => {
            Assert.True(r.Segmented);
            Assert.Equal("slope", r.SegmentMode);
        });
    }

    // Benchmark-comparison endpoints (BETA, CORRELATION, PRS) read a second
    // series for the market benchmark. These tests pin that behaviour, because
    // when the benchmark resolves to the same bars as the evaluated security
    // the maths still succeeds — it just returns a degenerate constant, which
    // no status code or exception reveals.

    [Theory]
    [InlineData("CORRELATION")]
    [InlineData("PRS")]
    [InlineData("BETA")]
    public async Task BenchmarkIndicators_RequestTheBenchmarkSeries(string indicator)
    {
        // Arrange — both series share one start date; the indicators require
        // timestamp-aligned inputs.
        SetupBenchmarkQuotes(
            GenerateSampleQuotes(60, BenchmarkStart),
            GenerateSampleQuotes(60, BenchmarkStart));

        // Act
        ApiResponse result = indicator switch {
            "CORRELATION" => await Get("CORRELATION?lookbackPeriods=20"),
            "PRS" => await Get("PRS?lookbackPeriods=20"),
            _ => await Get("BETA?lookbackPeriods=20&type=Standard")
        };

        // Assert — the benchmark series is fetched by symbol, not inferred from
        // the default feed.
        Assert.Equal(200, result.Status);
        _quoteServiceMock.Verify(
            static q => q.GetQuotes("SPY", It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task GetCorrelation_WithDistinctBenchmark_DoesNotReturnPerfectCorrelation()
    {
        // Arrange — two genuinely different price paths. Correlating a series
        // with itself yields exactly 1.0 at every point; that is what a
        // symbol-agnostic benchmark silently produces, so this asserts the two
        // series stay distinct all the way into the calculation.
        SetupBenchmarkQuotes(
            GenerateSampleQuotes(60, BenchmarkStart),
            GenerateDivergentQuotes(60, BenchmarkStart));

        // Act
        ApiResponse result = await Get("CORRELATION?lookbackPeriods=20");

        // Assert
        Assert.Equal(200, result.Status);
        IEnumerable<CorrResult> results
            = Rows<CorrResult>(result);

        List<double> correlations = results
            .Where(static r => r.Correlation is not null)
            .Select(static r => r.Correlation!.Value)
            .ToList();

        Assert.NotEmpty(correlations);
        Assert.All(correlations, static c => Assert.InRange(c, -1d, 1d));
        Assert.Contains(correlations, static c => Math.Abs(c - 1d) > 1e-9);
    }

    [Fact]
    public async Task GetPrs_WithDistinctBenchmark_DoesNotReturnConstantZero()
    {
        // Arrange — a security identical to its benchmark has zero relative
        // strength at every point, which is what a symbol-agnostic benchmark
        // silently produces.
        SetupBenchmarkQuotes(
            GenerateSampleQuotes(60, BenchmarkStart),
            GenerateDivergentQuotes(60, BenchmarkStart));

        // Act
        ApiResponse result = await Get("PRS?lookbackPeriods=20");

        // Assert
        Assert.Equal(200, result.Status);
        IEnumerable<PrsResult> results
            = Rows<PrsResult>(result);

        List<double> percents = results
            .Where(static r => r.PrsPercent is not null)
            .Select(static r => r.PrsPercent!.Value)
            .ToList();

        Assert.NotEmpty(percents);
        Assert.Contains(percents, static p => Math.Abs(p) > 1e-9);
    }

    [Fact]
    public async Task GetBeta_WithDistinctBenchmark_DoesNotReturnConstantOne()
    {
        // Arrange — beta against itself is exactly 1.0 throughout.
        SetupBenchmarkQuotes(
            GenerateSampleQuotes(60, BenchmarkStart),
            GenerateDivergentQuotes(60, BenchmarkStart));

        // Act
        ApiResponse result = await Get("BETA?lookbackPeriods=20&type=Standard");

        // Assert
        Assert.Equal(200, result.Status);
        IEnumerable<BetaResult> results
            = Rows<BetaResult>(result);

        List<double> betas = results
            .Where(static r => r.Beta is not null)
            .Select(static r => r.Beta!.Value)
            .ToList();

        Assert.NotEmpty(betas);
        Assert.Contains(betas, static b => Math.Abs(b - 1d) > 1e-9);
    }

    // When storage is unreachable the benchmark symbol has no failover dataset,
    // so these endpoints report the benchmark missing rather than computing a
    // comparison against nothing.
    [Theory]
    [InlineData("CORRELATION")]
    [InlineData("PRS")]
    [InlineData("BETA")]
    public async Task BenchmarkIndicators_WithNoBenchmarkQuotes_ReturnServiceUnavailable(
        string indicator)
    {
        // Arrange
        SetupBenchmarkQuotes(GenerateSampleQuotes(60, BenchmarkStart), []);

        // Act
        ApiResponse result = indicator switch {
            "CORRELATION" => await Get("CORRELATION?lookbackPeriods=20"),
            "PRS" => await Get("PRS?lookbackPeriods=20"),
            _ => await Get("BETA?lookbackPeriods=20&type=Standard")
        };

        // Assert — 503, because both chart clients treat 5xx as transient and
        // fall back to their stale cache, where a 4xx surfaces as an error.
        Assert.Equal(503, result.Status);
    }

    // The shared helper translates the library's ArgumentOutOfRangeException
    // (InvalidBarsException derives from it) into a 400 rather than a 500.
    [Theory]
    [InlineData("CORRELATION")]
    [InlineData("PRS")]
    [InlineData("BETA")]
    public async Task BenchmarkIndicators_WithInvalidLookback_ReturnBadRequest(string indicator)
    {
        // Arrange
        SetupBenchmarkQuotes(
            GenerateSampleQuotes(60, BenchmarkStart),
            GenerateDivergentQuotes(60, BenchmarkStart));

        // Act
        ApiResponse result = indicator switch {
            "CORRELATION" => await Get("CORRELATION?lookbackPeriods=0"),
            "PRS" => await Get("PRS?lookbackPeriods=0"),
            _ => await Get("BETA?lookbackPeriods=0&type=Standard")
        };

        // Assert
        Assert.Equal(400, result.Status);
    }

    // Wires the default feed and the "SPY" benchmark feed to separate datasets.
    private void SetupBenchmarkQuotes(IReadOnlyList<Bar> evaluated, IReadOnlyList<Bar> benchmark)
    {
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(evaluated);

        _quoteServiceMock
            .Setup(static q => q.GetQuotes("SPY", It.IsAny<CancellationToken>()))
            .ReturnsAsync(benchmark);
    }

    // Fixed so the evaluated and benchmark series carry identical timestamps;
    // the comparison indicators reject misaligned inputs.
    private static readonly DateTime BenchmarkStart = new(2024, 1, 2, 0, 0, 0, DateTimeKind.Utc);

    // A price path that rises and falls against GenerateSampleQuotes' steady
    // climb, so the two series are not perfectly correlated.
    private static List<Bar> GenerateDivergentQuotes(int count, DateTime startDate)
    {
        List<Bar> quotes = new(count);

        for (int i = 0; i < count; i++)
        {
            decimal basePrice = 100m + ((decimal)Math.Sin(i / 3d) * 8m);

            quotes.Add(new Bar(
                startDate.AddDays(i),
                basePrice,
                basePrice + 2m,
                basePrice - 2m,
                basePrice + 1m,
                1000000 + (i * 10000)));
        }

        return quotes;
    }

    /// <summary>
    /// Helper to generate sample quote data for tests.
    /// </summary>
    private static List<Bar> GenerateSampleQuotes(int count)
        => GenerateSampleQuotes(count, DateTime.UtcNow.AddDays(-count));

    private static List<Bar> GenerateSampleQuotes(int count, DateTime startDate)
    {
        List<Bar> quotes = new();

        for (int i = 0; i < count; i++)
        {
            DateTime date = startDate.AddDays(i);
            decimal basePrice = 100m + (i * 0.5m);

            quotes.Add(new Bar(
                date,
                basePrice,
                basePrice + 2m,
                basePrice - 2m,
                basePrice + 1m,
                1000000 + (i * 10000)));
        }

        return quotes;
    }
}
