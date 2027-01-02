using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text;
using WebApi.Services;

namespace WebApi.Wasm;

[SupportedOSPlatform("browser")]
internal static partial class Program
{
    private static readonly StoredQuotes quotes = new();

    private static readonly ChartsApi api = new(
        quotes,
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
}
