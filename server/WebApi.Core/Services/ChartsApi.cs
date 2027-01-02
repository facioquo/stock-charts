using System.Buffers;
using System.Globalization;
using System.Text;
using System.Text.Json;

namespace WebApi.Services;

/// <summary>
/// Answers every data route of the API.
/// </summary>
/// <param name="quoteFeed">Supplies the quotes each calculation reads.</param>
/// <param name="onSelectionFailed">Logs a batch selection that threw, which the answer reports without detail.</param>
public sealed class ChartsApi(IQuoteService quoteFeed, Action<string, Exception> onSelectionFailed)
{
    /// <summary>
    /// The newest bar a <c>quotes</c> answer carries, so a client or operator can tell a
    /// stalled dataset from a current one without parsing the body.
    /// </summary>
    public static readonly string QuotesAsOfHeader = "X-Quotes-As-Of";

    /// <summary>Most selections one batch may carry; asserted against <c>batch.contract.json</c>.</summary>
    public static readonly int MaxBatchSelections = 20;

    // How long the edge Worker and a browser may keep an answer.
    private static readonly TimeSpan cacheDuration = TimeSpan.FromMinutes(15);

    private const string json = "application/json; charset=utf-8";
    private const string text = "text/plain; charset=utf-8";

    // Fixed rather than a request parameter: the quote refresh maintains only the default symbol
    // and this one, so a caller-supplied symbol would have no data behind it.
    private const string benchmarkSymbol = "SPY";

    /// <summary>Answers a route, or returns <c>null</c> when the API does not serve it.</summary>
    /// <param name="path">The decoded request path.</param>
    /// <param name="queryString">The raw query string.</param>
    /// <param name="baseUrl">The public origin the catalog's endpoint URLs start with.</param>
    /// <param name="ct">Cancellation token.</param>
    public async Task<ApiResponse?> Answer(string path, string queryString, string baseUrl, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(path);
        ArgumentNullException.ThrowIfNull(queryString);
        string route = path.Trim('/');

        return route.ToUpperInvariant() switch {
            "QUOTES" => await Quotes(ct),
            "INDICATORS" => Catalog(baseUrl),
            "INDICATORS/BATCH" => await Batch(queryString, ct),
            _ => IndicatorRoutes.All.TryGetValue(route, out IndicatorRoute? indicator)
                ? await Single(indicator, queryString, ct)
                : null
        };
    }

    private async Task<ApiResponse> Quotes(CancellationToken ct)
    {
        IEnumerable<Bar> quotes = await quoteFeed.GetQuotes(ct);
        IReadOnlyList<Bar> served = [.. quotes.TakeLast(IndicatorRoutes.LimitLast)];

        Dictionary<string, string> headers = Cached(QuoteBackup.IsBackup(quotes));

        if (served.Count > 0)
        {
            headers[QuotesAsOfHeader] = FormatUtc(served.Max(static q => q.Timestamp));
        }

        return Json(200, headers, writer => JsonSerializer.Serialize(writer, served, ApiJson.Web.GetTypeInfo<IReadOnlyList<Bar>>()));
    }

    private static ApiResponse Catalog(string baseUrl)
    {
        Dictionary<string, string> headers = Cached(fromFailover: false);
        headers["ETag"] = "YYYY.MM.DD"; // replaced in build deployment
        headers["Last-Modified"] = DateTime.UtcNow.ToString("R", CultureInfo.InvariantCulture);

        return Json(200, headers, writer => JsonSerializer.Serialize(
            writer, [.. Metadata.IndicatorListing(baseUrl)], ApiJson.Web.GetTypeInfo<List<IndicatorListing>>()));
    }

    private async Task<ApiResponse> Single(IndicatorRoute indicator, string queryString, CancellationToken ct)
    {
        Outcome outcome = await Run(indicator, queryString, ct);

        return outcome.Rows is null
            ? Text(outcome.Status, outcome.Error ?? string.Empty)
            : Json(outcome.Status, Cached(outcome.FromFailover), writer => WriteRows(writer, outcome.Rows));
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

        if (selections.Length == 0 || selections.Length > MaxBatchSelections)
        {
            return Text(400, selections.Length == 0
                ? "Provide at least one selection as s=<indicator>?<parameters>."
                : $"At most {MaxBatchSelections} selections per request.");
        }

        // Identical selections are computed once.
        Dictionary<string, Outcome> computed = new(StringComparer.OrdinalIgnoreCase);

        foreach (string selection in selections.Where(selection => !computed.ContainsKey(selection)))
        {
            computed[selection] = await RunSelection(selection, ct);
        }

        bool complete = computed.Values.All(static outcome => outcome.Status == 200);
        bool fromFailover = computed.Values.Any(static outcome => outcome.FromFailover);

        return Json(complete ? 200 : 207, complete ? Cached(fromFailover) : [], writer => {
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
        });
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
            // Control characters would let a caller forge log lines.
            onSelectionFailed(string.Concat(selection.Where(static c => !char.IsControl(c))), ex);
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

        static string Decode(string text)
        {
            return Uri.UnescapeDataString(text.Replace('+', ' '));
        }
    }

    /// <summary>
    /// The caching headers of a successful answer. One computed from the failover dataset is
    /// <c>no-store</c>: it stands in for data the API could not read, and the edge Worker's
    /// shared tier would otherwise keep serving it while the stored quotes stay unchanged.
    /// </summary>
    /// <remarks>
    /// <c>Vary: Origin</c> is required because the edge Worker adds a per-origin
    /// <c>Access-Control-Allow-Origin</c>. Without it, a cache keyed by URL alone serves one
    /// site's copy to a sibling site, which then fails the browser's CORS check
    /// (facioquo/stock-charts#517).
    /// </remarks>
    /// <param name="fromFailover">Whether any quotes behind the answer are the failover dataset.</param>
    private static Dictionary<string, string> Cached(bool fromFailover)
        => fromFailover
            ? new() { ["Cache-Control"] = "no-store" }
            : new() {
                ["Cache-Control"] = $"public, max-age={(int)cacheDuration.TotalSeconds}",
                ["Vary"] = "Origin"
            };

    private static ApiResponse Text(int status, string message)
        => new(status, Encoding.UTF8.GetBytes(message), new Dictionary<string, string> { ["Content-Type"] = text });

    private static ApiResponse Json(int status, Dictionary<string, string> headers, Action<Utf8JsonWriter> write)
    {
        ArrayBufferWriter<byte> buffer = new();

        using (Utf8JsonWriter writer = new(buffer, new JsonWriterOptions { Encoder = ApiJson.Web.Encoder }))
        {
            write(writer);
        }

        headers["Content-Type"] = json;
        return new ApiResponse(status, buffer.WrittenMemory, headers);
    }

    private static void WriteRows(Utf8JsonWriter writer, object[] rows)
    {
        writer.WriteStartArray();

        foreach (object row in rows)
        {
            JsonSerializer.Serialize(writer, row, ApiJson.Web.GetTypeInfo(row.GetType()));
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
