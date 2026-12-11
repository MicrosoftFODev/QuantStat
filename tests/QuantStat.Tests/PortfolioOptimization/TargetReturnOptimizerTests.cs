using QuantStat.Core.PortfolioOptimization.Models;
using QuantStat.Core.PortfolioOptimization.Services;

namespace QuantStat.Tests.PortfolioOptimization;

public sealed class TargetReturnOptimizerTests
{
    private static PortfolioReturnDataset CreateDataset()
    {
        return new PortfolioReturnDataset
        {
            Symbols = ["AAA", "BBB"],
            Dates = [],
            DailyReturns = [],
            AnnualizedExpectedReturns = [0.08, 0.12],
            AnnualizedCovarianceMatrix = new double[,]
            {
                { 0.04, 0.00 },
                { 0.00, 0.09 }
            },
            TradingDaysPerYear = 252
        };
    }

    [Fact]
    public void Optimize_ProducesRequestedReturn()
    {
        var optimizer = new TargetReturnOptimizer();

        double[] weights = optimizer.Optimize(
            CreateDataset(),
            0.10);

        Assert.Equal(0.5, weights[0], 6);
        Assert.Equal(0.5, weights[1], 6);
        Assert.Equal(1.0, weights.Sum(), 10);
        Assert.Equal(
            0.10,
            weights[0] * 0.08 + weights[1] * 0.12,
            10);
        Assert.All(weights, weight => Assert.True(weight >= 0));
    }

    [Fact]
    public void Optimize_RejectsInfeasibleTargetReturn()
    {
        var optimizer = new TargetReturnOptimizer();

        Assert.Throws<ArgumentOutOfRangeException>(() =>
            optimizer.Optimize(CreateDataset(), 0.15));
    }

    [Fact]
    public void Optimize_SupportsMinimumFeasibleReturn()
    {
        var optimizer = new TargetReturnOptimizer();

        double[] weights = optimizer.Optimize(
            CreateDataset(),
            0.08);

        Assert.Equal(1.0, weights[0], 8);
        Assert.Equal(0.0, weights[1], 8);
    }
}
