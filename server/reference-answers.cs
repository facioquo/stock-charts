#:project WebApi.Core/WebApi.Core.csproj
#:property AssemblyName=WebApi.Reference
#:property PublishAot=false
#:property RestorePackagesWithLockFile=false

// Answers routes with the library on native .NET, for scripts/check-edge-api.ts to compare the
// Worker with. Reads { baseUrl, quotes, routes } as JSON from the first file named, and writes the
// answers to the second.

using System.Text;
using System.Text.Json.Nodes;
using WebApi.Services;

JsonNode input = JsonNode.Parse(File.ReadAllText(args[0]))!;
StoredQuotes quotes = new();

foreach ((string symbol, JsonNode? json) in input["quotes"]!.AsObject())
{
    quotes.Set(symbol, json!.GetValue<string>());
}

ChartsApi api = new(quotes, static (selection, exception) => Console.Error.WriteLine($"{selection} failed: {exception}"));
JsonArray answers = [];

foreach (JsonNode? route in input["routes"]!.AsArray())
{
    string[] url = route!.GetValue<string>().Split('?', 2);
    ApiResponse? answer = await api.Answer(
        Uri.UnescapeDataString(url[0]), url.Length > 1 ? url[1] : string.Empty, input["baseUrl"]!.GetValue<string>(), CancellationToken.None);

    answers.Add((JsonNode)new JsonObject {
        ["status"] = answer?.Status ?? 404,
        ["headers"] = new JsonObject((answer?.Headers ?? new Dictionary<string, string>())
            .Select(static header => KeyValuePair.Create(header.Key.ToLowerInvariant(), (JsonNode?)header.Value))),
        ["body"] = answer is null ? string.Empty : Encoding.UTF8.GetString(answer.Body.Span)
    });
}

File.WriteAllText(args[1], answers.ToJsonString());
