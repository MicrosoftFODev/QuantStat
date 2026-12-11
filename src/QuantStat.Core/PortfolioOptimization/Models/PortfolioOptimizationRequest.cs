namespace QuantStat.Core.PortfolioOptimization.Models;

public sealed record PortfolioOptimizationRequest
{
    public required IReadOnlyList<string> Symbols { get; init; }

    public IReadOnlyList<PortfolioWeightConstraint> WeightConstraints { get; init; } = Array.Empty<PortfolioWeightConstraint>();

    public double RiskFreeRateAnnual { get; init; }

    public double? TargetReturnAnnual { get; init; }

    public int TradingDaysPerYear { get; init; } = 252;

    public int MaxIterations { get; init; } = 10_000;

    public double Tolerance { get; init; } = 1e-10;
}

