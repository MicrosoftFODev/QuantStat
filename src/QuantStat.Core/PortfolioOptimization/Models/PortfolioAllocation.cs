namespace QuantStat.Core.PortfolioOptimization.Models;

public sealed record PortfolioAllocation
{
    public required string Symbol { get; init; }
    public required string Name { get; init; }
    public string? Sector { get; init; }
    public required double Weight { get; init; }
}
