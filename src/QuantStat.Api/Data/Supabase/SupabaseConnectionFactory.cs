using Npgsql;

namespace QuantStat.Api.Data.Supabase;

public sealed class SupabaseConnectionFactory : IAsyncDisposable
{
    private readonly NpgsqlDataSource _dataSource;

    public SupabaseConnectionFactory(IConfiguration configuration)
    {
        string? connectionString =
            configuration.GetConnectionString("Supabase");

        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException(
                "Supabase PostgreSQL connection string is not configured. " +
                "Set ConnectionStrings:Supabase.");
        }

        _dataSource = NpgsqlDataSource.Create(connectionString);
    }

    public ValueTask<NpgsqlConnection> OpenConnectionAsync(
        CancellationToken cancellationToken = default)
    {
        return _dataSource.OpenConnectionAsync(cancellationToken);
    }

    public ValueTask DisposeAsync()
    {
        return _dataSource.DisposeAsync();
    }
}
