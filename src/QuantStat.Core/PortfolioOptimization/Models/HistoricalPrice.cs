namespace QuantStat.Core.PortfolioOptimization.Models;

public sealed record HistoricalPrice
{
    public required string Symbol { get; init; }
    public required DateOnly Date { get; init; }
    public required double AdjustedClose { get; init; }
}
