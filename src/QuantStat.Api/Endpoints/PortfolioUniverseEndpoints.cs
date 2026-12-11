using QuantStat.Api.Data.Supabase;

namespace QuantStat.Api.Endpoints;

public static class PortfolioUniverseEndpoints
{
    private static readonly string[] DefaultSymbols =
    [
        "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL",
        "META", "AVGO", "JPM", "BAC", "V",
        "MA", "BLK", "COP", "CVX", "CAT",
        "GE", "RTX", "LMT", "ABBV", "JNJ",
        "LLY", "UNH", "COST", "CL", "KO"
    ];

    public static IEndpointRouteBuilder MapPortfolioUniverseEndpoints(
        this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapGet(
            "/api/portfolio/universe",
            async (
                string? search,
                int? page,
                int? pageSize,
                MarketDataRepository repository,
                CancellationToken cancellationToken) =>
            {
                try
                {
                    int currentPage = page ?? 1;
                    int currentPageSize = pageSize ?? 25;

                    var result = await repository.SearchPortfolioUniverseAsync(
                        search,
                        currentPage,
                        currentPageSize,
                        cancellationToken);

                    return Results.Ok(new
                    {
                        provider = "Supabase",
                        items = result.Assets,
                        totalCount = result.TotalCount,
                        page = currentPage,
                        pageSize = currentPageSize,
                        totalPages = (int)Math.Ceiling(
                            result.TotalCount / (double)currentPageSize)
                    });
                }
                catch (ArgumentOutOfRangeException exception)
                {
                    return Results.BadRequest(new
                    {
                        error = exception.Message
                    });
                }
            });

        endpoints.MapGet(
            "/api/portfolio/universe/default",
            async (
                MarketDataRepository repository,
                CancellationToken cancellationToken) =>
            {
                var assets = await repository.GetPortfolioAssetsAsync(
                    DefaultSymbols,
                    cancellationToken);

                string[] missingSymbols = DefaultSymbols
                    .Except(
                        assets.Select(asset => asset.Symbol),
                        StringComparer.OrdinalIgnoreCase)
                    .ToArray();

                if (missingSymbols.Length > 0)
                {
                    return Results.Problem(
                        title: "Default stock selection is incomplete.",
                        detail: $"Missing symbols: {string.Join(", ", missingSymbols)}",
                        statusCode: StatusCodes.Status500InternalServerError);
                }

                var orderedAssets = DefaultSymbols
                    .Select(symbol => assets.First(
                        asset => string.Equals(
                            asset.Symbol,
                            symbol,
                            StringComparison.OrdinalIgnoreCase)))
                    .ToArray();

                return Results.Ok(new
                {
                    provider = "Supabase",
                    items = orderedAssets,
                    totalCount = orderedAssets.Length
                });
            });

        return endpoints;
    }
}


