namespace QuantStat.Api.Models;

public sealed record PortfolioOptimizationApiRequest
{
    public required IReadOnlyList<string> Symbols { get; init; }

    public required DateOnly StartDate { get; init; }

    public required DateOnly EndDate { get; init; }

    public IReadOnlyList<QuantStat.Core.PortfolioOptimization.Models.PortfolioWeightConstraint>
        WeightConstraints { get; init; } = Array.Empty<QuantStat.Core.PortfolioOptimization.Models.PortfolioWeightConstraint>();

    public double RiskFreeRateAnnual { get; init; }

    public double? TargetReturnAnnual { get; init; }

    public int TradingDaysPerYear { get; init; } = 252;

    public int MaxIterations { get; init; } = 10_000;

    public double Tolerance { get; init; } = 1e-10;
}
