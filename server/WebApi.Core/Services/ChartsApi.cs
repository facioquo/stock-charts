using System.Buffers;
using System.Globalization;
using System.Text;
using System.Text.Json;

namespace WebApi.Services;

/// <summary>
/// Answers every data route, the same way in the ASP.NET Core host and in the edge Worker.
/// </summary>
/// <param name="quoteFeed">Supplies the quotes each calculation reads.</param>
internal sealed class ChartsApi(IQuoteService quoteFeed)
{
    /// <summary>Most selections one batch may carry; asserted against <c>batch.contract.json</c>.</summary>
    internal const int MaxBatchSelections = 20;

    // Fixed rather than a request parameter: the quote refresh maintains only the default symbol
    // and this one, so a caller-supplied symbol would have no data behind it.
    private const string benchmarkSymbol = "SPY";

    /// <summary>Answers a route, or returns <c>null</c> when the API does not serve it.</summary>
    /// <param name="path">The decoded request path.</param>
    /// <param name="queryString">The raw query string.</param>
    /// <param name="baseUrl">The public origin the catalog's endpoint URLs start with.</param>
    /// <param name="ct">Cancellation token.</param>
    internal async Task<ApiResponse?> Answer(string path, string queryString, string baseUrl, CancellationToken ct)
    {
        string route = path.Trim('/');

        return route.ToUpperInvariant() switch {
            "QUOTES" => await Quotes(ct),
            "INDICATORS" => Json(200, writer => JsonSerializer.Serialize(
                writer, [.. Metadata.IndicatorListing(baseUrl)], ApiJson.Web.ListIndicatorListing)),
            "INDICATORS/BATCH" => await Batch(queryString, ct),
            _ => IndicatorRoutes.All.TryGetValue(route, out IndicatorRoute? indicator)
                ? await Single(indicator, queryString, ct)
                : null
        };
    }

    private async Task<ApiResponse> Quotes(CancellationToken ct)
    {
        IEnumerable<Bar> quotes = await quoteFeed.GetQuotes(ct);
        List<Bar> served = [.. quotes.TakeLast(IndicatorRoutes.LimitLast)];

        return Json(200, writer => JsonSerializer.Serialize(writer, served, ApiJson.Web.ListBar)) with {
            FromFailover = QuoteBackup.IsBackup(quotes),
            QuotesAsOf = served.Count == 0 ? null : FormatUtc(served.Max(static q => q.Timestamp))
        };
    }

    private async Task<ApiResponse> Single(IndicatorRoute indicator, string queryString, CancellationToken ct)
    {
        Outcome outcome = await Run(indicator, queryString, ct);

        return (outcome.Rows is null
            ? new ApiResponse(outcome.Status, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes(outcome.Error ?? string.Empty))
            : Json(outcome.Status, writer => WriteRows(writer, outcome.Rows))) with { FromFailover = outcome.FromFailover };
    }

    /// <summary>
    /// Every requested selection's rows in one call, in request order, each item echoing the
    /// <c>s</c> value it answers.
    /// </summary>
    /// <remarks>
    /// Each <c>s</c> value is an indicator route and its query, for example
    /// <c>s=ADX?lookbackPeriods=14&amp;s=BB?lookbackPeriods=20&amp;standardDeviations=2</c>
    /// (URL-encoded). The response is 200 only when every selection succeeded;
    /// otherwise 207, so a partial result is never cached as the answer.
    /// </remarks>
    private async Task<ApiResponse> Batch(string queryString, CancellationToken ct)
    {
        // The key `s` alone, as the edge Worker counts it: s[0] is not a selection.
        string[] selections = [.. ParseQuery(queryString)
            .Where(static pair => pair.Key.Equals("s", StringComparison.OrdinalIgnoreCase))
            .Select(static pair => pair.Value)];

        if (selections.Length is 0 or > MaxBatchSelections)
        {
            return new ApiResponse(400, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes(selections.Length == 0
                ? "Provide at least one selection as s=<indicator>?<parameters>."
                : $"At most {MaxBatchSelections} selections per request."));
        }

        // Identical selections are computed once.
        Dictionary<string, Outcome> computed = new(StringComparer.OrdinalIgnoreCase);

        foreach (string selection in selections.Where(selection => !computed.ContainsKey(selection)))
        {
            computed[selection] = await RunSelection(selection, ct);
        }

        int status = computed.Values.All(static outcome => outcome.Status == 200) ? 200 : 207;

        return Json(status, writer => {
            writer.WriteStartArray();

            foreach (string selection in selections)
            {
                Outcome outcome = computed[selection];
                writer.WriteStartObject();
                writer.WriteNumber("status", outcome.Status);

                if (outcome.Rows is not null)
                {
                    writer.WritePropertyName("data");
                    WriteRows(writer, outcome.Rows);
                }

                if (outcome.Error is not null)
                {
                    writer.WriteString("error", outcome.Error);
                }

                writer.WriteString("selection", selection);
                writer.WriteEndObject();
            }

            writer.WriteEndArray();
        }) with { FromFailover = computed.Values.Any(static outcome => outcome.FromFailover) };
    }

    private async Task<Outcome> RunSelection(string selection, CancellationToken ct)
    {
        int split = selection.IndexOf('?', StringComparison.Ordinal);
        string name = (split < 0 ? selection : selection[..split]).Trim('/');

        if (!IndicatorRoutes.All.TryGetValue(name, out IndicatorRoute? indicator))
        {
            return new Outcome(404, null, $"Unknown indicator '{name}'.");
        }

        try
        {
            return await Run(indicator, split < 0 ? string.Empty : selection[split..], ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // One selection's failure must not discard its valid neighbours.
            Console.Error.WriteLine($"Batch selection '{selection}' failed: {ex}");
            return new Outcome(500, null, "The indicator could not be calculated.");
        }
    }

    private async Task<Outcome> Run(IndicatorRoute indicator, string queryString, CancellationToken ct)
    {
        // A repeated parameter takes its first value.
        Dictionary<string, string> query = new(StringComparer.OrdinalIgnoreCase);

        foreach ((string key, string value) in ParseQuery(queryString))
        {
            _ = query.TryAdd(key, value);
        }

        if (!indicator.TryBind(query, out object?[] arguments, out string? error))
        {
            return new Outcome(400, null, error);
        }

        IEnumerable<Bar> quotes = await quoteFeed.GetQuotes(ct);
        bool failover = QuoteBackup.IsBackup(quotes);
        List<Bar>? market = null;

        if (indicator.TakesMarket)
        {
            market = [.. await quoteFeed.GetQuotes(benchmarkSymbol, ct)];

            // 503 rather than 400 because the data is missing, not the request malformed, and
            // because both chart clients degrade to their stale cache on a 5xx.
            if (market.Count == 0)
            {
                return new Outcome(503, null, $"Quotes for the {benchmarkSymbol} benchmark are unavailable.") { FromFailover = failover };
            }
        }

        try
        {
            object[] rows = [.. indicator.Calculate([.. quotes], market, arguments).TakeLast(IndicatorRoutes.LimitLast)];
            return new Outcome(200, rows, null) { FromFailover = failover };
        }
        catch (ArgumentOutOfRangeException rex)
        {
            return new Outcome(400, null, rex.Message) { FromFailover = failover };
        }
    }

    private static IEnumerable<KeyValuePair<string, string>> ParseQuery(string queryString)
    {
        foreach (string pair in queryString.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            int split = pair.IndexOf('=', StringComparison.Ordinal);
            yield return split < 0 ? new(Decode(pair), string.Empty) : new(Decode(pair[..split]), Decode(pair[(split + 1)..]));
        }

        static string Decode(string text) => Uri.UnescapeDataString(text.Replace('+', ' '));
    }

    private static ApiResponse Json(int status, Action<Utf8JsonWriter> write)
    {
        ArrayBufferWriter<byte> buffer = new();

        using (Utf8JsonWriter writer = new(buffer, new JsonWriterOptions { Encoder = ApiJson.Web.Options.Encoder }))
        {
            write(writer);
        }

        return new ApiResponse(status, "application/json; charset=utf-8", buffer.WrittenMemory);
    }

    private static void WriteRows(Utf8JsonWriter writer, object[] rows)
    {
        writer.WriteStartArray();

        foreach (object row in rows)
        {
            JsonSerializer.Serialize(writer, row, row.GetType(), ApiJson.Web);
        }

        writer.WriteEndArray();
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

    private sealed record Outcome(int Status, object[]? Rows, string? Error)
    {
        internal bool FromFailover { get; init; }
    }
}
