using QuantStat.Core.PortfolioOptimization.Models;
using QuantStat.Core.PortfolioOptimization.Services;

namespace QuantStat.Tests.PortfolioOptimization;

public sealed class PortfolioOptimizationServiceTests
{
    [Fact]
    public void Optimize_ReturnsAllFourPortfolios()
    {
        var dataset = new PortfolioReturnDataset
        {
            Symbols = ["AAA", "BBB"],
            Dates =
            [
                new DateOnly(2026, 1, 2),
                new DateOnly(2026, 1, 5),
                new DateOnly(2026, 1, 6)
            ],
            DailyReturns = [],
            AnnualizedExpectedReturns = [0.08, 0.12],
            AnnualizedCovarianceMatrix = new double[,]
            {
                { 0.04, 0.00 },
                { 0.00, 0.09 }
            },
            TradingDaysPerYear = 252
        };

        var assets = new List<PortfolioAsset>
        {
            new()
            {
                Symbol = "AAA",
                Name = "Asset A",
                Sector = "Technology",
                Currency = "USD"
            },
            new()
            {
                Symbol = "BBB",
                Name = "Asset B",
                Sector = "Financials",
                Currency = "USD"
            }
        };

        var request = new PortfolioOptimizationRequest
        {
            Symbols = ["AAA", "BBB"],
            RiskFreeRateAnnual = 0.02,
            TargetReturnAnnual = 0.10
        };

        var service = new PortfolioOptimizationService();

        PortfolioOptimizationResult result = service.Optimize(
            dataset,
            assets,
            request);

        Assert.Equal(2, result.AssetCount);
        Assert.Equal(3, result.ObservationCount);
        Assert.Equal(new DateOnly(2026, 1, 2), result.StartDate);
        Assert.Equal(new DateOnly(2026, 1, 6), result.EndDate);
        Assert.Equal("USD", result.Currency);

        AssertPortfolio(result.MaximumSharpe);
        AssertPortfolio(result.MinimumVariance);
        AssertPortfolio(result.TargetReturn);
        AssertPortfolio(result.EqualWeightBenchmark);

        Assert.Equal(0.10,
            result.TargetReturn.Metrics.ExpectedReturnAnnual, 8);

        Assert.Equal(0.5,
            result.EqualWeightBenchmark.Allocations[0].Weight, 10);
    }

    private static void AssertPortfolio(OptimizedPortfolio portfolio)
    {
        Assert.Equal(2, portfolio.Allocations.Count);
        Assert.Equal(1.0,
            portfolio.Allocations.Sum(x => x.Weight), 8);

        Assert.All(
            portfolio.Allocations,
            allocation => Assert.True(allocation.Weight >= 0));

        Assert.Equal("USD", portfolio.Metrics.Currency);
    }
}
