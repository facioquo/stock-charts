using System.Globalization;
using System.Reflection;

namespace WebApi.Services;

/// <summary>An indicator calculation and the query parameters it takes.</summary>
/// <param name="calculate">The calculation, whose leading parameters are the quotes.</param>
internal sealed class IndicatorRoute(Delegate calculate)
{
    private readonly ParameterInfo[] all = calculate.Method.GetParameters();

    /// <summary>True when the calculation compares the quotes with the benchmark's.</summary>
    internal bool TakesMarket => all.Length > 1 && all[1].ParameterType == typeof(IReadOnlyList<Bar>);

    /// <summary>What a caller sets from the query string.</summary>
    internal ReadOnlySpan<ParameterInfo> Parameters => all.AsSpan(TakesMarket ? 2 : 1);

    /// <summary>
    /// Reads the calculation's arguments from a query. A missing parameter takes its type's
    /// default, which the library then accepts or refuses.
    /// </summary>
    /// <param name="query">The query, keyed without regard to case.</param>
    /// <param name="arguments">The arguments, in order.</param>
    /// <param name="error">Why the query was refused.</param>
    internal bool TryBind(IReadOnlyDictionary<string, string> query, out object?[] arguments, out string? error)
    {
        ReadOnlySpan<ParameterInfo> parameters = Parameters;
        arguments = new object?[parameters.Length];
        error = null;

        for (int i = 0; i < parameters.Length; i++)
        {
            if (!TryConvert(query.GetValueOrDefault(parameters[i].Name!), parameters[i].ParameterType, out arguments[i]))
            {
                error = $"Invalid value for parameter '{parameters[i].Name}'.";
                return false;
            }
        }

        return true;
    }

    /// <summary>Runs the calculation over bound arguments.</summary>
    /// <exception cref="ArgumentOutOfRangeException">The library refused an argument.</exception>
    internal IEnumerable<object> Calculate(IReadOnlyList<Bar> quotes, IReadOnlyList<Bar>? market, object?[] arguments)
    {
        object?[] values = TakesMarket ? [quotes, market, .. arguments] : [quotes, .. arguments];

        return (IEnumerable<object>)calculate.Method.Invoke(
            calculate.Target, BindingFlags.DoNotWrapExceptions, binder: null, values, CultureInfo.InvariantCulture)!;
    }

    private static bool TryConvert(string? text, Type type, out object? value)
    {
        if (type == typeof(int))
        {
            bool valid = int.TryParse(text ?? "0", NumberStyles.Integer, CultureInfo.InvariantCulture, out int number);
            value = number;
            return valid;
        }

        if (type == typeof(double))
        {
            bool valid = double.TryParse(
                text ?? "0", NumberStyles.Float | NumberStyles.AllowThousands, CultureInfo.InvariantCulture, out double number);
            value = number;
            return valid;
        }

        if (type == typeof(decimal))
        {
            bool valid = decimal.TryParse(
                text ?? "0", NumberStyles.Float | NumberStyles.AllowThousands, CultureInfo.InvariantCulture, out decimal number);
            value = number;
            return valid;
        }

        if (type == typeof(BetaType))
        {
            bool valid = Enum.TryParse(text ?? "0", ignoreCase: true, out BetaType beta) && Enum.IsDefined(beta);
            value = beta;
            return valid;
        }

        throw new NotSupportedException($"No binding for a parameter of type {type}.");
    }
}
