namespace WebApi.Models;

/// <summary>
/// How the demo charts a library catalog listing. Set a name, category, or chart type only where
/// the demo differs from the library.
/// </summary>
public record ChartListing
{
    public required string Uiid { get; init; }
    public required string LegendTemplate { get; init; }
    public required string Endpoint { get; init; }

    public string? Name { get; init; }

    public string? Category { get; init; }

    /// <summary>
    /// Defaults to overlay when every result draws on price, oscillator otherwise.
    /// </summary>
    public string? ChartType { get; init; }

    public Order Order { get; init; } = Order.Front;

    /// <summary>
    /// An axis bound left unset comes from the library's pane, when it lists one.
    /// </summary>
    public ChartConfig? ChartConfig { get; init; }

    public required ICollection<ChartResult> Results { get; init; }
}
