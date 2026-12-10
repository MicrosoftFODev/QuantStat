namespace QuantStat.Api.Providers.Alpaca;

public sealed class AlpacaAssetUniverseService
{
    private readonly AlpacaAssetsClient _assetsClient;

    public AlpacaAssetUniverseService(
        AlpacaAssetsClient assetsClient)
    {
        _assetsClient = assetsClient;
    }

    public async Task<AssetUniverseReport> ValidateAsync(
        CancellationToken cancellationToken = default)
    {
        IReadOnlyList<AlpacaAsset> sourceAssets =
            await _assetsClient.GetActiveStocksAsync(
                cancellationToken);

        var invalidAssets = new List<InvalidAlpacaAsset>();

        var candidates = new List<AlpacaAsset>();

        foreach (AlpacaAsset asset in sourceAssets)
        {
            string symbol = asset.Symbol.Trim().ToUpperInvariant();
            string name = asset.Name.Trim();

            string? reason = null;

            if (string.IsNullOrWhiteSpace(symbol))
            {
                reason = "Missing symbol.";
            }
            else if (symbol.Length > 32 ||
                     !symbol.All(
                         c => char.IsAsciiLetterOrDigit(c) ||
                              c == '.' ||
                              c == '-'))
            {
                reason = "Invalid US equity symbol format.";
            }
            else if (string.IsNullOrWhiteSpace(name))
            {
                reason = "Missing instrument name.";
            }

            if (reason is not null)
            {
                invalidAssets.Add(
                    new InvalidAlpacaAsset(
                        asset.Symbol,
                        asset.Name,
                        reason));

                continue;
            }

            candidates.Add(
                new AlpacaAsset(
                    symbol,
                    name,
                    string.IsNullOrWhiteSpace(asset.Exchange)
                        ? "UNKNOWN"
                        : asset.Exchange.Trim().ToUpperInvariant()));
        }

        var duplicateGroups = candidates
            .GroupBy(
                x => x.Symbol,
                StringComparer.OrdinalIgnoreCase)
            .Where(group => group.Count() > 1)
            .ToArray();

        int duplicatesRemoved = duplicateGroups
            .Sum(group => group.Count() - 1);

        AlpacaAsset[] validAssets = candidates
            .DistinctBy(
                x => x.Symbol,
                StringComparer.OrdinalIgnoreCase)
            .OrderBy(
                x => x.Symbol,
                StringComparer.OrdinalIgnoreCase)
            .ToArray();

        return new AssetUniverseReport(
            DateTimeOffset.UtcNow,
            sourceAssets.Count,
            validAssets.Length,
            duplicatesRemoved,
            invalidAssets.Count,
            validAssets,
            invalidAssets);
    }
}

public sealed record AssetUniverseReport(
    DateTimeOffset ValidatedAtUtc,
    int AssetsRetrieved,
    int UniqueValidAssets,
    int DuplicateSymbolsRemoved,
    int InvalidAssets,
    IReadOnlyList<AlpacaAsset> ValidatedAssets,
    IReadOnlyList<InvalidAlpacaAsset> InvalidAssetDetails);

public sealed record InvalidAlpacaAsset(
    string Symbol,
    string Name,
    string Reason);
