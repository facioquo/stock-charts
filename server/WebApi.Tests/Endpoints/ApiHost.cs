using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Moq;

namespace WebApi.Tests.Endpoints;

/// <summary>Requests answered by the API's HTTP endpoint over a given quote feed.</summary>
internal static class ApiHost
{
    private static readonly JsonSerializerOptions WebJson = new(JsonSerializerDefaults.Web);

    internal static async Task<ApiResponse> Get(IQuoteService quotes, string url, ApiSettings? settings = null)
    {
        Uri uri = new(new Uri("https://localhost:5001"), url);
        await using MemoryStream body = new();
        DefaultHttpContext context = new();
        context.Request.Scheme = uri.Scheme;
        context.Request.Host = new HostString(uri.Authority);
        context.Request.Path = Uri.UnescapeDataString(uri.AbsolutePath);
        context.Request.QueryString = new QueryString(uri.Query);
        context.Response.Body = body;

        await WebApi.Endpoints.Answer(
            context,
            new ChartsApi(quotes, new CacheSettings().Duration),
            Options.Create(settings ?? new ApiSettings()),
            Mock.Of<IHostEnvironment>(static e => e.EnvironmentName == Environments.Development),
            Mock.Of<ILogger<ChartsApi>>());

        return new ApiResponse(
            context.Response.StatusCode,
            body.ToArray(),
            context.Response.Headers.ToDictionary(
                static header => header.Key, static header => header.Value.ToString(), StringComparer.OrdinalIgnoreCase));
    }

    /// <summary>The body's rows, which must be JSON.</summary>
    internal static List<T> Rows<T>(ApiResponse response)
        => JsonSerializer.Deserialize<List<T>>(response.Body.Span, WebJson)!;
}
