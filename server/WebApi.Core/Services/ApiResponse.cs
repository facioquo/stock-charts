namespace WebApi.Services;

/// <summary>An answer, before a host adds its caching and CORS headers.</summary>
/// <param name="Status">The HTTP status.</param>
/// <param name="ContentType">The body's content type.</param>
/// <param name="Body">The UTF-8 body.</param>
internal sealed record ApiResponse(int Status, string ContentType, ReadOnlyMemory<byte> Body)
{
    /// <summary>
    /// True when any quotes behind the answer came from the failover dataset. It stands in for
    /// data the API could not read, so no cache may keep the answer.
    /// </summary>
    internal bool FromFailover { get; init; }

    /// <summary>The newest bar's UTC timestamp, on a <c>quotes</c> answer.</summary>
    internal string? QuotesAsOf { get; init; }
}
