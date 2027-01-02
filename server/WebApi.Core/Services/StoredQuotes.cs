using System.Text.Json;

namespace WebApi.Services;

/// <summary>The stored datasets the host has read, with the bundled backup in place of a missing default symbol.</summary>
internal sealed class StoredQuotes : IQuoteService
{
    private const string defaultSymbol = "QQQ";

    private readonly Dictionary<string, IReadOnlyList<Bar>> stored = [];

    /// <summary>Replaces a symbol's dataset. An empty or unreadable one leaves the symbol without quotes.</summary>
    internal void Set(string symbol, string json)
    {
        _ = stored.Remove(symbol);

        if (json.Length > 0 && JsonSerializer.Deserialize(json, IndicatorJsonContext.Default.IReadOnlyListBar) is { Count: > 0 } bars)
        {
            stored[symbol] = [.. bars.OrderBy(static bar => bar.Timestamp)];
        }
    }

    public Task<IEnumerable<Bar>> GetQuotes(CancellationToken ct) => GetQuotes(defaultSymbol, ct);

    // The backup is one security's history. Served for a second symbol, it would compare a series
    // with itself: a perfect correlation and a beta of exactly 1, with nothing to show it is unreal.
    public Task<IEnumerable<Bar>> GetQuotes(string symbol, CancellationToken ct)
        => ct.IsCancellationRequested ? Task.FromCanceled<IEnumerable<Bar>>(ct) : Task.FromResult<IEnumerable<Bar>>(
            stored.TryGetValue(symbol, out IReadOnlyList<Bar>? bars) ? bars
            : symbol == defaultSymbol ? QuoteBackup.BackupQuotes
            : []);
}
