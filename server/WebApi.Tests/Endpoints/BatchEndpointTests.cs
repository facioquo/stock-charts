using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.OutputCaching;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Moq;

namespace WebApi.Tests.Endpoints;

/// <summary>
/// Tests for <c>GET /indicators/batch</c>: every selection's rows in one call.
/// </summary>
public class BatchEndpointTests
{
    private readonly Mock<IQuoteService> _quoteService = new();

    public BatchEndpointTests()
    {
        _quoteService
                .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
                .ReturnsAsync(Quotes(120));
    }

    private Task<ApiResponse> Get(string url) => ApiHost.Get(_quoteService.Object, url);

    /// <summary>Runs the batch with each value as a repeated <c>s</c> query key, as the wire carries it.</summary>
    private Task<ApiResponse> Batch(string[] selections)
        => Get("indicators/batch" + QueryString.Create(
            selections.Select(static value => new KeyValuePair<string, string?>("s", value))));

    private static List<Bar> Quotes(int count)
        => [.. Enumerable.Range(0, count)
            .Select(static i => new Bar(
                new DateTime(2024, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddDays(i),
                100m + i, 102m + i, 99m + i, 101m + i, 1_000_000 + i))];

    private static List<JsonElement> Items(ApiResponse response) => ApiHost.Rows<JsonElement>(response);

    /// <summary>One batch item's rows, as the JSON the client reads.</summary>
    private static string Rows(ApiResponse response, int index)
        => Items(response)[index].GetProperty("data").GetRawText();

    private static List<int> Statuses(ApiResponse response)
        => [.. Items(response).Select(static item => item.GetProperty("status").GetInt32())];

    [Fact]
    public async Task Batch_ReturnsEverySelectionInRequestOrder()
    {
        ApiResponse result = await Batch(
            ["ADX?lookbackPeriods=14", "BB?lookbackPeriods=20&standardDeviations=2", "ADL"]);

        Assert.Equal(200, result.Status);
        Assert.Equal([200, 200, 200], Statuses(result));
    }

    [Fact]
    public async Task Batch_EchoesEachSelectionOutOfAlphabeticalOrder()
    {
        string[] selections = ["SLOPE?lookbackPeriods=50", "ADX?lookbackPeriods=14", "RSI?lookbackPeriods=5", "ADX?lookbackPeriods=14"];
        List<JsonElement> items = Items(await Batch(selections));

        Assert.Equal(selections, items.Select(static item => item.GetProperty("selection").GetString()));
        Assert.True(items[0].GetProperty("data")[0].TryGetProperty("slope", out _));
        Assert.True(items[1].GetProperty("data")[0].TryGetProperty("adx", out _));
        Assert.True(items[2].GetProperty("data")[0].TryGetProperty("rsi", out _));
    }

    [Fact]
    public async Task Batch_OptsOutOfTheOutputCache()
    {
        WebApplicationBuilder builder = WebApplication.CreateSlimBuilder();
        builder.Services.AddSingleton(new ChartsApi(_quoteService.Object, TimeSpan.Zero, static (_, _) => { }));
        await using WebApplication app = builder.Build();
        app.MapCharts();

        Dictionary<string, bool> cached = ((IEndpointRouteBuilder)app).DataSources
            .SelectMany(static source => source.Endpoints)
            .OfType<RouteEndpoint>()
            .ToDictionary(
                static endpoint => endpoint.RoutePattern.RawText!,
                static endpoint => endpoint.Metadata.GetMetadata<IOutputCachePolicy>() is not null);

        Assert.False(cached["/indicators/batch"]);
        Assert.True(cached["/quotes"]);
        Assert.True(cached["/EMA"]);
    }

    [Fact]
    public async Task Batch_RowsMatchTheSingleIndicatorCall()
    {
        ApiResponse single = await Get("ADX?lookbackPeriods=14");
        ApiResponse batch = await Batch(["ADX?lookbackPeriods=14"]);

        Assert.Equal(200, batch.Status);
        Assert.Equal(Encoding.UTF8.GetString(single.Body.Span), Rows(batch, 0));
    }

    [Fact]
    public async Task Batch_MatchesRouteNamesAndParametersCaseInsensitively()
    {
        ApiResponse result = await Batch(["adx?LOOKBACKPERIODS=14"]);

        Assert.Equal(200, result.Status);
    }

    [Fact]
    public async Task Batch_SetsSharedCacheHeadersWhenEverySelectionSucceeds()
    {
        ApiResponse result = await Batch(["ADX?lookbackPeriods=14", "ADL"]);

        Assert.Contains("public", result.Headers["Cache-Control"]);
        Assert.Equal("Origin", result.Headers["Vary"]);
    }

    [Fact]
    public async Task Batch_FromFailover_IsNotStored()
    {
        _quoteService
            .Setup(static q => q.GetQuotes(It.IsAny<CancellationToken>()))
            .ReturnsAsync(QuoteBackup.BackupQuotes);

        ApiResponse result = await Batch(["ADX?lookbackPeriods=14", "ADL"]);

        Assert.Equal(200, result.Status);
        Assert.Equal("no-store", result.Headers["Cache-Control"]);
    }

    [Fact]
    public async Task Batch_ReportsEachFailureAndReturnsMultiStatusWithoutCaching()
    {
        ApiResponse result = await Batch(
            ["ADX?lookbackPeriods=14", "NOPE", "ADX", "ADX?lookbackPeriods=abc", "ADX?lookbackPeriods=0"]);

        Assert.Equal(207, result.Status);
        Assert.Equal([200, 404, 400, 400, 400], Statuses(result));
        Assert.False(result.Headers.ContainsKey("Cache-Control"));
    }

    [Fact]
    public async Task Batch_RejectsAnEmptyRequest()
    {
        Assert.Equal(400, (await Get("indicators/batch")).Status);
        Assert.Equal(400, (await Get("indicators/batch?lookbackPeriods=14")).Status);
    }

    [Fact]
    public async Task Batch_RejectsMoreSelectionsThanTheCap()
    {
        string[] tooMany = [.. Enumerable.Repeat("ADL", 21)];

        Assert.Equal(400, (await Batch(tooMany)).Status);
        Assert.Equal(200, (await Batch([.. tooMany.Take(20)])).Status);
    }

    [Fact]
    public async Task Batch_DoesNotRunNonIndicatorRoutes()
    {
        ApiResponse result = await Batch(
            ["quotes", "indicators", "indicators/batch"]);

        Assert.Equal(207, result.Status);
        Assert.Equal([404, 404, 404], Statuses(result));
    }

    [Fact]
    public async Task Batch_BindsEnumParametersByName()
    {
        _quoteService
            .Setup(static q => q.GetQuotes(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Quotes(120));

        ApiResponse result = await Batch(
            ["BETA?lookbackPeriods=14&type=Up", "BETA?lookbackPeriods=14&type=Sideways", "BETA?lookbackPeriods=14&type=up"]);

        Assert.Equal(207, result.Status);
        Assert.Equal([200, 400, 200], Statuses(result));
    }

    [Fact]
    public async Task Batch_RejectsAnUndefinedEnumNumberAndAnOverflowingNumber()
    {
        _quoteService
            .Setup(static q => q.GetQuotes(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Quotes(120));

        // "99" parses as an enum but names no member; the second overflows int.
        ApiResponse result = await Batch(
            ["BETA?lookbackPeriods=14&type=99", "ADX?lookbackPeriods=99999999999", "ADL"]);

        Assert.Equal(207, result.Status);
        Assert.Equal([400, 400, 200], Statuses(result));
    }

    [Fact]
    public async Task Batch_AnItemThatThrowsDoesNotDiscardItsNeighbours()
    {
        // A jaw offset of int.MaxValue overflows inside the indicator.
        ApiResponse result = await Batch(
            ["ADL", "ALLIGATOR?jawPeriods=13&jawOffset=2147483647&teethPeriods=8&teethOffset=5&lipsPeriods=5&lipsOffset=3", "ADX?lookbackPeriods=14"]);

        Assert.Equal(207, result.Status);
        Assert.Equal([200, 500, 200], Statuses(result));
    }

    [Fact]
    public async Task Batch_ReportsAThrowingSelectionWithoutItsControlCharacters()
    {
        List<string> failed = [];

        _ = await ApiHost.Get(
            _quoteService.Object,
            "indicators/batch?s=ALLIGATOR%3FjawPeriods%3D13%26jawOffset%3D2147483647%26teethPeriods%3D8%26teethOffset%3D5%26lipsPeriods%3D5%26lipsOffset%3D3%26x%3D%0D%0Aforged",
            onSelectionFailed: (selection, _) => failed.Add(selection));

        Assert.EndsWith("&x=forged", Assert.Single(failed));
    }

    [Fact]
    public async Task Batch_BindsARepeatedParameterToItsFirstValue()
    {
        ApiResponse single = await Get("ADX?lookbackPeriods=14");
        ApiResponse batch = await Batch(["ADX?lookbackPeriods=14&lookbackPeriods=20"]);

        Assert.Equal(200, batch.Status);
        Assert.Equal(Encoding.UTF8.GetString(single.Body.Span), Rows(batch, 0));
    }

    [Fact]
    public async Task Batch_BindsAMissingParameterToItsDefaultLikeASingleCall()
    {
        ApiResponse single = await Get("ADX");
        ApiResponse result = await Batch(["ADX"]);

        Assert.Equal(207, result.Status);
        Assert.Equal(400, single.Status);
        Assert.Equal([single.Status], Statuses(result));
    }

    [Fact]
    public async Task Batch_ComputesIdenticalSelectionsOnceAndAnswersEveryPosition()
    {
        ApiResponse result = await Batch(
            ["ADX?lookbackPeriods=14", "adx?LOOKBACKPERIODS=14", "ADL", "ADX?lookbackPeriods=14"]);

        Assert.Equal([200, 200, 200, 200], Statuses(result));
        Assert.Equal(Rows(result, 0), Rows(result, 1));
        Assert.Equal(Rows(result, 0), Rows(result, 3));
        Assert.NotEqual(Rows(result, 0), Rows(result, 2));
        _quoteService.Verify(static q => q.GetQuotes(It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Fact]
    public async Task Batch_SerializesTheDocumentedWireShape()
    {
        List<JsonElement> items = Items(await Batch(
            ["ADL", "ALLIGATOR?jawPeriods=13&jawOffset=2147483647&teethPeriods=8&teethOffset=5&lipsPeriods=5&lipsOffset=3", "NOPE"]));

        Assert.Equal(200, items[0].GetProperty("status").GetInt32());
        Assert.Equal(JsonValueKind.Array, items[0].GetProperty("data").ValueKind);
        Assert.False(items[0].TryGetProperty("error", out _));

        // A 500 names no exception detail.
        Assert.Equal(500, items[1].GetProperty("status").GetInt32());
        Assert.Equal("The indicator could not be calculated.", items[1].GetProperty("error").GetString());
        Assert.False(items[1].TryGetProperty("data", out _));

        Assert.Equal(404, items[2].GetProperty("status").GetInt32());
    }

    [Fact]
    public async Task Batch_IgnoresIndexedSelectionKeys()
    {
        ApiResponse result = await Get("indicators/batch?s[0]=ADL&s[1]=ADX%3FlookbackPeriods%3D14");

        Assert.Equal(400, result.Status);
    }

    [Fact]
    public async Task Batch_ReadsTheSelectionKeyCaseInsensitively() => Assert.Equal([200, 200], Statuses(await Get("indicators/batch?S=ADL&s=ADL")));

    [Fact]
    public void Batch_RunsExactlyTheCatalogsIndicatorRoutes()
    {
        string[] advertised = [.. Metadata.IndicatorListing(string.Empty)
            .Select(static listing => listing.Endpoint.Trim('/'))
            .Distinct(StringComparer.OrdinalIgnoreCase)];

        string[] actions = [.. IndicatorRoutes.All.Keys];

        Assert.Empty(advertised.Except(actions, StringComparer.OrdinalIgnoreCase));
        Assert.Empty(actions.Except(advertised, StringComparer.OrdinalIgnoreCase));
    }

    [Fact]
    public void Batch_CapMatchesTheSharedContract()
    {
        using JsonDocument contract = JsonDocument.Parse(
            File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "batch.contract.json")));

        Assert.Equal(ChartsApi.MaxBatchSelections, contract.RootElement.GetProperty("maxSelections").GetInt32());
    }
}
