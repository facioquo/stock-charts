namespace WebApi.Services;

public interface IQuoteService
{
    Task<IEnumerable<Bar>> GetQuotes(CancellationToken ct);
    Task<IEnumerable<Bar>> GetQuotes(string symbol, CancellationToken ct);
}
