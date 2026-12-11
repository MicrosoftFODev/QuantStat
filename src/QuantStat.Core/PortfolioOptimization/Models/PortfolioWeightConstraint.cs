namespace QuantStat.Core.PortfolioOptimization.Models;

public sealed record PortfolioWeightConstraint
{
    public required string Symbol { get; init; }

    public double MinimumWeight { get; init; } = 0.0;

    public double MaximumWeight { get; init; } = 1.0;
}
