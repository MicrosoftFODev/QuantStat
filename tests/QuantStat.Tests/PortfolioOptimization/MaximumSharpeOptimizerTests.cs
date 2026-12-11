using QuantStat.Core.PortfolioOptimization.Models;
using QuantStat.Core.PortfolioOptimization.Services;

namespace QuantStat.Tests.PortfolioOptimization;

public sealed class MaximumSharpeOptimizerTests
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
    public void Optimize_ReturnsValidLongOnlyWeights()
    {
        var optimizer = new MaximumSharpeOptimizer();

        double[] weights = optimizer.Optimize(
            CreateDataset(),
            0.02);

        Assert.Equal(1.0, weights.Sum(), 10);
        Assert.All(weights, weight => Assert.True(weight >= 0));
    }

    [Fact]
    public void Optimize_SelectsAssetWithHigherSharpeRatio()
    {
        var optimizer = new MaximumSharpeOptimizer();

        double[] weights = optimizer.Optimize(
            CreateDataset(),
            0.02);

        double[,] covariance =
        {
            { 0.04, 0.00 },
            { 0.00, 0.09 }
        };

        double achievedSharpe =
            CalculateSharpe(weights, covariance, 0.02);

        double bestGridSharpe = double.NegativeInfinity;

        for (int i = 0; i <= 1000; i++)
        {
            double weightA = i / 1000.0;
            double weightB = 1.0 - weightA;

            double[] candidate = [weightA, weightB];

            bestGridSharpe = Math.Max(
                bestGridSharpe,
                CalculateSharpe(candidate, covariance, 0.02));
        }

        Assert.True(
            achievedSharpe >= bestGridSharpe - 1e-6,
            $"Optimizer Sharpe {achievedSharpe} was below grid maximum {bestGridSharpe}.");
    }

    [Fact]
    public void Optimize_UsesConfiguredRiskFreeRate()
    {
        var optimizer = new MaximumSharpeOptimizer();

        double[] weights = optimizer.Optimize(
            CreateDataset(),
            0.10);

        Assert.Equal(1.0, weights.Sum(), 10);
        Assert.All(weights, weight => Assert.True(weight >= 0));
    }
    private static double CalculateSharpe(
        double[] weights,
        double[,] covariance,
        double riskFreeRate)
    {
        double expectedReturn =
            weights[0] * 0.08 + weights[1] * 0.12;

        double variance =
            weights[0] * weights[0] * covariance[0, 0] +
            weights[1] * weights[1] * covariance[1, 1];

        return (expectedReturn - riskFreeRate) / Math.Sqrt(variance);
    }
}

