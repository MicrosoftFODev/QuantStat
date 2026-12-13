using QuantStat.Core.PortfolioOptimization.Models;

namespace QuantStat.Core.PortfolioOptimization.Services;

public sealed class MinimumVarianceOptimizer
{
    public double[] Optimize(
        PortfolioReturnDataset dataset,
        int maxIterations = 10_000,
        double tolerance = 1e-10,
        IReadOnlyList<double>? minimumWeights = null,
        IReadOnlyList<double>? maximumWeights = null)
    {
        ArgumentNullException.ThrowIfNull(dataset);

        int n = dataset.Symbols.Count;
        double[,] covariance = dataset.AnnualizedCovarianceMatrix;

        if (n < 2)
            throw new ArgumentException("At least two assets are required.");

        if (covariance.GetLength(0) != n || covariance.GetLength(1) != n)
            throw new ArgumentException("Covariance matrix dimensions are invalid.");

        if (maxIterations <= 0)
            throw new ArgumentOutOfRangeException(nameof(maxIterations));

        if (!double.IsFinite(tolerance) || tolerance <= 0)
            throw new ArgumentOutOfRangeException(nameof(tolerance));

        double[] lower = minimumWeights?.ToArray() ?? new double[n];
        double[] upper = maximumWeights?.ToArray() ?? Enumerable.Repeat(1.0, n).ToArray();

        if (lower.Length != n || upper.Length != n)
            throw new ArgumentException("Weight constraint dimensions are invalid.");

        double frobeniusNormSquared = 0;

        for (int i = 0; i < n; i++)
        {
            for (int j = 0; j < n; j++)
            {
                double value = covariance[i, j];

                if (!double.IsFinite(value))
                    throw new ArgumentException("Covariance matrix contains invalid values.");

                if (Math.Abs(value - covariance[j, i]) > 1e-10)
                    throw new ArgumentException("Covariance matrix must be symmetric.");

                frobeniusNormSquared += value * value;
            }
        }

        var equalWeights = Enumerable.Repeat(1.0 / n, n).ToArray();

        if (frobeniusNormSquared <= 1e-30)
            return BoundedSimplexProjection.Project(equalWeights, lower, upper);

        double stepSize = 1.0 / (2.0 * Math.Sqrt(frobeniusNormSquared));

        double[] weights =
            BoundedSimplexProjection.Project(equalWeights, lower, upper);

        for (int iteration = 0; iteration < maxIterations; iteration++)
        {
            var gradient = new double[n];

            for (int i = 0; i < n; i++)
            {
                for (int j = 0; j < n; j++)
                    gradient[i] += 2.0 * covariance[i, j] * weights[j];
            }

            var candidate = new double[n];

            for (int i = 0; i < n; i++)
                candidate[i] = weights[i] - stepSize * gradient[i];

            double[] nextWeights =
                BoundedSimplexProjection.Project(candidate, lower, upper);

            double maxDifference = 0;

            for (int i = 0; i < n; i++)
                maxDifference = Math.Max(
                    maxDifference,
                    Math.Abs(nextWeights[i] - weights[i]));

            weights = nextWeights;

            if (maxDifference <= tolerance)
                return weights;
        }

        return weights;
    }
}
