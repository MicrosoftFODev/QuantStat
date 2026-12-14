using QuantStat.Core.PortfolioOptimization.Models;

namespace QuantStat.Core.PortfolioOptimization.Services;

public sealed class FeasiblePortfolioSampler
{
    private readonly PortfolioMetricsCalculator _metricsCalculator = new();

    public IReadOnlyList<FeasiblePortfolioPoint> Sample(
        PortfolioReturnDataset dataset,
        double riskFreeRateAnnual,
        IReadOnlyList<double> minimumWeights,
        IReadOnlyList<double> maximumWeights,
        int sampleCount = 300,
        int seed = 42,
        string currency = "USD")
    {
        ArgumentNullException.ThrowIfNull(dataset);
        ArgumentNullException.ThrowIfNull(minimumWeights);
        ArgumentNullException.ThrowIfNull(maximumWeights);

        if (sampleCount <= 0)
            throw new ArgumentOutOfRangeException(nameof(sampleCount));

        sampleCount = Math.Min(sampleCount, 300);

        int assetCount = dataset.Symbols.Count;

        if (assetCount == 0 ||
            minimumWeights.Count != assetCount ||
            maximumWeights.Count != assetCount)
            throw new ArgumentException("Sampling dimensions are invalid.");

        var random = new Random(seed);
        var results = new List<FeasiblePortfolioPoint>(sampleCount);

        for (int sample = 0; sample < sampleCount; sample++)
        {
            var rawWeights = new double[assetCount];
            double sum = 0;

            // Generate a random allocation from a uniform Dirichlet distribution.
            for (int i = 0; i < assetCount; i++)
            {
                rawWeights[i] = -Math.Log(
                    Math.Max(random.NextDouble(), double.Epsilon));

                sum += rawWeights[i];
            }

            for (int i = 0; i < assetCount; i++)
                rawWeights[i] /= sum;

            double[] weights = BoundedSimplexProjection.Project(
                rawWeights,
                minimumWeights,
                maximumWeights,
                maxBisectionIterations: 60);

            results.Add(new FeasiblePortfolioPoint
            {
                Metrics = _metricsCalculator.Calculate(
                    dataset,
                    weights,
                    riskFreeRateAnnual,
                    currency)
            });
        }

        return results;
    }
}
