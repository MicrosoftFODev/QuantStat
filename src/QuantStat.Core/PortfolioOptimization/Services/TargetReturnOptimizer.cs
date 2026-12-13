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
        {
            throw new ArgumentException("Dataset dimensions are invalid.");
        }

        double[] lower = minimumWeights?.ToArray() ?? new double[n];
        double[] upper = maximumWeights?.ToArray()
            ?? Enumerable.Repeat(1.0, n).ToArray();

        if (lower.Length != n || upper.Length != n)
            throw new ArgumentException("Weight constraint dimensions are invalid.");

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

        using var solver = new OsqpPortfolioSolver(
            covariance,
            expectedReturns,
            lower,
            upper,
            hasTargetReturn: true);

        return solver.Solve(targetReturnAnnual);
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
            .OrderBy(i => ascending
                ? expectedReturns[i]
                : -expectedReturns[i]);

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
