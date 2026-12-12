namespace QuantStat.Core.PortfolioOptimization.Models;

public sealed record EfficientFrontierPoint
{
    public required double TargetReturnAnnual { get; init; }

    public required IReadOnlyList<PortfolioAllocation> Allocations { get; init; }

    public required PortfolioMetrics Metrics { get; init; }
}
