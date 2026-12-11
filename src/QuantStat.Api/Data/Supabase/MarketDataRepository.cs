using Npgsql;
using NpgsqlTypes;
using QuantStat.Core.PortfolioOptimization.Models;

namespace QuantStat.Api.Data.Supabase;

public sealed class MarketDataRepository
{
    private readonly SupabaseConnectionFactory _connectionFactory;

    public MarketDataRepository(
        SupabaseConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    // ============================================================
    // INSTRUMENTS
    // ============================================================

    public async Task<IReadOnlyList<IngestionInstrument>> GetActiveInstrumentsAsync(
        CancellationToken cancellationToken = default)
    {
        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        const string sql = """
            SELECT symbol, name, exchange
            FROM public.instruments
            WHERE is_active = TRUE
              AND asset_class = 'us_equity'
            ORDER BY symbol;
            """;

        await using var command = new NpgsqlCommand(sql, connection);

        await using var reader =
            await command.ExecuteReaderAsync(cancellationToken);

        var instruments = new List<IngestionInstrument>();

        while (await reader.ReadAsync(cancellationToken))
        {
            instruments.Add(new IngestionInstrument
            {
                Symbol = reader.GetString(0),
                Name = reader.GetString(1),
                Exchange = reader.IsDBNull(2)
                    ? null
                    : reader.GetString(2)
            });
        }

        return instruments;
    }
    public async Task<Guid> UpsertInstrumentAsync(
        string symbol,
        string name,
        string? exchange,
        string assetClass = "us_equity",
        string currency = "USD",
        CancellationToken cancellationToken = default)
    {
        string normalizedSymbol = NormalizeRequired(symbol, nameof(symbol));
        string normalizedName = NormalizeRequired(name, nameof(name));

        // Avoid NULL exchange values in the composite unique key.
        string normalizedExchange =
            string.IsNullOrWhiteSpace(exchange)
                ? "UNKNOWN"
                : exchange.Trim().ToUpperInvariant();

        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        const string sql = """
            INSERT INTO public.instruments
                (symbol, name, exchange, asset_class, currency,
                 is_active, data_source, updated_at)
            VALUES
                (@symbol, @name, @exchange, @asset_class, @currency,
                 TRUE, 'Alpaca', NOW())
            ON CONFLICT (symbol, exchange, asset_class)
            DO UPDATE SET
                name = EXCLUDED.name,
                currency = EXCLUDED.currency,
                is_active = TRUE,
                data_source = EXCLUDED.data_source,
                updated_at = NOW()
            RETURNING id;
            """;

        await using var command = new NpgsqlCommand(sql, connection);

        command.Parameters.AddWithValue("symbol", normalizedSymbol);
        command.Parameters.AddWithValue("name", normalizedName);
        command.Parameters.AddWithValue("exchange", normalizedExchange);
        command.Parameters.AddWithValue("asset_class", assetClass);
        command.Parameters.AddWithValue("currency", currency);

        object? result =
            await command.ExecuteScalarAsync(cancellationToken);

        return (Guid)(result
            ?? throw new InvalidOperationException(
                $"Could not upsert instrument {normalizedSymbol}."));
    }

    // ============================================================
    // INDEXES
    // ============================================================

    public async Task<Guid> GetIndexIdAsync(
        string indexSymbol,
        CancellationToken cancellationToken = default)
    {
        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        const string sql = """
            SELECT id
            FROM public.market_indices
            WHERE symbol = @symbol;
            """;

        await using var command = new NpgsqlCommand(sql, connection);

        command.Parameters.AddWithValue(
            "symbol",
            NormalizeRequired(indexSymbol, nameof(indexSymbol)));

        object? result =
            await command.ExecuteScalarAsync(cancellationToken);

        return (Guid)(result
            ?? throw new InvalidOperationException(
                $"Index '{indexSymbol}' was not found."));
    }

    // ============================================================
    // INDEX MEMBERSHIPS
    // ============================================================

    public async Task UpsertMembershipAsync(
        Guid indexId,
        Guid instrumentId,
        DateOnly effectiveFrom,
        string? membershipSource,
        CancellationToken cancellationToken = default)
    {
        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        const string sql = """
            INSERT INTO public.index_memberships
                (index_id, instrument_id, effective_from,
                 effective_to, membership_source)
            VALUES
                (@index_id, @instrument_id, @effective_from,
                 NULL, @membership_source)
            ON CONFLICT (index_id, instrument_id)
                WHERE effective_to IS NULL
            DO UPDATE SET
                membership_source = EXCLUDED.membership_source;
            """;

        await using var command = new NpgsqlCommand(sql, connection);

        command.Parameters.AddWithValue("index_id", indexId);
        command.Parameters.AddWithValue("instrument_id", instrumentId);
        command.Parameters.AddWithValue(
            "effective_from",
            NpgsqlDbType.Date,
            effectiveFrom);

        command.Parameters.AddWithValue(
            "membership_source",
            (object?)membershipSource ?? DBNull.Value);

        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    // ============================================================
    // DAILY PRICE UPSERT - BINARY COPY
    // ============================================================


    public async Task<IReadOnlyDictionary<string, Guid>> UpsertInstrumentsAsync(
        IReadOnlyCollection<InstrumentUpsertRecord> instruments,
        CancellationToken cancellationToken = default)
    {
        if (instruments.Count == 0)
        {
            return new Dictionary<string, Guid>(
                StringComparer.OrdinalIgnoreCase);
        }

        InstrumentUpsertRecord[] records = instruments
            .Where(x =>
                !string.IsNullOrWhiteSpace(x.Symbol) &&
                !string.IsNullOrWhiteSpace(x.Name))
            .Select(x => new InstrumentUpsertRecord
            {
                Symbol = x.Symbol.Trim().ToUpperInvariant(),
                Name = x.Name.Trim(),
                Exchange = string.IsNullOrWhiteSpace(x.Exchange)
                    ? "UNKNOWN"
                    : x.Exchange.Trim().ToUpperInvariant(),
                AssetClass = string.IsNullOrWhiteSpace(x.AssetClass)
                    ? "us_equity"
                    : x.AssetClass.Trim().ToLowerInvariant(),
                Currency = string.IsNullOrWhiteSpace(x.Currency)
                    ? "USD"
                    : x.Currency.Trim().ToUpperInvariant()
            })
            .GroupBy(x => new
            {
                x.Symbol,
                x.Exchange,
                x.AssetClass
            })
            .Select(g => g.First())
            .ToArray();

        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        await using var transaction =
            await connection.BeginTransactionAsync(cancellationToken);

        const string createStageSql = """
            CREATE TEMP TABLE instruments_stage
            (
                symbol VARCHAR(32) NOT NULL,
                name TEXT NOT NULL,
                exchange VARCHAR(32) NOT NULL,
                asset_class VARCHAR(50) NOT NULL,
                currency VARCHAR(10) NOT NULL
            ) ON COMMIT DROP;
            """;

        await using (var command = new NpgsqlCommand(
            createStageSql, connection, transaction))
        {
            await command.ExecuteNonQueryAsync(cancellationToken);
        }

        const string copySql = """
            COPY instruments_stage
            (symbol, name, exchange, asset_class, currency)
            FROM STDIN (FORMAT BINARY);
            """;

        await using (var importer =
            await connection.BeginBinaryImportAsync(
                copySql, cancellationToken))
        {
            foreach (var record in records)
            {
                cancellationToken.ThrowIfCancellationRequested();

                await importer.StartRowAsync(cancellationToken);

                await importer.WriteAsync(
                    record.Symbol, NpgsqlDbType.Varchar, cancellationToken);

                await importer.WriteAsync(
                    record.Name, NpgsqlDbType.Text, cancellationToken);

                await importer.WriteAsync(
                    record.Exchange, NpgsqlDbType.Varchar, cancellationToken);

                await importer.WriteAsync(
                    record.AssetClass, NpgsqlDbType.Varchar, cancellationToken);

                await importer.WriteAsync(
                    record.Currency, NpgsqlDbType.Varchar, cancellationToken);
            }

            await importer.CompleteAsync(cancellationToken);
        }

        const string upsertSql = """
            INSERT INTO public.instruments
            (
                symbol,
                name,
                exchange,
                asset_class,
                currency,
                is_active,
                data_source,
                updated_at
            )
            SELECT
                symbol,
                name,
                exchange,
                asset_class,
                currency,
                TRUE,
                'Alpaca',
                NOW()
            FROM instruments_stage
            ON CONFLICT (symbol, exchange, asset_class)
            DO UPDATE SET
                name = EXCLUDED.name,
                currency = EXCLUDED.currency,
                is_active = TRUE,
                data_source = EXCLUDED.data_source,
                updated_at = NOW()
            RETURNING symbol, id;
            """;

        var result = new Dictionary<string, Guid>(
            StringComparer.OrdinalIgnoreCase);

        await using (var command = new NpgsqlCommand(
            upsertSql, connection, transaction))
        await using (var reader = await command.ExecuteReaderAsync(
            cancellationToken))
        {
            while (await reader.ReadAsync(cancellationToken))
            {
                result[reader.GetString(0)] = reader.GetGuid(1);
            }
        }

        await transaction.CommitAsync(cancellationToken);

        return result;
    }
    public async Task<PriceUpsertResult> UpsertDailyPricesAsync(
        IReadOnlyCollection<DailyPriceRecord> records,
        CancellationToken cancellationToken = default)
    {
        if (records.Count == 0)
        {
            return new PriceUpsertResult(0, 0);
        }

        // Ensure only one row per instrument/date in the staging table.
        DailyPriceRecord[] uniqueRecords = records
            .GroupBy(x => new { x.InstrumentId, x.PriceDate })
            .Select(g => g.Last())
            .ToArray();

        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        await using var transaction =
            await connection.BeginTransactionAsync(cancellationToken);

        const string createStageSql = """
            CREATE TEMP TABLE daily_prices_stage
            (
                instrument_id UUID NOT NULL,
                price_date DATE NOT NULL,
                raw_open NUMERIC(20,8),
                raw_high NUMERIC(20,8),
                raw_low NUMERIC(20,8),
                raw_close NUMERIC(20,8),
                raw_volume BIGINT,
                adjusted_open NUMERIC(20,8) NOT NULL,
                adjusted_high NUMERIC(20,8) NOT NULL,
                adjusted_low NUMERIC(20,8) NOT NULL,
                adjusted_close NUMERIC(20,8) NOT NULL,
                adjusted_volume BIGINT
            ) ON COMMIT DROP;
            """;

        await using (var createCommand =
            new NpgsqlCommand(createStageSql, connection, transaction))
        {
            await createCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        const string copySql = """
            COPY daily_prices_stage
            (
                instrument_id,
                price_date,
                raw_open,
                raw_high,
                raw_low,
                raw_close,
                raw_volume,
                adjusted_open,
                adjusted_high,
                adjusted_low,
                adjusted_close,
                adjusted_volume
            )
            FROM STDIN (FORMAT BINARY);
            """;

        await using (var importer =
            await connection.BeginBinaryImportAsync(
                copySql,
                cancellationToken))
        {
            foreach (DailyPriceRecord record in uniqueRecords)
            {
                cancellationToken.ThrowIfCancellationRequested();

                await importer.StartRowAsync(cancellationToken);

                await importer.WriteAsync(
                    record.InstrumentId,
                    NpgsqlDbType.Uuid,
                    cancellationToken);

                await importer.WriteAsync(
                    record.PriceDate,
                    NpgsqlDbType.Date,
                    cancellationToken);

                await WriteNullableDecimalAsync(
                    importer, record.RawOpen, cancellationToken);

                await WriteNullableDecimalAsync(
                    importer, record.RawHigh, cancellationToken);

                await WriteNullableDecimalAsync(
                    importer, record.RawLow, cancellationToken);

                await WriteNullableDecimalAsync(
                    importer, record.RawClose, cancellationToken);

                await WriteNullableLongAsync(
                    importer, record.RawVolume, cancellationToken);

                await importer.WriteAsync(
                    record.AdjustedOpen,
                    NpgsqlDbType.Numeric,
                    cancellationToken);

                await importer.WriteAsync(
                    record.AdjustedHigh,
                    NpgsqlDbType.Numeric,
                    cancellationToken);

                await importer.WriteAsync(
                    record.AdjustedLow,
                    NpgsqlDbType.Numeric,
                    cancellationToken);

                await importer.WriteAsync(
                    record.AdjustedClose,
                    NpgsqlDbType.Numeric,
                    cancellationToken);

                await WriteNullableLongAsync(
                    importer, record.AdjustedVolume, cancellationToken);
            }

            await importer.CompleteAsync(cancellationToken);
        }

        // Count existing rows before the upsert.
        const string countExistingSql = """
            SELECT COUNT(*)
            FROM daily_prices_stage s
            INNER JOIN public.daily_prices p
                ON p.instrument_id = s.instrument_id
               AND p.price_date = s.price_date;
            """;

        long existingRows;

        await using (var countCommand =
            new NpgsqlCommand(countExistingSql, connection, transaction))
        {
            object? result =
                await countCommand.ExecuteScalarAsync(cancellationToken);

            existingRows = Convert.ToInt64(result);
        }

        const string upsertSql = """
            INSERT INTO public.daily_prices
            (
                instrument_id,
                price_date,
                raw_open,
                raw_high,
                raw_low,
                raw_close,
                raw_volume,
                adjusted_open,
                adjusted_high,
                adjusted_low,
                adjusted_close,
                adjusted_volume,
                price_adjustment,
                data_source,
                updated_at
            )
            SELECT
                instrument_id,
                price_date,
                raw_open,
                raw_high,
                raw_low,
                raw_close,
                raw_volume,
                adjusted_open,
                adjusted_high,
                adjusted_low,
                adjusted_close,
                adjusted_volume,
                'raw_and_all',
                'Alpaca',
                NOW()
            FROM daily_prices_stage
            ON CONFLICT (instrument_id, price_date)
            DO UPDATE SET
                raw_open = EXCLUDED.raw_open,
                raw_high = EXCLUDED.raw_high,
                raw_low = EXCLUDED.raw_low,
                raw_close = EXCLUDED.raw_close,
                raw_volume = EXCLUDED.raw_volume,
                adjusted_open = EXCLUDED.adjusted_open,
                adjusted_high = EXCLUDED.adjusted_high,
                adjusted_low = EXCLUDED.adjusted_low,
                adjusted_close = EXCLUDED.adjusted_close,
                adjusted_volume = EXCLUDED.adjusted_volume,
                price_adjustment = EXCLUDED.price_adjustment,
                data_source = EXCLUDED.data_source,
                updated_at = NOW();
            """;

        int affectedRows;

        await using (var upsertCommand =
            new NpgsqlCommand(upsertSql, connection, transaction))
        {
            affectedRows =
                await upsertCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);

        long insertedRows = uniqueRecords.LongLength - existingRows;

        return new PriceUpsertResult(
            insertedRows,
            existingRows);
    }

    // ============================================================
    // INGESTION RUNS
    // ============================================================

    public async Task<Guid> CreateIngestionRunAsync(
        string runType,
        DateOnly? periodStart = null,
        DateOnly? periodEnd = null,
        string metadataJson = "{}",
        CancellationToken cancellationToken = default)
    {
        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        const string sql = """
            INSERT INTO public.ingestion_runs
                (run_type, status, period_start, period_end, metadata)
            VALUES
                (@run_type, 'running', @period_start, @period_end,
                 @metadata)
            RETURNING id;
            """;

        await using var command = new NpgsqlCommand(sql, connection);

        command.Parameters.AddWithValue("run_type", runType);

        command.Parameters.AddWithValue(
            "period_start",
            (object?)periodStart ?? DBNull.Value);

        command.Parameters.AddWithValue(
            "period_end",
            (object?)periodEnd ?? DBNull.Value);

        command.Parameters.AddWithValue(
            "metadata",
            NpgsqlDbType.Jsonb,
            metadataJson);

        object? result =
            await command.ExecuteScalarAsync(cancellationToken);

        return (Guid)(result
            ?? throw new InvalidOperationException(
                "Could not create ingestion run."));
    }

    public async Task CompleteIngestionRunAsync(
        Guid runId,
        string status,
        int symbolsProcessed,
        int symbolsFailed,
        long rowsInserted,
        long rowsUpdated,
        CancellationToken cancellationToken = default)
    {
        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        const string sql = """
            UPDATE public.ingestion_runs
            SET
                status = @status,
                completed_at = NOW(),
                symbols_processed = @symbols_processed,
                symbols_failed = @symbols_failed,
                rows_inserted = @rows_inserted,
                rows_updated = @rows_updated
            WHERE id = @run_id;
            """;

        await using var command = new NpgsqlCommand(sql, connection);

        command.Parameters.AddWithValue("run_id", runId);
        command.Parameters.AddWithValue("status", status);
        command.Parameters.AddWithValue("symbols_processed", symbolsProcessed);
        command.Parameters.AddWithValue("symbols_failed", symbolsFailed);
        command.Parameters.AddWithValue("rows_inserted", rowsInserted);
        command.Parameters.AddWithValue("rows_updated", rowsUpdated);

        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    // ============================================================
    // INGESTION ERRORS
    // ============================================================

    public async Task LogIngestionErrorAsync(
        Guid runId,
        string? symbol,
        string errorType,
        string errorMessage,
        CancellationToken cancellationToken = default)
    {
        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        const string sql = """
            INSERT INTO public.ingestion_errors
                (run_id, symbol, error_type, error_message)
            VALUES
                (@run_id, @symbol, @error_type, @error_message);
            """;

        await using var command = new NpgsqlCommand(sql, connection);

        command.Parameters.AddWithValue("run_id", runId);

        command.Parameters.AddWithValue(
            "symbol",
            (object?)symbol ?? DBNull.Value);

        command.Parameters.AddWithValue("error_type", errorType);
        command.Parameters.AddWithValue("error_message", errorMessage);

        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    // ============================================================

    // ============================================================
    // PORTFOLIO OPTIMIZATION
    // ============================================================

    public async Task<IReadOnlyList<PortfolioAsset>> GetPortfolioAssetsAsync(
        IReadOnlyCollection<string> symbols,
        CancellationToken cancellationToken = default)
    {
        if (symbols.Count == 0)
            throw new ArgumentException("At least one symbol is required.", nameof(symbols));

        string[] normalizedSymbols = symbols
            .Select(s => NormalizeRequired(s, nameof(symbols)))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();

        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        const string sql = """
            SELECT symbol, name, sector, currency
            FROM public.instruments
            WHERE is_active = TRUE
              AND asset_class = 'us_equity'
              AND symbol = ANY(@symbols);
            """;

        await using var command = new NpgsqlCommand(sql, connection);
        command.Parameters.AddWithValue(
            "symbols",
            NpgsqlDbType.Array | NpgsqlDbType.Varchar,
            normalizedSymbols);

        await using var reader =
            await command.ExecuteReaderAsync(cancellationToken);

        var assets = new Dictionary<string, PortfolioAsset>(
            StringComparer.OrdinalIgnoreCase);

        while (await reader.ReadAsync(cancellationToken))
        {
            string symbol = reader.GetString(0);

            assets[symbol] = new PortfolioAsset
            {
                Symbol = symbol,
                Name = reader.GetString(1),
                Sector = reader.IsDBNull(2) ? null : reader.GetString(2),
                Currency = reader.IsDBNull(3) ? "USD" : reader.GetString(3)
            };
        }

        return normalizedSymbols
            .Where(assets.ContainsKey)
            .Select(symbol => assets[symbol])
            .ToArray();
    }


    public async Task<(IReadOnlyList<PortfolioAsset> Assets, int TotalCount)>
        SearchPortfolioUniverseAsync(
            string? search,
            int page = 1,
            int pageSize = 25,
            CancellationToken cancellationToken = default)
    {
        if (page < 1)
            throw new ArgumentOutOfRangeException(nameof(page));

        if (pageSize < 1 || pageSize > 100)
            throw new ArgumentOutOfRangeException(nameof(pageSize));

        string? searchPattern = string.IsNullOrWhiteSpace(search)
            ? null
            : $"%{search.Trim()}%";

        int offset = checked((page - 1) * pageSize);

        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        const string filterSql = """
            FROM public.instruments
            WHERE is_active = TRUE
              AND asset_class = 'us_equity'
              AND (
                  @search IS NULL
                  OR symbol ILIKE @search
                  OR name ILIKE @search
              )
            """;

        await using var countCommand = new NpgsqlCommand(
            $"SELECT COUNT(*) {filterSql};",
            connection);

        countCommand.Parameters.AddWithValue(
            "search",
            NpgsqlDbType.Varchar,
            (object?)searchPattern ?? DBNull.Value);

        int totalCount = Convert.ToInt32(
            await countCommand.ExecuteScalarAsync(cancellationToken));

        const string sql = """
            SELECT symbol, name, sector, currency
            FROM public.instruments
            WHERE is_active = TRUE
              AND asset_class = 'us_equity'
              AND (
                  @search IS NULL
                  OR symbol ILIKE @search
                  OR name ILIKE @search
              )
            ORDER BY symbol
            LIMIT @pageSize
            OFFSET @offset;
            """;

        await using var command = new NpgsqlCommand(sql, connection);

        command.Parameters.AddWithValue(
            "search",
            NpgsqlDbType.Varchar,
            (object?)searchPattern ?? DBNull.Value);

        command.Parameters.AddWithValue("pageSize", pageSize);
        command.Parameters.AddWithValue("offset", offset);

        await using var reader =
            await command.ExecuteReaderAsync(cancellationToken);

        var assets = new List<PortfolioAsset>();

        while (await reader.ReadAsync(cancellationToken))
        {
            assets.Add(new PortfolioAsset
            {
                Symbol = reader.GetString(0),
                Name = reader.GetString(1),
                Sector = reader.IsDBNull(2) ? null : reader.GetString(2),
                Currency = reader.IsDBNull(3) ? "USD" : reader.GetString(3)
            });
        }

        return (assets, totalCount);
    }
    public async Task<IReadOnlyList<HistoricalPrice>> GetPortfolioPricesAsync(
        IReadOnlyCollection<string> symbols,
        DateOnly startDate,
        DateOnly endDate,
        CancellationToken cancellationToken = default)
    {
        if (symbols.Count == 0)
            throw new ArgumentException("At least one symbol is required.", nameof(symbols));

        if (startDate >= endDate)
            throw new ArgumentException("End date must be after start date.");

        string[] normalizedSymbols = symbols
            .Select(s => NormalizeRequired(s, nameof(symbols)))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();

        await using var connection =
            await _connectionFactory.OpenConnectionAsync(cancellationToken);

        const string sql = """
            SELECT i.symbol, p.price_date, p.adjusted_close
            FROM public.instruments i
            INNER JOIN public.daily_prices p
                ON p.instrument_id = i.id
            WHERE i.is_active = TRUE
              AND i.asset_class = 'us_equity'
              AND i.symbol = ANY(@symbols)
              AND p.price_date >= @start_date
              AND p.price_date <= @end_date
              AND p.adjusted_close > 0
            ORDER BY p.price_date, i.symbol;
            """;

        await using var command = new NpgsqlCommand(sql, connection);

        command.Parameters.AddWithValue(
            "symbols",
            NpgsqlDbType.Array | NpgsqlDbType.Varchar,
            normalizedSymbols);

        command.Parameters.AddWithValue(
            "start_date",
            NpgsqlDbType.Date,
            startDate);

        command.Parameters.AddWithValue(
            "end_date",
            NpgsqlDbType.Date,
            endDate);

        await using var reader =
            await command.ExecuteReaderAsync(cancellationToken);

        var prices = new List<HistoricalPrice>();

        while (await reader.ReadAsync(cancellationToken))
        {
            prices.Add(new HistoricalPrice
            {
                Symbol = reader.GetString(0),
                Date = reader.GetFieldValue<DateOnly>(1),
                AdjustedClose = Convert.ToDouble(reader.GetValue(2))
            });
        }

        return prices;
    }
    // HELPERS
    // ============================================================

    private static string NormalizeRequired(
        string value,
        string parameterName)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            throw new ArgumentException(
                "A non-empty value is required.",
                parameterName);
        }

        return value.Trim().ToUpperInvariant();
    }

    private static async Task WriteNullableDecimalAsync(
        NpgsqlBinaryImporter importer,
        decimal? value,
        CancellationToken cancellationToken)
    {
        if (value.HasValue)
        {
            await importer.WriteAsync(
                value.Value,
                NpgsqlDbType.Numeric,
                cancellationToken);
        }
        else
        {
            await importer.WriteNullAsync(cancellationToken);
        }
    }

    private static async Task WriteNullableLongAsync(
        NpgsqlBinaryImporter importer,
        long? value,
        CancellationToken cancellationToken)
    {
        if (value.HasValue)
        {
            await importer.WriteAsync(
                value.Value,
                NpgsqlDbType.Bigint,
                cancellationToken);
        }
        else
        {
            await importer.WriteNullAsync(cancellationToken);
        }
    }
}

// ================================================================
// INGESTION DATA MODELS
// ================================================================

public sealed record InstrumentUpsertRecord
{
    public required string Symbol { get; init; }

    public required string Name { get; init; }

    public string? Exchange { get; init; }

    public string AssetClass { get; init; } = "us_equity";

    public string Currency { get; init; } = "USD";
}
public sealed record DailyPriceRecord
{
    public required Guid InstrumentId { get; init; }

    public required DateOnly PriceDate { get; init; }

    public decimal? RawOpen { get; init; }
    public decimal? RawHigh { get; init; }
    public decimal? RawLow { get; init; }
    public decimal? RawClose { get; init; }
    public long? RawVolume { get; init; }

    public required decimal AdjustedOpen { get; init; }
    public required decimal AdjustedHigh { get; init; }
    public required decimal AdjustedLow { get; init; }
    public required decimal AdjustedClose { get; init; }
    public long? AdjustedVolume { get; init; }
}

public sealed record PriceUpsertResult(
    long Inserted,
    long Updated);




