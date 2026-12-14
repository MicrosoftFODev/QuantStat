namespace QuantStat.Core.PortfolioOptimization.Services;

internal static class BoundedSimplexProjection
{
    public static double[] Project(
        IReadOnlyList<double> values,
        IReadOnlyList<double> minimumWeights,
        IReadOnlyList<double> maximumWeights,
        int maxBisectionIterations = 200)
    {
        ArgumentNullException.ThrowIfNull(values);
        ArgumentNullException.ThrowIfNull(minimumWeights);
        ArgumentNullException.ThrowIfNull(maximumWeights);

        int n = values.Count;

        if (n == 0 || minimumWeights.Count != n || maximumWeights.Count != n)
            throw new ArgumentException("Projection dimensions are invalid.");

        double minimumSum = 0;
        double maximumSum = 0;
        double low = double.PositiveInfinity;
        double high = double.NegativeInfinity;

        for (int i = 0; i < n; i++)
        {
            double value = values[i];
            double minimum = minimumWeights[i];
            double maximum = maximumWeights[i];

            if (!double.IsFinite(value) ||
                !double.IsFinite(minimum) ||
                !double.IsFinite(maximum))
                throw new ArgumentException("Projection values and bounds must be finite.");

            if (minimum < 0 || maximum > 1 || minimum > maximum)
                throw new ArgumentException("Weight bounds must satisfy 0 <= minimum <= maximum <= 1.");

            minimumSum += minimum;
            maximumSum += maximum;

            low = Math.Min(low, value - maximum);
            high = Math.Max(high, value - minimum);
        }

        if (maxBisectionIterations <= 0)
            throw new ArgumentOutOfRangeException(nameof(maxBisectionIterations));

        const double feasibilityTolerance = 1e-12;

        if (minimumSum > 1.0 + feasibilityTolerance ||
            maximumSum < 1.0 - feasibilityTolerance)
            throw new ArgumentException("Weight constraints are infeasible: weights must sum to 100%.");

        for (int iteration = 0; iteration < maxBisectionIterations; iteration++)
        {
            double midpoint = low + (high - low) / 2.0;
            double sum = 0;

            for (int i = 0; i < n; i++)
                sum += Math.Clamp(
                    values[i] - midpoint,
                    minimumWeights[i],
                    maximumWeights[i]);

            if (sum > 1.0)
                low = midpoint;
            else
                high = midpoint;
        }

        double threshold = low + (high - low) / 2.0;

        return Enumerable.Range(0, n)
            .Select(i => Math.Clamp(
                values[i] - threshold,
                minimumWeights[i],
                maximumWeights[i]))
            .ToArray();
    }
}

