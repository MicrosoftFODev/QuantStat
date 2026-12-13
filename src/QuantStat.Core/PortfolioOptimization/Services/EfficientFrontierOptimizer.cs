using QuantStat.Core.PortfolioOptimization.Models;

namespace QuantStat.Core.PortfolioOptimization.Services;

public sealed class EfficientFrontierOptimizer
{
    private readonly TargetReturnOptimizer _targetReturnOptimizer = new();
    private readonly PortfolioMetricsCalculator _metricsCalculator = new();
    private readonly MinimumVarianceOptimizer _minimumVarianceOptimizer = new();
    private readonly MaximumReturnOptimizer _maximumReturnOptimizer = new();

    public IReadOnlyList<EfficientFrontierPoint> Optimize(
        PortfolioReturnDataset dataset,
        IReadOnlyList<PortfolioAsset> assets,
        double riskFreeRateAnnual,
        IReadOnlyList<double>? minimumWeights = null,
        IReadOnlyList<double>? maximumWeights = null,
        int pointCount = 50,
        int maxIterations = 10_000,
        double tolerance = 1e-10,
        string currency = "USD")
    {
        ArgumentNullException.ThrowIfNull(dataset);
        ArgumentNullException.ThrowIfNull(assets);

        if (assets.Count != dataset.Symbols.Count)
            throw new ArgumentException("Asset metadata does not match the dataset.");

        if (pointCount < 2)
            throw new ArgumentOutOfRangeException(nameof(pointCount));

        var assetMap = assets.ToDictionary(
            x => x.Symbol,
            StringComparer.OrdinalIgnoreCase);

        foreach (string symbol in dataset.Symbols)
        {
            if (!assetMap.ContainsKey(symbol))
                throw new ArgumentException($"Missing asset metadata for {symbol}.");
        }

        double[] minimumVarianceWeights =
            _minimumVarianceOptimizer.Optimize(
                dataset,
                maxIterations,
                tolerance,
                minimumWeights,
                maximumWeights);

        PortfolioMetrics minimumVarianceMetrics =
            _metricsCalculator.Calculate(
                dataset,
                minimumVarianceWeights,
                riskFreeRateAnnual,
                currency);

        double[] maximumReturnWeights =
            _maximumReturnOptimizer.Optimize(
                dataset,
                minimumWeights ?? Enumerable.Repeat(0.0, dataset.Symbols.Count).ToArray(),
                maximumWeights ?? Enumerable.Repeat(1.0, dataset.Symbols.Count).ToArray());

        PortfolioMetrics maximumReturnMetrics =
            _metricsCalculator.Calculate(
                dataset,
                maximumReturnWeights,
                riskFreeRateAnnual,
                currency);

        double minimumReturn =
            minimumVarianceMetrics.ExpectedReturnAnnual;

        double maximumReturn =
            maximumReturnMetrics.ExpectedReturnAnnual;

        var points = new List<EfficientFrontierPoint>(pointCount);

        for (int i = 0; i < pointCount; i++)
        {
            double fraction = (double)i / (pointCount - 1);

            double targetReturn =
                minimumReturn + fraction * (maximumReturn - minimumReturn);

            double[] weights;

            if (i == 0)
            {
                weights = minimumVarianceWeights;
            }
            else
            {
                weights = _targetReturnOptimizer.Optimize(
                    dataset,
                    targetReturn,
                    maxIterations,
                    tolerance,
                    minimumWeights,
                    maximumWeights);
            }

            PortfolioMetrics metrics = _metricsCalculator.Calculate(
                dataset,
                weights,
                riskFreeRateAnnual,
                currency);

            points.Add(new EfficientFrontierPoint
            {
                TargetReturnAnnual = targetReturn,
                Metrics = metrics,
                Allocations = dataset.Symbols
                    .Select((symbol, index) =>
                    {
                        PortfolioAsset asset = assetMap[symbol];

                        return new PortfolioAllocation
                        {
                            Symbol = asset.Symbol,
                            Name = asset.Name,
                            Sector = asset.Sector,
                            Weight = weights[index]
                        };
                    })
                    .ToArray()
            });
        }

        return points;
    }
}

