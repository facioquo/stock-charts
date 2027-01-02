using Moq;

namespace WebApi.Tests.Endpoints;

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
        Bar[] sampleQuotes = new[]
        {
            new Bar(DateTime.UtcNow, 100m, 102m, 99m, 101m, 1000000),
            new Bar(DateTime.UtcNow.AddDays(-1), 99m, 101m, 98m, 100m, 900000)
        };

        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("quotes");

        Assert.Equal(200, result.Status);
        Assert.False(result.Body.IsEmpty);
    }

    [Fact]
    public async Task GetQuotes_SetsPublicCacheWithVaryOrigin()
    {
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync([new Bar(DateTime.UtcNow, 100m, 102m, 99m, 101m, 1_000_000)]);

        ApiResponse result = await Get("quotes");

        // Without `Vary: Origin`, a browser's cached copy for one site fails the CORS check on another.
        Assert.Contains("Origin", result.Headers["Vary"], StringComparison.OrdinalIgnoreCase);

        string cacheControl = result.Headers["Cache-Control"];
        Assert.Contains("public", cacheControl, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("max-age", cacheControl, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task GetQuotes_FromFailover_IsNotStored()
    {
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(QuoteBackup.BackupQuotes);

        ApiResponse result = await Get("quotes");

        // A public entry would outlive the outage in shared caches.
        Assert.Equal("no-store", result.Headers["Cache-Control"]);
    }

    [Fact]
    public async Task GetIndicator_FromFailover_IsNotStored()
    {
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(QuoteBackup.BackupQuotes);

        ApiResponse result = await Get("EMA?lookbackPeriods=20");

        Assert.Equal(200, result.Status);
        Assert.Equal("no-store", result.Headers["Cache-Control"]);
    }

    [Fact]
    public async Task GetQuotes_SetsAsOfHeaderToNewestBar()
    {
        // Out of order, so the header must name the newest bar, not the last one listed.
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync([
                new Bar(new DateTime(2026, 10, 6, 4, 0, 0, DateTimeKind.Utc), 100m, 102m, 99m, 101m, 1_000_000),
                new Bar(new DateTime(2026, 10, 5, 4, 0, 0, DateTimeKind.Utc), 99m, 101m, 98m, 100m, 900_000)
            ]);

        ApiResponse result = await Get("quotes");

        Assert.Equal("2026-10-06T04:00:00Z", result.Headers["X-Quotes-As-Of"]);
    }

    [Fact]
    public async Task GetQuotes_WithUnspecifiedKind_StampsAsOfAsUtc()
    {
        // The bundled backup's dates have no UTC marker.
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync([new Bar(new DateTime(2018, 12, 31), 100m, 102m, 99m, 101m, 1_000_000)]);

        ApiResponse result = await Get("quotes");

        Assert.Equal("2018-12-31T00:00:00Z", result.Headers["X-Quotes-As-Of"]);
    }

    [Fact]
    public async Task GetQuotes_WithNoBars_OmitsAsOfHeader()
    {
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        ApiResponse result = await Get("quotes");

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

    [Fact]
    public async Task GetIndicatorCatalog_ReturnsOkResultWithMetadata()
    {
        ApiResponse result = await Get("indicators");

        Assert.Equal(200, result.Status);
        Assert.False(result.Body.IsEmpty);
    }

    [Fact]
    public async Task GetIndicatorCatalog_StartsEveryEndpointWithTheBaseUrl()
    {
        ApiResponse result = await ApiHost.Get(_quoteServiceMock.Object, "indicators", "https://charts.stockindicators.dev");

        Assert.Equal(200, result.Status);
        List<Models.IndicatorListing> listings = Rows<Models.IndicatorListing>(result);
        Assert.NotEmpty(listings);
        Assert.All(listings, static l => Assert.StartsWith("https://charts.stockindicators.dev/", l.Endpoint, StringComparison.Ordinal));
    }

    [Fact]
    public async Task GetAdl_WithValidQuotes_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("ADL");

        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetAdx_WithValidParameters_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("ADX?lookbackPeriods=14");

        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetRsi_WithValidParameters_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("RSI?lookbackPeriods=14");

        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetMacd_WithValidParameters_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("MACD?fastPeriods=12&slowPeriods=26&signalPeriods=9");

        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetBollingerBands_WithValidParameters_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("BB?lookbackPeriods=20&standardDeviations=2.0");

        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetSma_WithValidParameters_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("SMA?lookbackPeriods=20");

        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task GetVwap_WithValidQuotes_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("VWAP");

        // The line must begin at the first visible candle, with no nulls before it.
        Assert.Equal(200, result.Status);
        List<VwapResult> vwap = Rows<VwapResult>(result);
        Assert.Equal(120, vwap.Count);
        Assert.All(vwap, static r => Assert.NotNull(r.Vwap));
        Assert.Equal(sampleQuotes.TakeLast(120).First().Timestamp, vwap[0].Timestamp);
    }

    [Fact]
    public async Task GetVwap_WithFewerThanLimitLastQuotes_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(50);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("VWAP");

        // With fewer quotes than the window, the anchor is the first quote.
        Assert.Equal(200, result.Status);
        List<VwapResult> vwap = Rows<VwapResult>(result);
        Assert.Equal(50, vwap.Count);
        Assert.All(vwap, static r => Assert.NotNull(r.Vwap));
        Assert.Equal(sampleQuotes[0].Timestamp, vwap[0].Timestamp);
    }

    [Fact]
    public async Task GetVwap_WithEmptyQuotes_ReturnsOkEmptyResult()
    {
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        ApiResponse result = await Get("VWAP");

        Assert.Equal(200, result.Status);
        List<VwapResult> vwap = Rows<VwapResult>(result);
        Assert.Empty(vwap);
    }

    [Fact]
    public async Task GetHl2_ComputesMedianPrice_ReturnsOkResult()
    {
        // HL2 = (high + low) / 2, which the sample generator's symmetric bars make equal to the base price.
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("HL2");

        Assert.Equal(200, result.Status);
        List<TimeValue> values = Rows<TimeValue>(result);
        Assert.Equal(120, values.Count);
        Assert.All(values.Zip(sampleQuotes.TakeLast(120)), static pair =>
            Assert.Equal((double)(pair.Second.High + pair.Second.Low) / 2, pair.First.Value, 6));
    }

    [Fact]
    public async Task GetHlc3_ComputesTypicalPrice_ReturnsOkResult()
    {
        // HLC3 = (high + low + close) / 3
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("HLC3");

        Assert.Equal(200, result.Status);
        List<TimeValue> values = Rows<TimeValue>(result);
        Assert.Equal(120, values.Count);
        Assert.All(values.Zip(sampleQuotes.TakeLast(120)), static pair =>
            Assert.Equal((double)(pair.Second.High + pair.Second.Low + pair.Second.Close) / 3, pair.First.Value, 6));
    }

    [Fact]
    public async Task GetOc2_ComputesOpenCloseAverage_ReturnsOkResult()
    {
        // OC2 = (open + close) / 2
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("OC2");

        Assert.Equal(200, result.Status);
        List<TimeValue> values = Rows<TimeValue>(result);
        Assert.Equal(120, values.Count);
        Assert.All(values.Zip(sampleQuotes.TakeLast(120)), static pair =>
            Assert.Equal((double)(pair.Second.Open + pair.Second.Close) / 2, pair.First.Value, 6));
    }

    [Fact]
    public async Task GetOhl3_ComputesOpenHighLowAverage_ReturnsOkResult()
    {
        // OHL3 = (open + high + low) / 3
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("OHL3");

        Assert.Equal(200, result.Status);
        List<TimeValue> values = Rows<TimeValue>(result);
        Assert.Equal(120, values.Count);
        Assert.All(values.Zip(sampleQuotes.TakeLast(120)), static pair =>
            Assert.Equal((double)(pair.Second.Open + pair.Second.High + pair.Second.Low) / 3, pair.First.Value, 6));
    }

    [Fact]
    public async Task GetOhlc4_ComputesAveragePrice_ReturnsOkResult()
    {
        // OHLC4 = (open + high + low + close) / 4
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("OHLC4");

        Assert.Equal(200, result.Status);
        List<TimeValue> values = Rows<TimeValue>(result);
        Assert.Equal(120, values.Count);
        Assert.All(values.Zip(sampleQuotes.TakeLast(120)), static pair =>
            Assert.Equal((double)(pair.Second.Open + pair.Second.High + pair.Second.Low + pair.Second.Close) / 4, pair.First.Value, 6));
    }

    [Fact]
    public async Task GetGator_WithValidQuotes_ReturnsOkResult()
    {
        // Gator derives from the Alligator, which needs ~121 periods of warmup.
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("GATOR");

        Assert.Equal(200, result.Status);
        List<GatorResult> gator = Rows<GatorResult>(result);
        Assert.Equal(120, gator.Count);
    }

    [Fact]
    public async Task GetPivotPoints_WithValidQuotes_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("PIVOT-POINTS");

        Assert.Equal(200, result.Status);
        List<PivotPointsResult> pivots = Rows<PivotPointsResult>(result);
        Assert.Equal(120, pivots.Count);
    }

    [Fact]
    public async Task GetPivots_WithValidParameters_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("PIVOTS?leftSpan=2&rightSpan=2&maxTrendPeriods=20");

        Assert.Equal(200, result.Status);
        List<PivotsResult> pivots = Rows<PivotsResult>(result);
        Assert.Equal(120, pivots.Count);
    }

    [Fact]
    public async Task GetPivots_WithInvalidParameters_ReturnsBadRequest()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        // maxTrendPeriods must exceed leftSpan.
        ApiResponse result = await Get("PIVOTS?leftSpan=2&rightSpan=2&maxTrendPeriods=1");

        Assert.Equal(400, result.Status);
    }

    [Fact]
    public async Task GetRollingPivots_WithValidParameters_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("ROLLING-PIVOTS?windowPeriods=11&offsetPeriods=9");

        Assert.Equal(200, result.Status);
        List<RollingPivotsResult> pivots = Rows<RollingPivotsResult>(result);
        Assert.Equal(120, pivots.Count);
    }

    [Fact]
    public async Task GetHeikinAshi_WithValidQuotes_ReturnsOkResult()
    {
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("HEIKIN-ASHI");

        // The client slices by index, so rows must stay 1:1 with the visible quotes.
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
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("SMA-ANALYSIS?lookbackPeriods=14");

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
        List<Bar> sampleQuotes = GenerateSampleQuotes(150);
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(sampleQuotes);

        ApiResponse result = await Get("SMA-ANALYSIS?lookbackPeriods=0");

        Assert.Equal(400, result.Status);
    }

    [Theory]
    [InlineData("SMA-MAD", "mad")]
    [InlineData("SMA-MAPE", "mape")]
    [InlineData("SMA-MSE", "mse")]
    public void SmaAnalysisListings_ExposeOneMetricEach(string uiid, string dataName)
    {
        // The metrics have incompatible units, so each listing charts one on its own pane.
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
        // Monthly pivots are flat within a month, so the client draws a segment per month.
        Models.IndicatorListing listing = Metadata
            .IndicatorListing("https://localhost")
            .Single(static l => l.Uiid == "PIVOT-POINTS");

        // Assert.All passes on an empty list.
        Assert.Equal(7, listing.Results.Count);
        Assert.All(listing.Results, static r => {
            Assert.True(r.Segmented);
            Assert.Equal("step", r.SegmentMode);
        });
    }

    [Fact]
    public void RollingPivotsListing_LeavesLevelsContinuous()
    {
        Models.IndicatorListing listing = Metadata
            .IndicatorListing("https://localhost")
            .Single(static l => l.Uiid == "ROLLING-PIVOTS");

        Assert.Equal(7, listing.Results.Count);
        Assert.All(listing.Results, static r => Assert.False(r.Segmented));
    }

    [Fact]
    public void StandardDeviationChannelsListing_MarksAllResultsSlopeSegmented()
    {
        Models.IndicatorListing listing = Metadata
            .IndicatorListing("https://localhost")
            .Single(static l => l.Uiid == "STDEV-CH");

        Assert.Equal(3, listing.Results.Count);
        Assert.All(listing.Results, static r => {
            Assert.True(r.Segmented);
            Assert.Equal("slope", r.SegmentMode);
        });
    }

    [Theory]
    [InlineData("CORRELATION")]
    [InlineData("PRS")]
    [InlineData("BETA")]
    public async Task BenchmarkIndicators_RequestTheBenchmarkSeries(string indicator)
    {
        // The indicators require matching timestamps.
        SetupBenchmarkQuotes(
            GenerateSampleQuotes(60, BenchmarkStart),
            GenerateSampleQuotes(60, BenchmarkStart));

        ApiResponse result = indicator switch {
            "CORRELATION" => await Get("CORRELATION?lookbackPeriods=20"),
            "PRS" => await Get("PRS?lookbackPeriods=20"),
            _ => await Get("BETA?lookbackPeriods=20&type=Standard")
        };

        Assert.Equal(200, result.Status);
        _quoteServiceMock.Verify(
            static q => q.GetQuotes("SPY", It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task GetCorrelation_WithDistinctBenchmark_DoesNotReturnPerfectCorrelation()
    {
        // A series correlated with itself is exactly 1.0, which is what reusing the default feed as the
        // benchmark would return without any error.
        SetupBenchmarkQuotes(
            GenerateSampleQuotes(60, BenchmarkStart),
            GenerateDivergentQuotes(60, BenchmarkStart));

        ApiResponse result = await Get("CORRELATION?lookbackPeriods=20");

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
        // Identical series have zero relative strength at every point.
        SetupBenchmarkQuotes(
            GenerateSampleQuotes(60, BenchmarkStart),
            GenerateDivergentQuotes(60, BenchmarkStart));

        ApiResponse result = await Get("PRS?lookbackPeriods=20");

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
        // Beta against itself is exactly 1.0.
        SetupBenchmarkQuotes(
            GenerateSampleQuotes(60, BenchmarkStart),
            GenerateDivergentQuotes(60, BenchmarkStart));

        ApiResponse result = await Get("BETA?lookbackPeriods=20&type=Standard");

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

    [Theory]
    [InlineData("CORRELATION")]
    [InlineData("PRS")]
    [InlineData("BETA")]
    public async Task BenchmarkIndicators_WithNoBenchmarkQuotes_ReturnServiceUnavailable(
        string indicator)
    {
        SetupBenchmarkQuotes(GenerateSampleQuotes(60, BenchmarkStart), []);

        ApiResponse result = indicator switch {
            "CORRELATION" => await Get("CORRELATION?lookbackPeriods=20"),
            "PRS" => await Get("PRS?lookbackPeriods=20"),
            _ => await Get("BETA?lookbackPeriods=20&type=Standard")
        };

        // 503 rather than 400: the data is missing, and the request is not malformed.
        Assert.Equal(503, result.Status);
    }

    [Theory]
    [InlineData("CORRELATION")]
    [InlineData("PRS")]
    [InlineData("BETA")]
    public async Task BenchmarkIndicators_WithInvalidLookback_ReturnBadRequest(string indicator)
    {
        SetupBenchmarkQuotes(
            GenerateSampleQuotes(60, BenchmarkStart),
            GenerateDivergentQuotes(60, BenchmarkStart));

        ApiResponse result = indicator switch {
            "CORRELATION" => await Get("CORRELATION?lookbackPeriods=0"),
            "PRS" => await Get("PRS?lookbackPeriods=0"),
            _ => await Get("BETA?lookbackPeriods=0&type=Standard")
        };

        Assert.Equal(400, result.Status);
    }

    private void SetupBenchmarkQuotes(IReadOnlyList<Bar> evaluated, IReadOnlyList<Bar> benchmark)
    {
        _quoteServiceMock
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(evaluated);

        _quoteServiceMock
            .Setup(static q => q.GetQuotes("SPY", It.IsAny<CancellationToken>()))
            .ReturnsAsync(benchmark);
    }

    // Fixed, because the comparison indicators reject misaligned timestamps.
    private static readonly DateTime BenchmarkStart = new(2024, 1, 2, 0, 0, 0, DateTimeKind.Utc);

    // Rises and falls, so it does not correlate perfectly with GenerateSampleQuotes' steady climb.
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
