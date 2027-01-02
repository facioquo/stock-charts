using System.Text.Json;

namespace WebApi.Tests.Endpoints;

internal static class ApiHost
{
    private static readonly JsonSerializerOptions WebJson = new(JsonSerializerDefaults.Web);

    internal static async Task<ApiResponse> Get(
        IQuoteService quotes, string url, string baseUrl = "https://localhost", Action<string, Exception>? onSelectionFailed = null)
    {
        Uri uri = new(new Uri(baseUrl), url);

        return await new ChartsApi(quotes, onSelectionFailed ?? (static (_, _) => { }))
            .Answer(Uri.UnescapeDataString(uri.AbsolutePath), uri.Query, baseUrl, CancellationToken.None)
            ?? new ApiResponse(404, default, new Dictionary<string, string>());
    }

    internal static List<T> Rows<T>(ApiResponse response)
        => JsonSerializer.Deserialize<List<T>>(response.Body.Span, WebJson)!;
}
