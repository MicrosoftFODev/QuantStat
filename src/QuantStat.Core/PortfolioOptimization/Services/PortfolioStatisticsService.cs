using QuantStat.Core.PortfolioOptimization.Models;

namespace QuantStat.Core.PortfolioOptimization.Services;

public sealed class PortfolioStatisticsService
{
    public PortfolioReturnDataset BuildDataset(
        IReadOnlyList<HistoricalPrice> prices,
        IReadOnlyList<string> selectedSymbols,
        int tradingDaysPerYear = 252)
    {
        ArgumentNullException.ThrowIfNull(prices);
        ArgumentNullException.ThrowIfNull(selectedSymbols);

        if (selectedSymbols.Count < 2)
            throw new ArgumentException(
                "At least two assets must be selected.",
                nameof(selectedSymbols));

        if (tradingDaysPerYear <= 0)
            throw new ArgumentOutOfRangeException(
                nameof(tradingDaysPerYear));

        string[] symbols = selectedSymbols
            .Select(x => x.Trim().ToUpperInvariant())
            .ToArray();

        if (symbols.Any(string.IsNullOrWhiteSpace))
            throw new ArgumentException("Symbols cannot be empty.");

        if (symbols.Distinct(StringComparer.OrdinalIgnoreCase).Count()
            != symbols.Length)
            throw new ArgumentException("Duplicate symbols are not allowed.");

        var symbolSet = symbols.ToHashSet(
            StringComparer.OrdinalIgnoreCase);

        var priceMap = new Dictionary<string, Dictionary<DateOnly, double>>(
            StringComparer.OrdinalIgnoreCase);

        foreach (string symbol in symbols)
            priceMap[symbol] = [];

        foreach (HistoricalPrice price in prices)
        {
            string symbol = price.Symbol.Trim().ToUpperInvariant();

            if (!symbolSet.Contains(symbol))
                continue;

            if (!double.IsFinite(price.AdjustedClose) ||
                price.AdjustedClose <= 0)
            {
                throw new ArgumentException(
                    $"Invalid adjusted closing price for {symbol} on {price.Date}.");
            }

            if (!priceMap[symbol].TryAdd(
                price.Date,
                price.AdjustedClose))
            {
                throw new ArgumentException(
                    $"Duplicate price observation for {symbol} on {price.Date}.");
            }
        }

        foreach (string symbol in symbols)
        {
            if (priceMap[symbol].Count < 2)
                throw new ArgumentException(
                    $"Insufficient historical prices for {symbol}.");
        }

        // Union of all observed market dates.
        // A daily return is accepted only when every asset has
        // prices on both consecutive dates in this calendar.
        DateOnly[] marketDates = priceMap.Values
            .SelectMany(x => x.Keys)
            .Distinct()
            .OrderBy(x => x)
            .ToArray();

        var returnDates = new List<DateOnly>();
        var returnRows = new List<double[]>();

        for (int dateIndex = 1;
             dateIndex < marketDates.Length;
             dateIndex++)
        {
            DateOnly previousDate = marketDates[dateIndex - 1];
            DateOnly currentDate = marketDates[dateIndex];

            var row = new double[symbols.Length];
            bool complete = true;

            for (int assetIndex = 0;
                 assetIndex < symbols.Length;
                 assetIndex++)
            {
                var assetPrices = priceMap[symbols[assetIndex]];

                if (!assetPrices.TryGetValue(previousDate, out double previous) ||
                    !assetPrices.TryGetValue(currentDate, out double current))
                {
                    complete = false;
                    break;
                }

                row[assetIndex] = (current - previous) / previous;

                if (!double.IsFinite(row[assetIndex]))
                {
                    throw new ArgumentException(
                        $"Invalid daily return for {symbols[assetIndex]}.");
                }
            }

            if (complete)
            {
                returnDates.Add(currentDate);
                returnRows.Add(row);
            }
        }

        if (returnRows.Count < 2)
            throw new ArgumentException(
                "At least two complete daily return observations are required.");

        int assetCount = symbols.Length;
        int observationCount = returnRows.Count;

        var expectedReturns = new double[assetCount];

        for (int asset = 0; asset < assetCount; asset++)
        {
            double sum = 0;

            for (int observation = 0;
                 observation < observationCount;
                 observation++)
            {
                sum += returnRows[observation][asset];
            }

            expectedReturns[asset] =
                sum / observationCount * tradingDaysPerYear;
        }

        var covariance = new double[assetCount, assetCount];

        for (int i = 0; i < assetCount; i++)
        {
            for (int j = i; j < assetCount; j++)
            {
                double sum = 0;

                for (int observation = 0;
                     observation < observationCount;
                     observation++)
                {
                    double deviationI =
                        returnRows[observation][i] -
                        expectedReturns[i] / tradingDaysPerYear;

                    double deviationJ =
                        returnRows[observation][j] -
                        expectedReturns[j] / tradingDaysPerYear;

                    sum += deviationI * deviationJ;
                }

                double annualCovariance =
                    sum / (observationCount - 1) * tradingDaysPerYear;

                covariance[i, j] = annualCovariance;
                covariance[j, i] = annualCovariance;
            }
        }

        return new PortfolioReturnDataset
        {
            Symbols = symbols,
            Dates = returnDates,
            DailyReturns = returnRows.ToArray(),
            AnnualizedExpectedReturns = expectedReturns,
            AnnualizedCovarianceMatrix = covariance,
            TradingDaysPerYear = tradingDaysPerYear
        };
    }
}
