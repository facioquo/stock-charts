namespace WebApi.Services;

/// <summary>An answer a host sends as is.</summary>
/// <param name="Status">The HTTP status.</param>
/// <param name="Body">The UTF-8 body.</param>
/// <param name="Headers">The response headers.</param>
public sealed record ApiResponse(int Status, ReadOnlyMemory<byte> Body, IReadOnlyDictionary<string, string> Headers);
