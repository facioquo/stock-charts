using System.Runtime.InteropServices.JavaScript;
using System.Text;
using System.Text.Json;
using FacioQuo.Stock.Indicators;
using WebApi.Services;

namespace WebApi.Wasm;

internal static partial class Program
{
    private static readonly StoredQuotes quotes = new();
    private static readonly ChartsApi api = new(quotes);

    private static void Main()
    {
        // The Worker calls the exports below; the runtime needs an entry point to start.
    }

    /// <summary>Takes a stored dataset, or clears it when <paramref name="json"/> is empty.</summary>
    [JSExport]
    internal static void SetQuotes(string symbol, string json) => quotes.Set(symbol, json);

    /// <summary>
    /// A line of status, content type, failover flag, and newest bar, then the body; empty when
    /// the API does not serve the path.
    /// </summary>
    [JSExport]
    internal static string Answer(string path, string query, string baseUrl)
    {
        // Every quote is already in memory, so the task has completed.
        ApiResponse? response = api.Answer(path, query, baseUrl, default).GetAwaiter().GetResult();

        return response is null
            ? string.Empty
            : $"{response.Status}|{response.ContentType}|{response.FromFailover}|{response.QuotesAsOf}\n{Encoding.UTF8.GetString(response.Body.Span)}";
    }

    private sealed class StoredQuotes : IQuoteService
    {
        private readonly Dictionary<string, IReadOnlyList<Bar>> stored = [];

        internal void Set(string symbol, string json)
        {
            _ = stored.Remove(symbol);

            if (json.Length > 0 && JsonSerializer.Deserialize(json, QuoteJson.Default.ListBar) is { Count: > 0 } bars)
            {
                stored[symbol] = [.. bars.OrderBy(static bar => bar.Timestamp)];
            }
        }

        public Task<IEnumerable<Bar>> GetQuotes(CancellationToken ct) => GetQuotes("QQQ", ct);

        public Task<IEnumerable<Bar>> GetQuotes(string symbol, CancellationToken ct)
            => Task.FromResult<IEnumerable<Bar>>(
                stored.TryGetValue(symbol, out IReadOnlyList<Bar>? bars) ? bars
                : symbol == "QQQ" ? QuoteBackup.BackupQuotes
                : []);
    }
}
