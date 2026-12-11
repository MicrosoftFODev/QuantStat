using QuantStat.Core.PortfolioOptimization.Models;

namespace QuantStat.Core.PortfolioOptimization.Services;

public sealed class MaximumSharpeOptimizer
{
    public double[] Optimize(
        PortfolioReturnDataset dataset,
        double riskFreeRateAnnual,
        int maxIterations = 10_000,
        double tolerance = 1e-10,
        IReadOnlyList<double>? minimumWeights = null,
        IReadOnlyList<double>? maximumWeights = null)
    {
        ArgumentNullException.ThrowIfNull(dataset);

        if (!double.IsFinite(riskFreeRateAnnual))
            throw new ArgumentOutOfRangeException(nameof(riskFreeRateAnnual));

        if (maxIterations <= 0)
            throw new ArgumentOutOfRangeException(nameof(maxIterations));

        if (!double.IsFinite(tolerance) || tolerance <= 0)
            throw new ArgumentOutOfRangeException(nameof(tolerance));

        int n = dataset.Symbols.Count;
        double[] returns = dataset.AnnualizedExpectedReturns;
        double[,] covariance = dataset.AnnualizedCovarianceMatrix;

        if (n < 2 || returns.Length != n ||
            covariance.GetLength(0) != n ||
            covariance.GetLength(1) != n)
            throw new ArgumentException("Dataset dimensions are invalid.");

        if (returns.Any(x => !double.IsFinite(x)))
            throw new ArgumentException("Expected returns contain invalid values.");

        for (int i = 0; i < n; i++)
        {
            for (int j = 0; j < n; j++)
            {
                if (!double.IsFinite(covariance[i, j]))
                    throw new ArgumentException("Covariance matrix contains invalid values.");

                if (Math.Abs(covariance[i, j] - covariance[j, i]) > 1e-10)
                    throw new ArgumentException("Covariance matrix must be symmetric.");
            }

            if (covariance[i, i] < -1e-12)
                throw new ArgumentException("Asset variance cannot be negative.");
        }

        double[] lower = minimumWeights?.ToArray() ?? new double[n];
        double[] upper = maximumWeights?.ToArray() ?? Enumerable.Repeat(1.0, n).ToArray();

        if (lower.Length != n || upper.Length != n)
            throw new ArgumentException("Weight constraint dimensions are invalid.");

        double[] excessReturns = returns
            .Select(x => x - riskFreeRateAnnual)
            .ToArray();

        double[] equalWeights = Enumerable.Repeat(1.0 / n, n).ToArray();
        double[] bestWeights = BoundedSimplexProjection.Project(
            equalWeights, lower, upper);
        double bestSharpe = CalculateSharpe(bestWeights, excessReturns, covariance);

        // Start from equal weights and each individual asset.
        var startingPoints = new List<double[]>
        {
            bestWeights
        };

        for (int asset = 0; asset < n; asset++)
        {
            var vertex = new double[n];
            vertex[asset] = 1.0;
            startingPoints.Add(BoundedSimplexProjection.Project(vertex, lower, upper));
        }

        foreach (double[] startingWeights in startingPoints)
        {
            double[] weights = OptimizeFromStart(
                startingWeights,
                excessReturns,
                covariance,
                lower,
                upper,
                maxIterations,
                tolerance);

            double sharpe = CalculateSharpe(
                weights,
                excessReturns,
                covariance);

            if (sharpe > bestSharpe)
            {
                bestSharpe = sharpe;
                bestWeights = weights;
            }
        }

        return bestWeights;
    }

    private static double[] OptimizeFromStart(
        double[] startingWeights,
        double[] excessReturns,
        double[,] covariance,
        double[] lower,
        double[] upper,
        int maxIterations,
        double tolerance)
    {
        int n = startingWeights.Length;
        double[] weights = (double[])startingWeights.Clone();

        for (int iteration = 0; iteration < maxIterations; iteration++)
        {
            double variance = CalculateVariance(weights, covariance);

            if (variance <= 1e-24)
                break;

            double volatility = Math.Sqrt(variance);
            double excessReturn = Dot(weights, excessReturns);

            var covarianceWeights = new double[n];

            for (int i = 0; i < n; i++)
            {
                for (int j = 0; j < n; j++)
                    covarianceWeights[i] += covariance[i, j] * weights[j];
            }

            var gradient = new double[n];

            for (int i = 0; i < n; i++)
            {
                gradient[i] =
                    excessReturns[i] / volatility -
                    excessReturn * covarianceWeights[i] /
                    (volatility * volatility * volatility);
            }

            double gradientNorm = Math.Sqrt(Dot(gradient, gradient));

            if (!double.IsFinite(gradientNorm) || gradientNorm <= tolerance)
                break;

            double currentSharpe = excessReturn / volatility;
            double stepSize = 1.0 / gradientNorm;
            bool accepted = false;
            double[] nextWeights = weights;

            for (int lineSearch = 0; lineSearch < 60; lineSearch++)
            {
                var candidate = new double[n];

                for (int i = 0; i < n; i++)
                    candidate[i] = weights[i] + stepSize * gradient[i];

                candidate = BoundedSimplexProjection.Project(candidate, lower, upper);

                double candidateSharpe = CalculateSharpe(
                    candidate,
                    excessReturns,
                    covariance);

                if (candidateSharpe > currentSharpe + 1e-14)
                {
                    nextWeights = candidate;
                    accepted = true;
                    break;
                }

                stepSize *= 0.5;
            }

            if (!accepted)
                break;

            double maxDifference = 0;

            for (int i = 0; i < n; i++)
            {
                maxDifference = Math.Max(
                    maxDifference,
                    Math.Abs(nextWeights[i] - weights[i]));
            }

            weights = nextWeights;

            if (maxDifference <= tolerance)
                break;
        }

        return weights;
    }

    private static double CalculateSharpe(
        double[] weights,
        double[] excessReturns,
        double[,] covariance)
    {
        double variance = CalculateVariance(weights, covariance);

        if (variance <= 1e-24)
            return double.NegativeInfinity;

        return Dot(weights, excessReturns) / Math.Sqrt(variance);
    }

    private static double CalculateVariance(
        double[] weights,
        double[,] covariance)
    {
        double variance = 0;

        for (int i = 0; i < weights.Length; i++)
        {
            for (int j = 0; j < weights.Length; j++)
                variance += weights[i] * covariance[i, j] * weights[j];
        }

        return variance;
    }

    private static double Dot(double[] left, double[] right)
    {
        double result = 0;

        for (int i = 0; i < left.Length; i++)
            result += left[i] * right[i];

        return result;
    }
}



