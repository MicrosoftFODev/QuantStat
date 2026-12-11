using QuantStat.Api.Data.Supabase;
using QuantStat.Api.Models;
using QuantStat.Core.PortfolioOptimization.Models;
using QuantStat.Core.PortfolioOptimization.Services;

namespace QuantStat.Api.Endpoints;

public static class PortfolioOptimizationEndpoints
{
    public static IEndpointRouteBuilder MapPortfolioOptimizationEndpoints(
        this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapPost(
            "/api/portfolio/optimize",
            async (
                PortfolioOptimizationApiRequest apiRequest,
                MarketDataRepository repository,
                PortfolioStatisticsService statisticsService,
                PortfolioOptimizationService optimizationService,
                CancellationToken cancellationToken) =>
            {
                try
                {
                    if (apiRequest.Symbols is null ||
                        apiRequest.Symbols.Count < 2)
                    {
                        return Results.BadRequest(new
                        {
                            error = "At least two symbols must be selected."
                        });
                    }

                    string[] symbols = apiRequest.Symbols
                        .Select(symbol => symbol?.Trim().ToUpperInvariant())
                        .ToArray()!;

                    if (symbols.Any(string.IsNullOrWhiteSpace))
                    {
                        return Results.BadRequest(new
                        {
                            error = "Symbols cannot be empty."
                        });
                    }

                    if (symbols.Distinct(
                            StringComparer.OrdinalIgnoreCase).Count() != symbols.Length)
                    {
                        return Results.BadRequest(new
                        {
                            error = "Duplicate symbols are not allowed."
                        });
                    }

                    if (apiRequest.StartDate >= apiRequest.EndDate)
                    {
                        return Results.BadRequest(new
                        {
                            error = "End date must be after start date."
                        });
                    }

                    var assets = await repository.GetPortfolioAssetsAsync(
                        symbols,
                        cancellationToken);

                    var assetsBySymbol = assets.ToDictionary(
                        asset => asset.Symbol,
                        StringComparer.OrdinalIgnoreCase);

                    string[] missingSymbols = symbols
                        .Where(symbol => !assetsBySymbol.ContainsKey(symbol))
                        .ToArray();

                    if (missingSymbols.Length > 0)
                    {
                        return Results.BadRequest(new
                        {
                            error = "Some selected instruments were not found or are inactive.",
                            missingSymbols
                        });
                    }

                    PortfolioAsset[] orderedAssets = symbols
                        .Select(symbol => assetsBySymbol[symbol])
                        .ToArray();

                    var prices = await repository.GetPortfolioPricesAsync(
                        symbols,
                        apiRequest.StartDate,
                        apiRequest.EndDate,
                        cancellationToken);

                    var dataset = statisticsService.BuildDataset(
                        prices,
                        symbols,
                        apiRequest.TradingDaysPerYear);

                    var optimizationRequest = new PortfolioOptimizationRequest
                    {
                        Symbols = symbols,
                        WeightConstraints = apiRequest.WeightConstraints,
                        RiskFreeRateAnnual = apiRequest.RiskFreeRateAnnual,
                        TargetReturnAnnual = apiRequest.TargetReturnAnnual,
                        TradingDaysPerYear = apiRequest.TradingDaysPerYear,
                        MaxIterations = apiRequest.MaxIterations,
                        Tolerance = apiRequest.Tolerance
                    };

                    var result = optimizationService.Optimize(
                        dataset,
                        orderedAssets,
                        optimizationRequest);

                    return Results.Ok(new
                    {
                        provider = "Supabase",
                        currency = "USD",
                        startDate = apiRequest.StartDate,
                        endDate = apiRequest.EndDate,
                        observations = dataset.Dates.Count,
                        assets = orderedAssets,
                        result
                    });
                }
                catch (ArgumentException exception)
                {
                    return Results.BadRequest(new
                    {
                        error = exception.Message
                    });
                }
                catch (Exception)
                {
                    return Results.Problem(
                        title: "Portfolio optimization failed.",
                        statusCode: StatusCodes.Status500InternalServerError);
                }
            });

        return endpoints;
    }
}

