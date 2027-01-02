namespace WebApi.Services;

public sealed record ApiResponse(int Status, ReadOnlyMemory<byte> Body, IReadOnlyDictionary<string, string> Headers);
