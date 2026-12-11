using QuantStat.Core.PortfolioOptimization.Models;
using QuantStat.Core.PortfolioOptimization.Services;

namespace QuantStat.Tests.PortfolioOptimization;

public sealed class MinimumVarianceOptimizerTests
{
    [Fact]
    public void Optimize_ReturnsTheoreticalMinimumVarianceWeights()
    {
        var dataset = new PortfolioReturnDataset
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

        var optimizer = new MinimumVarianceOptimizer();

        double[] weights = optimizer.Optimize(dataset);

        Assert.Equal(0.6923076923, weights[0], 6);
        Assert.Equal(0.3076923077, weights[1], 6);
        Assert.Equal(1.0, weights.Sum(), 10);
        Assert.All(weights, weight => Assert.True(weight >= 0));
    }

    [Fact]
    public void Optimize_ReturnsEqualWeightsForZeroCovariance()
    {
        var dataset = new PortfolioReturnDataset
        {
            Symbols = ["AAA", "BBB"],
            Dates = [],
            DailyReturns = [],
            AnnualizedExpectedReturns = [0.08, 0.12],
            AnnualizedCovarianceMatrix = new double[,]
            {
                { 0.0, 0.0 },
                { 0.0, 0.0 }
            },
            TradingDaysPerYear = 252
        };

        var optimizer = new MinimumVarianceOptimizer();

        double[] weights = optimizer.Optimize(dataset);

        Assert.Equal(0.5, weights[0], 10);
        Assert.Equal(0.5, weights[1], 10);
    }
}
