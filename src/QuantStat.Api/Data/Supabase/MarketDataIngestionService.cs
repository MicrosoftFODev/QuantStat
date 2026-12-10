using System.Text.Json;
using QuantStat.Api.Providers.Alpaca;

namespace QuantStat.Api.Data.Supabase;

public sealed class MarketDataIngestionService
{
    private const int HistoryBatchSize = 50;
    private const int DatabaseBatchSize = 5000;

    private readonly MarketDataRepository _repository;
    private readonly AlpacaBulkMarketDataClient _alpaca;
    private readonly AlpacaAssetUniverseService _universeService;

    public MarketDataIngestionService(
        MarketDataRepository repository,
        AlpacaBulkMarketDataClient alpaca,
        AlpacaAssetUniverseService universeService)
    {
        _repository = repository;
        _alpaca = alpaca;
        _universeService = universeService;
    }

    // Full Alpaca universe ingestion.
    public async Task<MarketDataIngestionResult> ImportUniverseAsync(
        DateOnly startDate,
        DateOnly endDate,
        string runType = "historical",
        CancellationToken cancellationToken = default,
        int? maxSymbols = null)
    {
        if (maxSymbols.HasValue && maxSymbols.Value <= 0)
            throw new ArgumentOutOfRangeException(nameof(maxSymbols));

        if (startDate > endDate)
            throw new ArgumentException("Invalid ingestion date range.");

        var report = await _universeService.ValidateAsync(
            cancellationToken);

        if (report.ValidatedAssets.Count == 0)
            throw new InvalidOperationException(
                "Alpaca returned no valid instruments.");

        var instruments = report.ValidatedAssets
            .Select(asset => new InstrumentUpsertRecord
            {
                Symbol = asset.Symbol,
                Name = asset.Name,
                Exchange = asset.Exchange,
                AssetClass = "us_equity",
                Currency = "USD"
            })
            .ToArray();

        // Persist metadata independently of historical price availability.
        var instrumentIds = await _repository.UpsertInstrumentsAsync(
            instruments,
            cancellationToken);

        var validInstruments = report.ValidatedAssets
            .Where(x => instrumentIds.ContainsKey(x.Symbol))
            .Take(maxSymbols ?? int.MaxValue)
            .ToArray();

        string metadata = JsonSerializer.Serialize(new
        {
            provider = "Alpaca",
            feed = "configured",
            assetCount = validInstruments.Length,
            historyBatchSize = HistoryBatchSize,
            databaseBatchSize = DatabaseBatchSize,
            adjustmentModes = new[] { "raw", "all" },
            startDate,
            endDate
        });

        Guid runId = await _repository.CreateIngestionRunAsync(
            runType,
            startDate,
            endDate,
            metadata,
            cancellationToken);

        int processed = 0;
        int failed = report.InvalidAssets;
        long inserted = 0;
        long updated = 0;
        int recordsPrepared = 0;

        try
        {
            foreach (var instrumentBatch in validInstruments.Chunk(
                HistoryBatchSize))
            {
                cancellationToken.ThrowIfCancellationRequested();

                string[] symbols = instrumentBatch
                    .Select(x => x.Symbol)
                    .ToArray();

                IReadOnlyDictionary<string, IReadOnlyList<AlpacaDailyBar>> rawBars;
                IReadOnlyDictionary<string, IReadOnlyList<AlpacaDailyBar>> adjustedBars;

                try
                {
                    rawBars = await _alpaca.GetDailyBarsAsync(
                        symbols,
                        startDate,
                        endDate,
                        "raw",
                        cancellationToken);

                    adjustedBars = await _alpaca.GetDailyBarsAsync(
                        symbols,
                        startDate,
                        endDate,
                        "all",
                        cancellationToken);
                }
                catch (Exception exception)
                {
                    // A failed request affects this batch only.
                    foreach (var instrument in instrumentBatch)
                    {
                        failed++;

                        await _repository.LogIngestionErrorAsync(
                            runId,
                            instrument.Symbol,
                            exception.GetType().Name,
                            exception.Message,
                            cancellationToken);
                    }

                    continue;
                }

                var priceRecords = new List<DailyPriceRecord>();

                foreach (var instrument in instrumentBatch)
                {
                    cancellationToken.ThrowIfCancellationRequested();

                    string symbol = instrument.Symbol;

                    try
                    {
                        if (!adjustedBars.TryGetValue(
                                symbol, out var adjusted) ||
                            adjusted.Count == 0)
                        {
                            throw new InvalidOperationException(
                                $"No adjusted daily bars returned for {symbol}.");
                        }

                        rawBars.TryGetValue(symbol, out var raw);

                        var rawByDate = (raw ?? [])
                            .GroupBy(x => x.PriceDate)
                            .ToDictionary(g => g.Key, g => g.Last());

                        Guid instrumentId = instrumentIds[symbol];

                        foreach (var adjustedBar in adjusted)
                        {
                            rawByDate.TryGetValue(
                                adjustedBar.PriceDate,
                                out var rawBar);

                            priceRecords.Add(new DailyPriceRecord
                            {
                                InstrumentId = instrumentId,
                                PriceDate = adjustedBar.PriceDate,

                                RawOpen = rawBar?.Open,
                                RawHigh = rawBar?.High,
                                RawLow = rawBar?.Low,
                                RawClose = rawBar?.Close,
                                RawVolume = rawBar?.Volume,

                                AdjustedOpen = adjustedBar.Open,
                                AdjustedHigh = adjustedBar.High,
                                AdjustedLow = adjustedBar.Low,
                                AdjustedClose = adjustedBar.Close,
                                AdjustedVolume = adjustedBar.Volume
                            });
                        }

                        processed++;
                    }
                    catch (Exception exception)
                    {
                        failed++;

                        await _repository.LogIngestionErrorAsync(
                            runId,
                            symbol,
                            exception.GetType().Name,
                            exception.Message,
                            cancellationToken);
                    }
                }

                // Persist this outer batch before fetching the next one.
                foreach (var databaseBatch in priceRecords.Chunk(
                    DatabaseBatchSize))
                {
                    var result = await _repository.UpsertDailyPricesAsync(
                        databaseBatch,
                        cancellationToken);

                    inserted += result.Inserted;
                    updated += result.Updated;
                }

                recordsPrepared += priceRecords.Count;

                // Only this batch's bars remain in memory.
            }

            string status =
                processed == 0 && failed > 0
                    ? "failed"
                    : failed > 0
                        ? "completed_with_errors"
                        : "completed";

            await _repository.CompleteIngestionRunAsync(
                runId,
                status,
                processed,
                failed,
                inserted,
                updated,
                cancellationToken);

            return new MarketDataIngestionResult(
                runId,
                status,
                validInstruments.Length,
                processed,
                failed,
                inserted,
                updated,
                recordsPrepared,
                startDate,
                endDate);
        }
        catch (Exception exception)
        {
            await _repository.LogIngestionErrorAsync(
                runId,
                null,
                exception.GetType().Name,
                exception.Message,
                cancellationToken);

            await _repository.CompleteIngestionRunAsync(
                runId,
                "failed",
                processed,
                failed,
                inserted,
                updated,
                cancellationToken);

            throw;
        }
    }

    // Daily incremental ingestion for instruments already stored in Supabase.
    public async Task<MarketDataIngestionResult> ImportExistingInstrumentsAsync(
        DateOnly startDate,
        DateOnly endDate,
        CancellationToken cancellationToken = default)
    {
        var instruments =
            await _repository.GetActiveInstrumentsAsync(cancellationToken);

        if (instruments.Count == 0)
        {
            throw new InvalidOperationException(
                "No active US equity instruments were found for daily ingestion.");
        }

        return await ImportAsync(
            instruments,
            startDate,
            endDate,
            "daily",
            cancellationToken);
    }
    // Existing small/manual ingestion method retained.
    public async Task<MarketDataIngestionResult> ImportAsync(
        IReadOnlyCollection<IngestionInstrument> instruments,
        DateOnly startDate,
        DateOnly endDate,
        string runType = "historical",
        CancellationToken cancellationToken = default)
    {
        if (instruments.Count == 0)
            throw new ArgumentException("At least one instrument is required.");

        if (startDate > endDate)
            throw new ArgumentException("Invalid ingestion date range.");

        string[] symbols = instruments
            .Select(x => x.Symbol.Trim().ToUpperInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();

        string metadata = JsonSerializer.Serialize(new
        {
            provider = "Alpaca",
            symbols,
            adjustmentModes = new[] { "raw", "all" }
        });

        Guid runId = await _repository.CreateIngestionRunAsync(
            runType,
            startDate,
            endDate,
            metadata,
            cancellationToken);

        int processed = 0;
        int failed = 0;
        long inserted = 0;
        long updated = 0;

        try
        {
            var rawBars = await _alpaca.GetDailyBarsAsync(
                symbols,
                startDate,
                endDate,
                "raw",
                cancellationToken);

            var adjustedBars = await _alpaca.GetDailyBarsAsync(
                symbols,
                startDate,
                endDate,
                "all",
                cancellationToken);

            var priceRecords = new List<DailyPriceRecord>();

            var indexIds = new Dictionary<string, Guid>(
                StringComparer.OrdinalIgnoreCase);

            foreach (var instrument in instruments)
            {
                cancellationToken.ThrowIfCancellationRequested();

                string symbol = instrument.Symbol.Trim().ToUpperInvariant();

                try
                {
                    if (!adjustedBars.TryGetValue(symbol, out var adjusted) ||
                        adjusted.Count == 0)
                    {
                        throw new InvalidOperationException(
                            $"No adjusted daily bars returned for {symbol}.");
                    }

                    rawBars.TryGetValue(symbol, out var raw);

                    var rawByDate = (raw ?? [])
                        .GroupBy(x => x.PriceDate)
                        .ToDictionary(g => g.Key, g => g.Last());

                    Guid instrumentId =
                        await _repository.UpsertInstrumentAsync(
                            symbol,
                            instrument.Name,
                            instrument.Exchange,
                            cancellationToken: cancellationToken);

                    if (instrument.IndexSymbols.Count > 0)
                    {
                        if (instrument.MembershipEffectiveFrom is null)
                        {
                            throw new InvalidOperationException(
                                $"Membership effective date is required for {symbol}.");
                        }

                        foreach (string indexSymbol in instrument.IndexSymbols)
                        {
                            if (!indexIds.TryGetValue(indexSymbol, out Guid indexId))
                            {
                                indexId = await _repository.GetIndexIdAsync(
                                    indexSymbol,
                                    cancellationToken);

                                indexIds[indexSymbol] = indexId;
                            }

                            await _repository.UpsertMembershipAsync(
                                indexId,
                                instrumentId,
                                instrument.MembershipEffectiveFrom.Value,
                                instrument.MembershipSource,
                                cancellationToken);
                        }
                    }

                    foreach (var adjustedBar in adjusted)
                    {
                        rawByDate.TryGetValue(
                            adjustedBar.PriceDate,
                            out var rawBar);

                        priceRecords.Add(new DailyPriceRecord
                        {
                            InstrumentId = instrumentId,
                            PriceDate = adjustedBar.PriceDate,

                            RawOpen = rawBar?.Open,
                            RawHigh = rawBar?.High,
                            RawLow = rawBar?.Low,
                            RawClose = rawBar?.Close,
                            RawVolume = rawBar?.Volume,

                            AdjustedOpen = adjustedBar.Open,
                            AdjustedHigh = adjustedBar.High,
                            AdjustedLow = adjustedBar.Low,
                            AdjustedClose = adjustedBar.Close,
                            AdjustedVolume = adjustedBar.Volume
                        });
                    }

                    processed++;
                }
                catch (Exception exception)
                {
                    failed++;

                    await _repository.LogIngestionErrorAsync(
                        runId,
                        symbol,
                        exception.GetType().Name,
                        exception.Message,
                        cancellationToken);
                }
            }

            foreach (var batch in priceRecords.Chunk(5000))
            {
                var result = await _repository.UpsertDailyPricesAsync(
                    batch,
                    cancellationToken);

                inserted += result.Inserted;
                updated += result.Updated;
            }

            string status =
                processed == 0 && failed > 0
                    ? "failed"
                    : failed > 0
                        ? "completed_with_errors"
                        : "completed";

            await _repository.CompleteIngestionRunAsync(
                runId,
                status,
                processed,
                failed,
                inserted,
                updated,
                cancellationToken);

            return new MarketDataIngestionResult(
                runId,
                status,
                symbols.Length,
                processed,
                failed,
                inserted,
                updated,
                priceRecords.Count,
                startDate,
                endDate);
        }
        catch (Exception exception)
        {
            await _repository.LogIngestionErrorAsync(
                runId,
                null,
                exception.GetType().Name,
                exception.Message,
                cancellationToken);

            await _repository.CompleteIngestionRunAsync(
                runId,
                "failed",
                processed,
                failed,
                inserted,
                updated,
                cancellationToken);

            throw;
        }
    }
}

public sealed record IngestionInstrument
{
    public required string Symbol { get; init; }

    public required string Name { get; init; }

    public string? Exchange { get; init; }

    public IReadOnlyList<string> IndexSymbols { get; init; } = [];

    public DateOnly? MembershipEffectiveFrom { get; init; }

    public string? MembershipSource { get; init; }
}

public sealed record MarketDataIngestionResult(
    Guid RunId,
    string Status,
    int SymbolsRequested,
    int SymbolsProcessed,
    int SymbolsFailed,
    long RowsInserted,
    long RowsUpdated,
    int PriceRecordsPrepared,
    DateOnly StartDate,
    DateOnly EndDate);