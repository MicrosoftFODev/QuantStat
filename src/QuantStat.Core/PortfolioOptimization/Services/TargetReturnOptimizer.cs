using QuantStat.Core.PortfolioOptimization.Models;

namespace QuantStat.Core.PortfolioOptimization.Services;

public sealed class TargetReturnOptimizer
{
    public double[] Optimize(
        PortfolioReturnDataset dataset,
        double targetReturnAnnual,
        int maxIterations = 10_000,
        double tolerance = 1e-10,
        IReadOnlyList<double>? minimumWeights = null,
        IReadOnlyList<double>? maximumWeights = null)
    {
        ArgumentNullException.ThrowIfNull(dataset);

        if (!double.IsFinite(targetReturnAnnual))
            throw new ArgumentOutOfRangeException(nameof(targetReturnAnnual));

        if (maxIterations <= 0)
            throw new ArgumentOutOfRangeException(nameof(maxIterations));

        if (!double.IsFinite(tolerance) || tolerance <= 0)
            throw new ArgumentOutOfRangeException(nameof(tolerance));

        int n = dataset.Symbols.Count;
        double[] expectedReturns = dataset.AnnualizedExpectedReturns;
        double[,] covariance = dataset.AnnualizedCovarianceMatrix;

        if (n < 2 ||
            expectedReturns.Length != n ||
            covariance.GetLength(0) != n ||
            covariance.GetLength(1) != n)
            throw new ArgumentException("Dataset dimensions are invalid.");

        if (expectedReturns.Any(x => !double.IsFinite(x)))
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
        }

        double[] lower = minimumWeights?.ToArray() ?? new double[n];
        double[] upper = maximumWeights?.ToArray()
            ?? Enumerable.Repeat(1.0, n).ToArray();

        if (lower.Length != n || upper.Length != n)
            throw new ArgumentException("Weight constraint dimensions are invalid.");

        // Validate bounds and feasibility of the bounded simplex.
        double[] equalWeights = Enumerable.Repeat(1.0 / n, n).ToArray();

        _ = BoundedSimplexProjection.Project(equalWeights, lower, upper);

        double minimumReturn = CalculateExtremeReturn(
            expectedReturns, lower, upper, ascending: true);

        double maximumReturn = CalculateExtremeReturn(
            expectedReturns, lower, upper, ascending: false);

        const double feasibilityTolerance = 1e-10;

        if (targetReturnAnnual < minimumReturn - feasibilityTolerance ||
            targetReturnAnnual > maximumReturn + feasibilityTolerance)
        {
            throw new ArgumentOutOfRangeException(
                nameof(targetReturnAnnual),
                $"Target return must be between {minimumReturn:P4} and {maximumReturn:P4} " +
                "under the specified weight constraints.");
        }

        double covarianceNormSquared = 0;

        for (int i = 0; i < n; i++)
        {
            for (int j = 0; j < n; j++)
                covarianceNormSquared += covariance[i, j] * covariance[i, j];
        }

        double[] weights = ProjectToConstraints(
            equalWeights,
            expectedReturns,
            targetReturnAnnual,
            lower,
            upper);

        if (covarianceNormSquared <= 1e-30)
            return weights;

        double stepSize = 1.0 / (2.0 * Math.Sqrt(covarianceNormSquared));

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

            double[] nextWeights = ProjectToConstraints(
                candidate,
                expectedReturns,
                targetReturnAnnual,
                lower,
                upper);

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

        double achievedReturn = Dot(weights, expectedReturns);

        if (Math.Abs(achievedReturn - targetReturnAnnual) > 1e-9)
            throw new InvalidOperationException(
                "Target-return optimization did not converge to a feasible portfolio.");

        return weights;
    }

    private static double[] ProjectToConstraints(
        double[] values,
        double[] expectedReturns,
        double targetReturn,
        double[] lower,
        double[] upper)
    {
        int n = values.Length;
        double returnNormSquared = expectedReturns.Sum(x => x * x);

        if (returnNormSquared <= 1e-30)
        {
            if (Math.Abs(targetReturn) > 1e-10)
                throw new ArgumentException("The requested return is infeasible.");

            return BoundedSimplexProjection.Project(values, lower, upper);
        }

        // Dykstra's algorithm: bounded simplex intersected with
        // the target-return hyperplane.
        var simplexCorrection = new double[n];
        var hyperplaneCorrection = new double[n];

        double[] current = (double[])values.Clone();

        const double projectionTolerance = 1e-12;

        for (int iteration = 0; iteration < 20_000; iteration++)
        {
            var simplexInput = new double[n];

            for (int i = 0; i < n; i++)
                simplexInput[i] = current[i] + simplexCorrection[i];

            double[] simplexProjection =
                BoundedSimplexProjection.Project(simplexInput, lower, upper);

            for (int i = 0; i < n; i++)
                simplexCorrection[i] =
                    simplexInput[i] - simplexProjection[i];

            var hyperplaneInput = new double[n];

            for (int i = 0; i < n; i++)
                hyperplaneInput[i] =
                    simplexProjection[i] + hyperplaneCorrection[i];

            double returnDifference =
                targetReturn - Dot(hyperplaneInput, expectedReturns);

            double adjustment = returnDifference / returnNormSquared;

            var next = new double[n];

            for (int i = 0; i < n; i++)
            {
                next[i] =
                    hyperplaneInput[i] + adjustment * expectedReturns[i];

                hyperplaneCorrection[i] =
                    hyperplaneInput[i] - next[i];
            }

            double difference = 0;

            for (int i = 0; i < n; i++)
            {
                difference = Math.Max(
                    difference,
                    Math.Abs(next[i] - current[i]));
            }

            current = next;

            bool boundsSatisfied = true;

            for (int i = 0; i < n; i++)
            {
                if (current[i] < lower[i] - projectionTolerance ||
                    current[i] > upper[i] + projectionTolerance)
                {
                    boundsSatisfied = false;
                    break;
                }
            }

            if (difference <= projectionTolerance &&
                Math.Abs(current.Sum() - 1.0) <= projectionTolerance &&
                Math.Abs(Dot(current, expectedReturns) - targetReturn)
                    <= projectionTolerance &&
                boundsSatisfied)
            {
                return current;
            }
        }

        throw new InvalidOperationException(
            "Could not project weights onto the target-return constraints.");
    }

    private static double CalculateExtremeReturn(
        double[] expectedReturns,
        double[] lower,
        double[] upper,
        bool ascending)
    {
        double[] weights = (double[])lower.Clone();
        double remaining = 1.0 - weights.Sum();

        var order = Enumerable.Range(0, expectedReturns.Length)
            .OrderBy(i => ascending ? expectedReturns[i] : -expectedReturns[i]);

        foreach (int i in order)
        {
            double allocation = Math.Min(
                remaining,
                upper[i] - weights[i]);

            weights[i] += allocation;
            remaining -= allocation;

            if (remaining <= 1e-12)
                break;
        }

        if (remaining > 1e-9)
            throw new ArgumentException("Weight constraints are infeasible.");

        return Dot(weights, expectedReturns);
    }

    private static double Dot(double[] left, double[] right)
    {
        double result = 0;

        for (int i = 0; i < left.Length; i++)
            result += left[i] * right[i];

        return result;
    }
}
