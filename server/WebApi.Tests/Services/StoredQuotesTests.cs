using System.Text.Json;

namespace WebApi.Tests.Services;

public class StoredQuotesTests
{
    private const string newerFirst = /*lang=json*/ """
        [
          { "Timestamp": "2026-07-30T04:00:00Z", "Open": 2, "High": 2, "Low": 2, "Close": 2, "Volume": 2 },
          { "Timestamp": "2026-07-29T04:00:00Z", "Open": 1, "High": 1, "Low": 1, "Close": 1, "Volume": 1 }
        ]
        """;

    private readonly StoredQuotes _quotes = new();

    private async Task<List<Bar>> Get(string symbol) => [.. await _quotes.GetQuotes(symbol, CancellationToken.None)];

    [Fact]
    public async Task GetQuotes_ReturnsTheStoredBarsOldestFirst()
    {
        _quotes.Set("SPY", newerFirst);

        Assert.Equal([1m, 2m], (await Get("SPY")).Select(static bar => bar.Close));
    }

    [Theory]
    [InlineData("")]
    [InlineData("[]")]
    public async Task GetQuotes_WithoutADataset_ServesTheBackupForTheDefaultSymbolOnly(string emptied)
    {
        _quotes.Set("QQQ", newerFirst);
        _quotes.Set("SPY", newerFirst);

        _quotes.Set("QQQ", emptied);
        _quotes.Set("SPY", emptied);

        Assert.True(QuoteBackup.IsBackup(await _quotes.GetQuotes(CancellationToken.None)));
        Assert.Empty(await Get("SPY"));
    }

    [Fact]
    public async Task Set_WithAnUnreadableDataset_DropsTheOldOne()
    {
        _quotes.Set("QQQ", newerFirst);

        _ = Assert.Throws<JsonException>(() => _quotes.Set("QQQ", "{"));

        Assert.True(QuoteBackup.IsBackup(await _quotes.GetQuotes(CancellationToken.None)));
    }
}
