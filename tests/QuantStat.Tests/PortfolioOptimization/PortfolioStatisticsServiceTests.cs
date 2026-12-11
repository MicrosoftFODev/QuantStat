using QuantStat.Core.PortfolioOptimization.Models;
using QuantStat.Core.PortfolioOptimization.Services;

namespace QuantStat.Tests.PortfolioOptimization;

public sealed class PortfolioStatisticsServiceTests
{
    [Fact]
    public void BuildDataset_CalculatesAnnualizedStatistics()
    {
        var prices = new List<HistoricalPrice>
        {
            new() { Symbol = "AAA", Date = new DateOnly(2026, 1, 1), AdjustedClose = 100 },
            new() { Symbol = "AAA", Date = new DateOnly(2026, 1, 2), AdjustedClose = 110 },
            new() { Symbol = "AAA", Date = new DateOnly(2026, 1, 3), AdjustedClose = 99 },

            new() { Symbol = "BBB", Date = new DateOnly(2026, 1, 1), AdjustedClose = 100 },
            new() { Symbol = "BBB", Date = new DateOnly(2026, 1, 2), AdjustedClose = 100 },
            new() { Symbol = "BBB", Date = new DateOnly(2026, 1, 3), AdjustedClose = 110 }
        };

        var service = new PortfolioStatisticsService();

        PortfolioReturnDataset result = service.BuildDataset(
            prices,
            ["AAA", "BBB"]);

        Assert.Equal(2, result.Dates.Count);
        Assert.Equal(2, result.DailyReturns.Length);

        Assert.Equal(0, result.AnnualizedExpectedReturns[0], 10);
        Assert.Equal(12.6, result.AnnualizedExpectedReturns[1], 10);

        Assert.Equal(5.04, result.AnnualizedCovarianceMatrix[0, 0], 10);
        Assert.Equal(1.26, result.AnnualizedCovarianceMatrix[1, 1], 10);
        Assert.Equal(-2.52, result.AnnualizedCovarianceMatrix[0, 1], 10);
        Assert.Equal(
            result.AnnualizedCovarianceMatrix[0, 1],
            result.AnnualizedCovarianceMatrix[1, 0],
            10);
    }

    [Fact]
    public void BuildDataset_RejectsInsufficientAlignedObservations()
    {
        var prices = new List<HistoricalPrice>
        {
            new() { Symbol = "AAA", Date = new DateOnly(2026, 1, 1), AdjustedClose = 100 },
            new() { Symbol = "AAA", Date = new DateOnly(2026, 1, 2), AdjustedClose = 110 },
            new() { Symbol = "AAA", Date = new DateOnly(2026, 1, 3), AdjustedClose = 120 },

            new() { Symbol = "BBB", Date = new DateOnly(2026, 1, 1), AdjustedClose = 100 },
            new() { Symbol = "BBB", Date = new DateOnly(2026, 1, 3), AdjustedClose = 110 }
        };

        var service = new PortfolioStatisticsService();

        Assert.Throws<ArgumentException>(() =>
            service.BuildDataset(prices, ["AAA", "BBB"]));
    }
}
