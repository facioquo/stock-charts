// STARTUP CONFIGURATION

using System.IO.Compression;
using Microsoft.AspNetCore.ResponseCompression;
using WebApi;
using WebApi.Services;

WebApplicationBuilder builder = WebApplication.CreateBuilder(args);
ConfigurationManager configuration = builder.Configuration;
IServiceCollection services = builder.Services;

// Get CORS origins from appsettings (semicolon-separated list)
// reminder: in production the edge Worker owns CORS — it answers preflight
// without waking this container and rewrites Access-Control-* on every response
// (see server/edge/src/index.ts). This policy is what makes direct hosting and
// local development (`dotnet run` against the Vite dev server) work.
string? allowedOriginConfig = configuration.GetValue<string>("CorsOrigins:Website");
string[] websiteOrigins = allowedOriginConfig?.Split(';', StringSplitOptions.RemoveEmptyEntries) ?? [];

string? demoOriginConfig = configuration.GetValue<string>("CorsOrigins:Demo");
string[] demoOrigins = demoOriginConfig?.Split(';', StringSplitOptions.RemoveEmptyEntries) ?? [];

string[] allowedOrigins = [.. websiteOrigins, .. demoOrigins];

if (allowedOrigins.Length > 0)
{
    // Setup CORS for website
    services.AddCors(options => {
        options.AddPolicy("CorsPolicy",
        cors => {
            // No AllowCredentials: the API is fully anonymous (no cookies or
            // auth), so advertising credentialed CORS would only widen what a
            // compromised allowed origin could attempt.
            cors.AllowAnyHeader()
                .AllowAnyMethod()
                .WithOrigins(allowedOrigins)
                .SetIsOriginAllowedToAllowWildcardSubdomains()
                .WithExposedHeaders(ChartsApi.QuotesAsOfHeader);
        });
    });

    Console.WriteLine($"CORS Origins: {string.Join(", ", allowedOrigins)}");
}

// Add response compression services
services.AddResponseCompression(options => {
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
});

// Configure compression options
services.Configure<BrotliCompressionProviderOptions>(
    options => options.Level = CompressionLevel.Fastest);

services.Configure<GzipCompressionProviderOptions>(
    options => options.Level = CompressionLevel.Fastest);

// Add logging
services.AddLogging();

// Caching configuration (shared by output cache, quote cache, and client headers)
services.Configure<CacheSettings>(configuration.GetSection(CacheSettings.SectionName));
CacheSettings cacheSettings = new();
configuration.GetSection(CacheSettings.SectionName).Bind(cacheSettings);

// In-memory cache for quote data, so an output-cache miss for one indicator
// does not re-download the shared quote blob for every other indicator.
services.AddMemoryCache();

// Server-side output cache for computed indicator responses. Varies by the
// full query string (so each parameter set is a distinct entry) and by Origin
// (so cached responses keep the correct per-origin CORS headers).
services.AddOutputCache(options =>
    options.AddPolicy(OutputCachePolicies.IndicatorData, policy => policy
        .Expire(cacheSettings.Duration)
        .SetVaryByQuery("*")
        .SetVaryByHeader("Origin")));

// Public origin used to build absolute URLs in the indicator catalog
services.Configure<ApiSettings>(configuration.GetSection(ApiSettings.SectionName));

// Quote datasets are fetched over HTTP from whatever host supplies them. In
// production that is the edge Worker, which sets Quotes:BaseUrl to an internal
// hostname it resolves through its R2 binding — see the envVars block in
// server/edge/src/container.ts, the single source of truth for that address, so
// no storage credentials are needed here. Leaving it unset (the norm for local
// development) makes QuoteService serve its bundled backup dataset.
string? quotesBaseUrl = configuration.GetValue<string>("Quotes:BaseUrl");

// Validated eagerly at startup rather than inside the AddHttpClient configure
// callback (which only runs lazily, on the first CreateClient call), so a
// misconfigured value fails fast instead of surfacing on the first request.
if (!string.IsNullOrWhiteSpace(quotesBaseUrl)
    && (!Uri.TryCreate(quotesBaseUrl, UriKind.Absolute, out Uri? parsedQuotesBaseUrl)
        || (parsedQuotesBaseUrl.Scheme != Uri.UriSchemeHttp && parsedQuotesBaseUrl.Scheme != Uri.UriSchemeHttps)))
{
    throw new InvalidOperationException(
        $"Quotes:BaseUrl must be an absolute http or https URL. Got: '{quotesBaseUrl}'.");
}

services.AddHttpClient(HttpQuoteStore.HttpClientName, client => {
    if (!string.IsNullOrWhiteSpace(quotesBaseUrl))
    {
        // Trailing slash is required: relative object names resolve against it.
        client.BaseAddress = new Uri(quotesBaseUrl.TrimEnd('/') + '/');
    }

    client.Timeout = TimeSpan.FromSeconds(10);
});

// Add application services
services.AddSingleton<IQuoteStore, HttpQuoteStore>();
services.AddSingleton<IQuoteService, QuoteService>();
services.AddSingleton(provider => {
    ILogger<ChartsApi> logger = provider.GetRequiredService<ILogger<ChartsApi>>();

    return new ChartsApi(
        provider.GetRequiredService<IQuoteService>(),
        cacheSettings.Duration,
        (selection, exception) => Endpoints.LogSelectionFailed(logger, selection, exception));
});

// Build application
WebApplication app = builder.Build();

// Configure the HTTP request pipeline
if (app.Environment.IsDevelopment())
{
    app.UseDeveloperExceptionPage();
}

// No HTTPS redirection or HSTS here: TLS terminates at the edge and the
// Worker-to-container hop is plain HTTP on the container port. Redirecting
// would bounce every proxied request to an unreachable https://localhost.
app.UseRouting();
app.UseCors("CorsPolicy");
app.UseOutputCache();
app.UseResponseCompression();

app.MapCharts();
app.Run();
