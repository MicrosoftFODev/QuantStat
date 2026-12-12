namespace QuantStat.Core.PortfolioOptimization.Models;

public sealed record PortfolioOptimizationResult
{
    public required DateOnly StartDate { get; init; }

    public required DateOnly EndDate { get; init; }

    public required int ObservationCount { get; init; }

    public required int AssetCount { get; init; }

    public required string Currency { get; init; }

    public required OptimizedPortfolio MaximumSharpe { get; init; }

    public required OptimizedPortfolio MinimumVariance { get; init; }

    public required OptimizedPortfolio MaximumReturn { get; init; }

    public required OptimizedPortfolio EqualWeightBenchmark { get; init; }

    public required IReadOnlyList<EfficientFrontierPoint> EfficientFrontier { get; init; }

    public required IReadOnlyList<FeasiblePortfolioPoint> FeasiblePortfolios { get; init; }
}

