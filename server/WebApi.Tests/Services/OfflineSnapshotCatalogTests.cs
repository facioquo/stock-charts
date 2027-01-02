using System.Text.Json;
using System.Text.Json.Nodes;

namespace WebApi.Tests.Services;

/// <summary>
/// Keeps the demo's committed snapshot in step with the catalog the API serves.
/// Regenerate it with <c>pnpm run generate:offline-snapshot</c>.
/// </summary>
public class OfflineSnapshotCatalogTests
{
    private static readonly JsonSerializerOptions WebJson = new(JsonSerializerDefaults.Web);

    private static string SnapshotCatalogPath()
    {
        for (DirectoryInfo? dir = new(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            string candidate = Path.Combine(dir.FullName, "web", "public", "data", "chart-api", "indicators.json");
            if (File.Exists(candidate))
            {
                return candidate;
            }
        }

        throw new FileNotFoundException("web/public/data/chart-api/indicators.json not found above the test output.");
    }

    private static void DropDefaultFlags(JsonNode catalog)
    {
        foreach (JsonNode? listing in catalog.AsArray())
        {
            foreach (JsonNode? result in listing?["results"]?.AsArray() ?? [])
            {
                if (result?["segmented"]?.GetValue<bool>() == false)
                {
                    result.AsObject().Remove("segmented");
                }
            }
        }
    }

    [Fact]
    public async Task CommittedSnapshotCatalog_MatchesTheCatalogTheApiServes()
    {
        // Snapshot endpoints are relative.
        JsonNode? served = JsonSerializer.SerializeToNode(Metadata.IndicatorListing(string.Empty), WebJson);
        JsonNode? snapshot = JsonNode.Parse(
            await File.ReadAllTextAsync(SnapshotCatalogPath(), TestContext.Current.CancellationToken));

        Assert.NotNull(served);
        Assert.NotNull(snapshot);
        DropDefaultFlags(served);
        DropDefaultFlags(snapshot);
        Assert.True(
            JsonNode.DeepEquals(served, snapshot),
            "web/public/data/chart-api is out of date with the API catalog. Run `pnpm run generate:offline-snapshot -- --apiBase=<url>` against an API that serves the new catalog, and commit the result.");
    }
}
