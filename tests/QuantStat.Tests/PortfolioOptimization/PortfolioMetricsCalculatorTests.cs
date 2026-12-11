using QuantStat.Core.PortfolioOptimization.Models;
using QuantStat.Core.PortfolioOptimization.Services;

namespace QuantStat.Tests.PortfolioOptimization;

public sealed class PortfolioMetricsCalculatorTests
{
    [Fact]
    public void Calculate_ReturnsCorrectPortfolioMetrics()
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

        var calculator = new PortfolioMetricsCalculator();

        PortfolioMetrics result = calculator.Calculate(
            dataset,
            [0.5, 0.5],
            0.02);

        double expectedReturn = 0.10;
        double variance = 0.0325;
        double volatility = Math.Sqrt(variance);
        double sharpe = (expectedReturn - 0.02) / volatility;

        Assert.Equal(expectedReturn, result.ExpectedReturnAnnual, 10);
        Assert.Equal(variance, result.VarianceAnnual, 10);
        Assert.Equal(volatility, result.VolatilityAnnual, 10);
        Assert.Equal(sharpe, result.SharpeRatio, 10);

        Assert.Equal(
            -expectedReturn + volatility * 1.6448536269514722,
            result.ValueAtRisk95,
            10);

        Assert.Equal(
            -expectedReturn + volatility * 2.3263478740408408,
            result.ValueAtRisk99,
            10);

        Assert.True(result.ExpectedShortfall95 > result.ValueAtRisk95);
        Assert.True(result.ExpectedShortfall99 > result.ValueAtRisk99);

        Assert.Equal("USD", result.Currency);
        Assert.Equal("1 year", result.RiskMeasureHorizon);
    }

    [Fact]
    public void Calculate_RejectsWeightsThatDoNotSumToOne()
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

        var calculator = new PortfolioMetricsCalculator();

        Assert.Throws<ArgumentException>(() =>
            calculator.Calculate(dataset, [0.4, 0.4], 0.02));
    }
}
