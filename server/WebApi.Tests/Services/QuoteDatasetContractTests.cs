namespace WebApi.Tests.Services;

/// <summary>
/// Pins the dataset format the edge Worker writes to R2 and <see cref="StoredQuotes"/> reads.
/// </summary>
/// <remarks>
/// Property names are case-sensitive here, so a Worker that wrote camelCase would produce
/// default-valued bars instead of failing. <c>server/edge/src/quotes.spec.ts</c> asserts the
/// Worker's side against the same fixture, <c>server/quote-dataset.contract.json</c>.
/// </remarks>
public class QuoteDatasetContractTests
{
    [Fact]
    public async Task StoredQuotes_ReadsEveryFieldOfTheContractFixture()
    {
        StoredQuotes quotes = new();
        quotes.Set("QQQ", await File.ReadAllTextAsync(
            Path.Combine(AppContext.BaseDirectory, "quote-dataset.contract.json"), TestContext.Current.CancellationToken));

        List<Bar> bars = [.. await quotes.GetQuotes(TestContext.Current.CancellationToken)];

        Assert.Equal(3, bars.Count);
        Assert.Equal(567.19m, bars[^1].Close);

        Bar first = bars[0];
        Assert.Equal(new DateTime(2026, 7, 29, 4, 0, 0, DateTimeKind.Utc), first.Timestamp.ToUniversalTime());
        Assert.Equal(561.23m, first.Open);
        Assert.Equal(564.80m, first.High);
        Assert.Equal(559.11m, first.Low);
        Assert.Equal(563.47m, first.Close);
        Assert.Equal(41230100m, first.Volume);
    }
}
