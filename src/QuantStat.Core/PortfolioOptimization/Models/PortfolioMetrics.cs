namespace QuantStat.Core.PortfolioOptimization.Models;

public sealed record PortfolioMetrics
{
    public required double ExpectedReturnAnnual { get; init; }

    public required double VarianceAnnual { get; init; }

    public required double VolatilityAnnual { get; init; }

    public required double SharpeRatio { get; init; }

    public required double ValueAtRisk95 { get; init; }

    public required double ValueAtRisk99 { get; init; }

    public required double ExpectedShortfall95 { get; init; }

    public required double ExpectedShortfall99 { get; init; }

    public required string Currency { get; init; }

    public required string RiskMeasureHorizon { get; init; }
}
