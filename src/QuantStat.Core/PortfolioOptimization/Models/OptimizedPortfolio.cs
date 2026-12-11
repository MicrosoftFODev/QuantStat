namespace QuantStat.Core.PortfolioOptimization.Models;

public sealed record OptimizedPortfolio
{
    public required string Strategy { get; init; }

    public required IReadOnlyList<PortfolioAllocation> Allocations { get; init; }

    public required PortfolioMetrics Metrics { get; init; }
}
