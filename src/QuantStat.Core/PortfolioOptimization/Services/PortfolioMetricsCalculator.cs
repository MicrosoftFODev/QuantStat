using QuantStat.Core.PortfolioOptimization.Models;

namespace QuantStat.Core.PortfolioOptimization.Services;

public sealed class PortfolioMetricsCalculator
{
    public PortfolioMetrics Calculate(
        PortfolioReturnDataset dataset,
        IReadOnlyList<double> weights,
        double riskFreeRateAnnual,
        string currency = "USD")
    {
        ArgumentNullException.ThrowIfNull(dataset);
        ArgumentNullException.ThrowIfNull(weights);

        if (weights.Count != dataset.Symbols.Count)
            throw new ArgumentException("Weight count must match asset count.");

        if (!double.IsFinite(riskFreeRateAnnual))
            throw new ArgumentOutOfRangeException(nameof(riskFreeRateAnnual));

        if (string.IsNullOrWhiteSpace(currency))
            throw new ArgumentException("Currency is required.", nameof(currency));

        double weightSum = weights.Sum();

        if (weights.Any(x => !double.IsFinite(x) || x < -1e-10))
            throw new ArgumentException("Weights must be finite and non-negative.");

        if (Math.Abs(weightSum - 1.0) > 1e-8)
            throw new ArgumentException("Portfolio weights must sum to 1.");

        double[] expectedReturns = dataset.AnnualizedExpectedReturns;
        double[,] covariance = dataset.AnnualizedCovarianceMatrix;

        double portfolioReturn = 0;
        double variance = 0;

        for (int i = 0; i < weights.Count; i++)
        {
            portfolioReturn += weights[i] * expectedReturns[i];

            for (int j = 0; j < weights.Count; j++)
                variance += weights[i] * covariance[i, j] * weights[j];
        }

        if (!double.IsFinite(portfolioReturn) ||
            !double.IsFinite(variance) ||
            variance < -1e-10)
            throw new InvalidOperationException("Portfolio statistics are invalid.");

        variance = Math.Max(0, variance);

        double volatility = Math.Sqrt(variance);

        double sharpe = volatility > 1e-12
            ? (portfolioReturn - riskFreeRateAnnual) / volatility
            : 0;

        const double z95 = 1.6448536269514722;
        const double z99 = 2.3263478740408408;

        double var95 = -portfolioReturn + volatility * z95;
        double var99 = -portfolioReturn + volatility * z99;

        double es95 = -portfolioReturn +
            volatility * NormalDensity(z95) / (1.0 - 0.95);

        double es99 = -portfolioReturn +
            volatility * NormalDensity(z99) / (1.0 - 0.99);

        return new PortfolioMetrics
        {
            ExpectedReturnAnnual = portfolioReturn,
            VarianceAnnual = variance,
            VolatilityAnnual = volatility,
            SharpeRatio = sharpe,
            ValueAtRisk95 = var95,
            ValueAtRisk99 = var99,
            ExpectedShortfall95 = es95,
            ExpectedShortfall99 = es99,
            Currency = currency.ToUpperInvariant(),
            RiskMeasureHorizon = "1 year"
        };
    }

    private static double NormalDensity(double z)
    {
        return Math.Exp(-0.5 * z * z) /
            Math.Sqrt(2.0 * Math.PI);
    }
}
