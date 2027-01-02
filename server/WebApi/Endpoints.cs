using Microsoft.Extensions.Options;
using WebApi.Services;

namespace WebApi;

/// <summary>Serves <see cref="ChartsApi"/> over ASP.NET Core.</summary>
internal static partial class Endpoints
{
    internal static void MapCharts(this IEndpointRouteBuilder app)
    {
        _ = app.MapGet("/", static () => "API is functioning nominally.");

        // Kept out of the output cache: it keys on the query sorted by name, and a batch answers
        // its repeated `s` values in request order.
        _ = app.MapGet("/indicators/batch", Answer);

        foreach (string route in (string[])["/quotes", "/indicators", .. IndicatorRoutes.All.Keys.Select(static id => $"/{id}")])
        {
            _ = app.MapGet(route, Answer).CacheOutput(OutputCachePolicies.IndicatorData);
        }
    }

    internal static async Task Answer(
        HttpContext context,
        ChartsApi api,
        IOptions<ApiSettings> settings,
        IHostEnvironment environment,
        ILogger<ChartsApi> logger)
    {
        HttpRequest request = context.Request;
        string? baseUrl = settings.Value.PublicBaseUrl?.TrimEnd('/');

        if (string.IsNullOrWhiteSpace(baseUrl))
        {
            if (!environment.IsDevelopment() && string.Equals(request.Path.Value?.Trim('/'), "indicators", StringComparison.OrdinalIgnoreCase))
            {
                LogPublicBaseUrlMissing(logger, request.Scheme, request.Host.ToString());
            }

            baseUrl = $"{request.Scheme}://{request.Host}";
        }

        ApiResponse? answer = await api.Answer(
            request.Path.Value ?? string.Empty, request.QueryString.Value ?? string.Empty, baseUrl, context.RequestAborted);

        context.Response.StatusCode = answer?.Status ?? StatusCodes.Status404NotFound;

        if (answer is null)
        {
            return;
        }

        foreach ((string name, string value) in answer.Headers)
        {
            context.Response.Headers[name] = value;
        }

        _ = await context.Response.BodyWriter.WriteAsync(answer.Body, context.RequestAborted);
    }

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Api:PublicBaseUrl is not configured; the indicator catalog is falling back to "
            + "the request-derived origin {Scheme}://{Host}, which may be unreachable behind the edge Worker.")]
    private static partial void LogPublicBaseUrlMissing(ILogger logger, string scheme, string host);

    [LoggerMessage(Level = LogLevel.Error, Message = "Batch selection {Selection} failed")]
    internal static partial void LogSelectionFailed(ILogger logger, string selection, Exception exception);
}
