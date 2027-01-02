using System.Text.Json.Serialization;

namespace WebApi.Models;

[Serializable]
public record IndicatorResultConfig
{
    public required string DisplayName { get; init; }
    public required string TooltipTemplate { get; init; }
    public required string DataName { get; init; }
    public required string DataType { get; init; }
    public required string LineType { get; init; }

    /// <summary>
    /// Marks a level line, such as monthly Pivot Points, that is flat within a window. The client
    /// draws a separate segment per window instead of a continuous stepped line.
    /// </summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingDefault)]
    public bool Segmented { get; init; }

    /// <summary>
    /// Where a segmented line breaks: "step" at a level change (pivots), "slope" at a slope change
    /// (regression and channel sections).
    /// </summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? SegmentMode { get; init; }

    public string? Stack { get; set; }
    public float LineWidth { get; set; } = 2;
    public required string DefaultColor { get; init; }
    public ChartFill? Fill { get; set; }
}
