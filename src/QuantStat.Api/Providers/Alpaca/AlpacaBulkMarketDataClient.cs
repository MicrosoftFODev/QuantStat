using System.Globalization;
using System.Net;
using System.Text.Json;

namespace QuantStat.Api.Providers.Alpaca;

public sealed class AlpacaBulkMarketDataClient
{
    private const int PageLimit = 10000;
    private const int MaximumAttempts = 4;

    private readonly HttpClient _httpClient;
    private readonly string _feed;
    private readonly int _batchSize;

    public AlpacaBulkMarketDataClient(
        HttpClient httpClient,
        IConfiguration configuration)
    {
        _httpClient = httpClient;

        _feed = (
            configuration["MarketData:AlpacaFeed"] ?? "iex"
        ).Trim().ToLowerInvariant();

        if (_feed is not ("iex" or "sip" or "otc"))
        {
            throw new InvalidOperationException(
                $"Unsupported Alpaca stock feed: {_feed}");
        }

        _batchSize = int.TryParse(
            configuration["MarketData:BatchSize"],
            out int configuredBatchSize)
                ? Math.Clamp(configuredBatchSize, 1, 200)
                : 50;
    }

    public async Task<IReadOnlyDictionary<string, IReadOnlyList<AlpacaDailyBar>>>
        GetDailyBarsAsync(
            IEnumerable<string> symbols,
            DateOnly startDate,
            DateOnly endDate,
            string adjustment,
            CancellationToken cancellationToken = default)
    {
        if (startDate > endDate)
        {
            throw new ArgumentException(
                "Start date must not be after end date.");
        }

        if (adjustment is not ("raw" or "all"))
        {
            throw new ArgumentException(
                "Adjustment must be 'raw' or 'all'.",
                nameof(adjustment));
        }

        string[] normalizedSymbols = symbols
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => x.Trim().ToUpperInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(x => x, StringComparer.OrdinalIgnoreCase)
            .ToArray();

        if (normalizedSymbols.Length == 0)
        {
            return new Dictionary<string, IReadOnlyList<AlpacaDailyBar>>();
        }

        if (normalizedSymbols.Any(x => x.Contains(',')))
        {
            throw new ArgumentException(
                "A symbol cannot contain a comma.",
                nameof(symbols));
        }

        var results = new Dictionary<string, List<AlpacaDailyBar>>(
            StringComparer.OrdinalIgnoreCase);

        foreach (string[] batch in normalizedSymbols.Chunk(_batchSize))
        {
            cancellationToken.ThrowIfCancellationRequested();

            await FetchBatchAsync(
                batch,
                startDate,
                endDate,
                adjustment,
                results,
                cancellationToken);
        }

        return results.ToDictionary(
            x => x.Key,
            x => (IReadOnlyList<AlpacaDailyBar>)x.Value
                .OrderBy(bar => bar.Timestamp)
                .ToArray(),
            StringComparer.OrdinalIgnoreCase);
    }

    private async Task FetchBatchAsync(
        string[] symbols,
        DateOnly startDate,
        DateOnly endDate,
        string adjustment,
        Dictionary<string, List<AlpacaDailyBar>> results,
        CancellationToken cancellationToken)
    {
        string encodedSymbols = Uri.EscapeDataString(
            string.Join(",", symbols));

        string? pageToken = null;

        while (true)
        {
            string requestUri =
                "v2/stocks/bars" +
                $"?symbols={encodedSymbols}" +
                "&timeframe=1Day" +
                $"&start={startDate:yyyy-MM-dd}" +
                $"&end={endDate:yyyy-MM-dd}" +
                $"&limit={PageLimit}" +
                $"&adjustment={adjustment}" +
                $"&feed={_feed}" +
                "&sort=asc";

            if (!string.IsNullOrWhiteSpace(pageToken))
            {
                requestUri +=
                    "&page_token=" +
                    Uri.EscapeDataString(pageToken);
            }

            using JsonDocument document =
                await SendRequestAsync(
                    requestUri,
                    cancellationToken);

            JsonElement root = document.RootElement;

            if (root.TryGetProperty(
                "bars",
                out JsonElement barsBySymbol) &&
                barsBySymbol.ValueKind == JsonValueKind.Object)
            {
                foreach (JsonProperty symbolBars
                    in barsBySymbol.EnumerateObject())
                {
                    string symbol =
                        symbolBars.Name.ToUpperInvariant();

                    if (!results.TryGetValue(
                        symbol,
                        out List<AlpacaDailyBar>? symbolResults))
                    {
                        symbolResults = [];
                        results[symbol] = symbolResults;
                    }

                    if (symbolBars.Value.ValueKind !=
                        JsonValueKind.Array)
                    {
                        continue;
                    }

                    foreach (JsonElement bar
                        in symbolBars.Value.EnumerateArray())
                    {
                        symbolResults.Add(ParseBar(symbol, bar));
                    }
                }
            }

            pageToken = null;

            if (root.TryGetProperty(
                "next_page_token",
                out JsonElement token) &&
                token.ValueKind == JsonValueKind.String)
            {
                pageToken = token.GetString();
            }

            if (string.IsNullOrWhiteSpace(pageToken))
            {
                break;
            }
        }
    }

    private async Task<JsonDocument> SendRequestAsync(
        string requestUri,
        CancellationToken cancellationToken)
    {
        for (int attempt = 1; attempt <= MaximumAttempts; attempt++)
        {
            using var request = new HttpRequestMessage(
                HttpMethod.Get,
                requestUri);

            HttpResponseMessage response;

            try
            {
                response = await _httpClient.SendAsync(
                    request,
                    HttpCompletionOption.ResponseHeadersRead,
                    cancellationToken);
            }
            catch (HttpRequestException) when (
                attempt < MaximumAttempts)
            {
                await Task.Delay(
                    TimeSpan.FromSeconds(Math.Pow(2, attempt)),
                    cancellationToken);

                continue;
            }

            using (response)
            {
                if (response.IsSuccessStatusCode)
                {
                    await using Stream stream =
                        await response.Content.ReadAsStreamAsync(
                            cancellationToken);

                    return await JsonDocument.ParseAsync(
                        stream,
                        cancellationToken: cancellationToken);
                }

                bool retryable =
                    response.StatusCode == HttpStatusCode.TooManyRequests ||
                    (int)response.StatusCode >= 500;

                string body = await response.Content.ReadAsStringAsync(
                    cancellationToken);

                if (!retryable || attempt == MaximumAttempts)
                {
                    throw new InvalidOperationException(
                        $"Alpaca bulk bars request failed " +
                        $"({(int)response.StatusCode}): {body}");
                }

                TimeSpan delay = TimeSpan.FromSeconds(
                    Math.Pow(2, attempt));

                await Task.Delay(delay, cancellationToken);
            }
        }

        throw new InvalidOperationException(
            "Alpaca request failed after all retry attempts.");
    }

    private static AlpacaDailyBar ParseBar(
        string symbol,
        JsonElement bar)
    {
        string timestampText = bar
            .GetProperty("t")
            .GetString()
            ?? throw new InvalidOperationException(
                $"Missing timestamp for {symbol}.");

        DateTimeOffset timestamp = DateTimeOffset.Parse(
            timestampText,
            CultureInfo.InvariantCulture,
            DateTimeStyles.AssumeUniversal);

        decimal volume = bar.GetProperty("v").GetDecimal();

        return new AlpacaDailyBar
        {
            Symbol = symbol,
            Timestamp = timestamp,
            PriceDate = DateOnly.FromDateTime(
                timestamp.UtcDateTime),
            Open = bar.GetProperty("o").GetDecimal(),
            High = bar.GetProperty("h").GetDecimal(),
            Low = bar.GetProperty("l").GetDecimal(),
            Close = bar.GetProperty("c").GetDecimal(),
            Volume = checked((long)decimal.Truncate(volume))
        };
    }
}

public sealed record AlpacaDailyBar
{
    public required string Symbol { get; init; }

    public required DateTimeOffset Timestamp { get; init; }

    public required DateOnly PriceDate { get; init; }

    public required decimal Open { get; init; }

    public required decimal High { get; init; }

    public required decimal Low { get; init; }

    public required decimal Close { get; init; }

    public required long Volume { get; init; }
}
