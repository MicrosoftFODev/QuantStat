using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace QuantStat.Api.Data.Supabase;

public sealed class MarketDataDailyIngestionWorker : BackgroundService
{
    private static readonly TimeSpan ScheduledTime =
        new(17, 0, 0);

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<MarketDataDailyIngestionWorker> _logger;
    private readonly TimeZoneInfo _easternTimeZone;

    public MarketDataDailyIngestionWorker(
        IServiceScopeFactory scopeFactory,
        ILogger<MarketDataDailyIngestionWorker> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
        _easternTimeZone = ResolveEasternTimeZone();
    }

    protected override async Task ExecuteAsync(
        CancellationToken stoppingToken)
    {
        _logger.LogInformation(
            "Daily market-data ingestion scheduler started. Time zone: {TimeZone}. Scheduled time: 17:00 weekdays.",
            _easternTimeZone.Id);

        while (!stoppingToken.IsCancellationRequested)
        {
            DateTimeOffset nextRun =
                GetNextRunUtc(DateTimeOffset.UtcNow, _easternTimeZone);

            TimeSpan delay = nextRun - DateTimeOffset.UtcNow;

            _logger.LogInformation(
                "Next daily market-data ingestion scheduled for {NextRunUtc}.",
                nextRun);

            try
            {
                await Task.Delay(delay, stoppingToken);
            }
            catch (OperationCanceledException)
                when (stoppingToken.IsCancellationRequested)
            {
                break;
            }

            if (stoppingToken.IsCancellationRequested)
                break;

            await ExecuteDailyIngestionAsync(stoppingToken);
        }
    }

    private async Task ExecuteDailyIngestionAsync(
        CancellationToken cancellationToken)
    {
        DateTimeOffset easternNow =
            TimeZoneInfo.ConvertTime(
                DateTimeOffset.UtcNow,
                _easternTimeZone);

        DateOnly endDate =
            DateOnly.FromDateTime(easternNow.DateTime);

        // Rolling window protects against weekends, holidays,
        // and delayed publication of the latest daily bar.
        DateOnly startDate = endDate.AddDays(-4);

        const int maxAttempts = 3;

        for (int attempt = 1; attempt <= maxAttempts; attempt++)
        {
            try
            {
                _logger.LogInformation(
                    "Starting daily market-data ingestion. Date range: {StartDate} to {EndDate}. Attempt: {Attempt}/{MaxAttempts}.",
                    startDate,
                    endDate,
                    attempt,
                    maxAttempts);

                using IServiceScope scope = _scopeFactory.CreateScope();

                var ingestionService =
                    scope.ServiceProvider
                        .GetRequiredService<MarketDataIngestionService>();

                MarketDataIngestionResult result =
                    await ingestionService.ImportExistingInstrumentsAsync(
                        startDate,
                        endDate,
                        cancellationToken);

                if (result.Status == "failed")
                {
                    throw new InvalidOperationException(
                        $"Daily ingestion failed. Processed: {result.SymbolsProcessed}, failed: {result.SymbolsFailed}.");
                }

                if (result.Status == "completed_with_errors")
                {
                    _logger.LogWarning(
                        "Daily ingestion completed with errors. Run: {RunId}, processed: {Processed}, failed: {Failed}, inserted: {Inserted}, updated: {Updated}.",
                        result.RunId,
                        result.SymbolsProcessed,
                        result.SymbolsFailed,
                        result.RowsInserted,
                        result.RowsUpdated);
                }
                else
                {
                    _logger.LogInformation(
                        "Daily ingestion completed. Run: {RunId}, processed: {Processed}, inserted: {Inserted}, updated: {Updated}.",
                        result.RunId,
                        result.SymbolsProcessed,
                        result.RowsInserted,
                        result.RowsUpdated);
                }

                return;
            }
            catch (OperationCanceledException)
                when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception exception)
            {
                if (attempt == maxAttempts)
                {
                    _logger.LogError(
                        exception,
                        "Daily market-data ingestion failed after {Attempts} attempts.",
                        maxAttempts);

                    return;
                }

                TimeSpan retryDelay =
                    TimeSpan.FromMinutes(attempt);

                _logger.LogWarning(
                    exception,
                    "Daily ingestion attempt {Attempt} failed. Retrying in {RetryDelay}.",
                    attempt,
                    retryDelay);

                await Task.Delay(retryDelay, cancellationToken);
            }
        }
    }

    private static DateTimeOffset GetNextRunUtc(
        DateTimeOffset nowUtc,
        TimeZoneInfo timeZone)
    {
        DateTime localNow =
            TimeZoneInfo.ConvertTime(nowUtc, timeZone).DateTime;

        DateOnly candidateDate =
            DateOnly.FromDateTime(localNow);

        DateTime candidateLocal;

        while (true)
        {
            candidateLocal = candidateDate.ToDateTime(
                TimeOnly.FromTimeSpan(ScheduledTime));

            if (candidateDate.DayOfWeek != DayOfWeek.Saturday &&
                candidateDate.DayOfWeek != DayOfWeek.Sunday &&
                candidateLocal > localNow)
            {
                break;
            }

            candidateDate = candidateDate.AddDays(1);
        }

        DateTime candidateUtc =
            TimeZoneInfo.ConvertTimeToUtc(
                DateTime.SpecifyKind(
                    candidateLocal,
                    DateTimeKind.Unspecified),
                timeZone);

        return new DateTimeOffset(candidateUtc, TimeSpan.Zero);
    }

    private static TimeZoneInfo ResolveEasternTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(
                "America/New_York");
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById(
                "Eastern Standard Time");
        }
    }
}