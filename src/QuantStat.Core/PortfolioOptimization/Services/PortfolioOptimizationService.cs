using QuantStat.Core.PortfolioOptimization.Models;

namespace QuantStat.Core.PortfolioOptimization.Services;

public sealed class PortfolioOptimizationService
{
    private readonly MinimumVarianceOptimizer _minimumVarianceOptimizer = new();
    private readonly TargetReturnOptimizer _targetReturnOptimizer = new();
    private readonly MaximumReturnOptimizer _maximumReturnOptimizer = new();
    private readonly MaximumSharpeOptimizer _maximumSharpeOptimizer = new();
    private readonly PortfolioMetricsCalculator _metricsCalculator = new();
    private readonly EfficientFrontierOptimizer _efficientFrontierOptimizer = new();
    private readonly FeasiblePortfolioSampler _feasiblePortfolioSampler = new();

    public PortfolioOptimizationResult Optimize(
        PortfolioReturnDataset dataset,
        IReadOnlyList<PortfolioAsset> assets,
        PortfolioOptimizationRequest request)
    {
        ArgumentNullException.ThrowIfNull(dataset);
        ArgumentNullException.ThrowIfNull(assets);
        ArgumentNullException.ThrowIfNull(request);


        if (!request.Symbols.SequenceEqual(
                dataset.Symbols,
                StringComparer.OrdinalIgnoreCase))
            throw new ArgumentException(
                "Request symbols do not match the return dataset.");

        if (assets.Count != dataset.Symbols.Count)
            throw new ArgumentException(
                "Asset metadata does not match the return dataset.");

        if (request.TradingDaysPerYear != dataset.TradingDaysPerYear)
            throw new ArgumentException(
                "Trading-day annualization does not match the dataset.");

        var assetMap = assets.ToDictionary(
            x => x.Symbol,
            StringComparer.OrdinalIgnoreCase);

        if (assetMap.Count != dataset.Symbols.Count)
            throw new ArgumentException(
                "Duplicate asset metadata was supplied.");

        foreach (string symbol in dataset.Symbols)
        {
            if (!assetMap.ContainsKey(symbol))
                throw new ArgumentException($"Missing metadata for {symbol}.");
        }

        // Validate and map per-asset constraints.
        var constraintMap = new Dictionary<string, PortfolioWeightConstraint>(
            StringComparer.OrdinalIgnoreCase);

        foreach (PortfolioWeightConstraint constraint in request.WeightConstraints)
        {
            if (string.IsNullOrWhiteSpace(constraint.Symbol))
                throw new ArgumentException(
                    "Weight constraint symbols cannot be empty.");

            if (!constraintMap.TryAdd(constraint.Symbol.Trim(), constraint))
                throw new ArgumentException(
                    $"Duplicate weight constraint for {constraint.Symbol}.");

            if (!dataset.Symbols.Contains(
                    constraint.Symbol,
                    StringComparer.OrdinalIgnoreCase))
                throw new ArgumentException(
                    $"Weight constraint references an unselected asset: {constraint.Symbol}.");

            if (!double.IsFinite(constraint.MinimumWeight) ||
                !double.IsFinite(constraint.MaximumWeight) ||
                constraint.MinimumWeight < 0 ||
                constraint.MaximumWeight > 1 ||
                constraint.MinimumWeight > constraint.MaximumWeight)
            {
                throw new ArgumentException(
                    $"Invalid weight bounds for {constraint.Symbol}.");
            }
        }

        double[] minimumWeights = dataset.Symbols
            .Select(symbol => constraintMap.TryGetValue(symbol, out var constraint)
                ? constraint.MinimumWeight
                : 0.0)
            .ToArray();

        double[] maximumWeights = dataset.Symbols
            .Select(symbol => constraintMap.TryGetValue(symbol, out var constraint)
                ? constraint.MaximumWeight
                : 1.0)
            .ToArray();

        // Validate that at least one fully invested allocation is possible.
        _ = BoundedSimplexProjection.Project(
            Enumerable.Repeat(1.0 / dataset.Symbols.Count, dataset.Symbols.Count)
                .ToArray(),
            minimumWeights,
            maximumWeights);

        string[] currencies = dataset.Symbols
            .Select(symbol => assetMap[symbol].Currency.Trim().ToUpperInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();

        if (currencies.Length != 1 || string.IsNullOrWhiteSpace(currencies[0]))
            throw new ArgumentException(
                "All portfolio assets must use the same supported currency.");

        string currency = currencies[0];

        double riskFreeRate = request.RiskFreeRateAnnual;

        double[] maximumSharpeWeights = _maximumSharpeOptimizer.Optimize(
            dataset,
            riskFreeRate,
            request.MaxIterations,
            request.Tolerance,
            minimumWeights,
            maximumWeights);

        double[] minimumVarianceWeights = _minimumVarianceOptimizer.Optimize(
            dataset,
            request.MaxIterations,
            request.Tolerance,
            minimumWeights,
            maximumWeights);

        double[] maximumReturnWeights = _maximumReturnOptimizer.Optimize(
            dataset,
            minimumWeights,
            maximumWeights);

        IReadOnlyList<EfficientFrontierPoint> efficientFrontier =
            _efficientFrontierOptimizer.Optimize(
                dataset,
                assets,
                riskFreeRate,
                minimumWeights,
                maximumWeights,
                currency: currency);

        IReadOnlyList<FeasiblePortfolioPoint> feasiblePortfolios =
            _feasiblePortfolioSampler.Sample(
                dataset,
                riskFreeRate,
                minimumWeights,
                maximumWeights,
                currency: currency);
        // Comparison benchmark only: equal weights are not optimized
        // and are not subject to user-defined allocation constraints.
        double[] equalWeights = Enumerable
            .Repeat(1.0 / dataset.Symbols.Count, dataset.Symbols.Count)
            .ToArray();

        OptimizedPortfolio CreatePortfolio(
            string strategy,
            double[] weights)
        {
            var allocations = new List<PortfolioAllocation>();

            for (int i = 0; i < dataset.Symbols.Count; i++)
            {
                PortfolioAsset asset = assetMap[dataset.Symbols[i]];

                allocations.Add(new PortfolioAllocation
                {
                    Symbol = asset.Symbol,
                    Name = asset.Name,
                    Sector = asset.Sector,
                    Weight = weights[i]
                });
            }

            return new OptimizedPortfolio
            {
                Strategy = strategy,
                Allocations = allocations,
                Metrics = _metricsCalculator.Calculate(
                    dataset,
                    weights,
                    riskFreeRate,
                    currency)
            };
        }

        return new PortfolioOptimizationResult
        {
            StartDate = dataset.Dates.Min(),
            EndDate = dataset.Dates.Max(),
            ObservationCount = dataset.Dates.Count,
            AssetCount = dataset.Symbols.Count,
            Currency = currency,
            MaximumSharpe = CreatePortfolio(
                "Maximum Sharpe",
                maximumSharpeWeights),
            MinimumVariance = CreatePortfolio(
                "Minimum Variance",
                minimumVarianceWeights),
            MaximumReturn = CreatePortfolio(
                "Maximum Expected Return",
                maximumReturnWeights),
            EqualWeightBenchmark = CreatePortfolio(
                "Equal Weight Benchmark",
                equalWeights),
            EfficientFrontier = efficientFrontier,
            FeasiblePortfolios = feasiblePortfolios
        };
    }
}










