using QuantStat.Core.PortfolioOptimization.Models;

namespace QuantStat.Core.PortfolioOptimization.Services;

public sealed class MaximumReturnOptimizer
{
    public double[] Optimize(
        PortfolioReturnDataset dataset,
        IReadOnlyList<double> minimumWeights,
        IReadOnlyList<double> maximumWeights)
    {
        ArgumentNullException.ThrowIfNull(dataset);
        ArgumentNullException.ThrowIfNull(minimumWeights);
        ArgumentNullException.ThrowIfNull(maximumWeights);

        int n = dataset.Symbols.Count;

        if (n == 0 ||
            dataset.AnnualizedExpectedReturns.Length != n ||
            minimumWeights.Count != n ||
            maximumWeights.Count != n)
        {
            throw new ArgumentException("Optimization dimensions are invalid.");
        }

        var weights = new double[n];
        double remaining = 1.0;

        for (int i = 0; i < n; i++)
        {
            double expectedReturn = dataset.AnnualizedExpectedReturns[i];
            double minimum = minimumWeights[i];
            double maximum = maximumWeights[i];

            if (!double.IsFinite(expectedReturn) ||
                !double.IsFinite(minimum) ||
                !double.IsFinite(maximum) ||
                minimum < 0 ||
                maximum > 1 ||
                minimum > maximum)
            {
                throw new ArgumentException("Expected returns or weight bounds are invalid.");
            }

            weights[i] = minimum;
            remaining -= minimum;
        }

        if (remaining < -1e-10 ||
            minimumWeights.Sum() > 1.0 + 1e-10 ||
            maximumWeights.Sum() < 1.0 - 1e-10)
        {
            throw new ArgumentException("Weight constraints are infeasible.");
        }

        foreach (int i in Enumerable.Range(0, n)
                     .OrderByDescending(i => dataset.AnnualizedExpectedReturns[i])
                     .ThenBy(i => dataset.Symbols[i], StringComparer.OrdinalIgnoreCase))
        {
            double allocation = Math.Min(
                remaining,
                maximumWeights[i] - weights[i]);

            weights[i] += allocation;
            remaining -= allocation;

            if (remaining <= 1e-12)
                break;
        }

        if (remaining > 1e-10)
            throw new ArgumentException("Weight constraints are infeasible.");

        return weights;
    }
}

