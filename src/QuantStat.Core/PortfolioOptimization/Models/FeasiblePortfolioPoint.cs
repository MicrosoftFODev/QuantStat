namespace QuantStat.Core.PortfolioOptimization.Models;

public sealed record FeasiblePortfolioPoint
{
    public required PortfolioMetrics Metrics { get; init; }
}
