namespace QuantStat.Core.PortfolioOptimization.Models;

public sealed record PortfolioReturnDataset
{
    public required IReadOnlyList<string> Symbols { get; init; }

    public required IReadOnlyList<DateOnly> Dates { get; init; }

    // Rows represent dates; columns represent symbols.
    public required double[][] DailyReturns { get; init; }

    public required double[] AnnualizedExpectedReturns { get; init; }

    public required double[,] AnnualizedCovarianceMatrix { get; init; }

    public required int TradingDaysPerYear { get; init; }
}
