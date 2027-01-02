using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text;
using System.Text.Json;
using FacioQuo.Stock.Indicators;
using WebApi.Services;

namespace WebApi.Wasm;

[SupportedOSPlatform("browser")]
internal static partial class Program
{
    private static readonly StoredQuotes quotes = new();

    // The same window server/WebApi/appsettings.json sets for the ASP.NET Core host.
    private static readonly ChartsApi api = new(
        quotes,
        TimeSpan.FromMinutes(15),
        static (selection, exception) => Console.Error.WriteLine($"Batch selection {selection} failed: {exception}"));

    private static void Main()
    {
        // The Worker calls the exports below; the runtime needs an entry point to start.
    }

    /// <summary>Takes a stored dataset. An empty or unreadable one leaves the symbol without quotes.</summary>
    [JSExport]
    internal static void SetQuotes(string symbol, string json)
    {
        try
        {
            quotes.Set(symbol, json);
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            Console.Error.WriteLine($"Quote dataset for {symbol} is unreadable: {ex}");
        }
    }

    /// <summary>
    /// The status, the headers, and the body, laid out as an HTTP response; empty when the API
    /// does not serve the path.
    /// </summary>
    [JSExport]
    internal static string Answer(string path, string query, string baseUrl)
    {
        ApiResponse? response;

        try
        {
            // Every quote is already in memory, so the task has completed.
            response = api.Answer(path, query, baseUrl, CancellationToken.None).GetAwaiter().GetResult();
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            Console.Error.WriteLine($"{path}{query} failed: {ex}");
            return "500\n\n";
        }

        return response is null
            ? string.Empty
            : $"{response.Status}\n{string.Concat(response.Headers.Select(static header => $"{header.Key}: {header.Value}\n"))}\n"
                + Encoding.UTF8.GetString(response.Body.Span);
    }

    private sealed class StoredQuotes : IQuoteService
    {
        private readonly Dictionary<string, IReadOnlyList<Bar>> stored = [];

        internal void Set(string symbol, string json)
        {
            _ = stored.Remove(symbol);

            if (json.Length > 0 && JsonSerializer.Deserialize(json, IndicatorJsonContext.Default.IReadOnlyListBar) is { Count: > 0 } bars)
            {
                stored[symbol] = [.. bars.OrderBy(static bar => bar.Timestamp)];
            }
        }

        public Task<IEnumerable<Bar>> GetQuotes(CancellationToken ct) => GetQuotes("QQQ", ct);

        public Task<IEnumerable<Bar>> GetQuotes(string symbol, CancellationToken ct)
            => ct.IsCancellationRequested ? Task.FromCanceled<IEnumerable<Bar>>(ct) : Task.FromResult<IEnumerable<Bar>>(
                stored.TryGetValue(symbol, out IReadOnlyList<Bar>? bars) ? bars
                : symbol == "QQQ" ? QuoteBackup.BackupQuotes
                : []);
    }
}
