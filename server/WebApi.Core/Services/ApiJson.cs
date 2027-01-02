using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;

namespace WebApi.Services;

/// <summary>
/// Covers the catalog; the library's own context covers bars and results. Source-generated because
/// the WebAssembly build has no reflection-based JSON.
/// </summary>
[JsonSerializable(typeof(List<IndicatorListing>))]
internal sealed partial class ApiJson : JsonSerializerContext
{
    /// <summary>The naming and escaping ASP.NET Core's JSON formatter uses.</summary>
    internal static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web) {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        TypeInfoResolver = JsonTypeInfoResolver.Combine(new ApiJson(), IndicatorJsonContext.Default)
    };
}
