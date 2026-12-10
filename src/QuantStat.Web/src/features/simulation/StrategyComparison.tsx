import type { HistoricalStrategyResult } from './simulationTypes'

interface StrategyComparisonProps {
    results: HistoricalStrategyResult[]
}

function formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 2,
    }).format(value)
}

function formatNumber(value: number, decimals = 8): string {
    return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: decimals,
    }).format(value)
}

function formatSignedPercent(value: number): string {
    return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`
}

export default function StrategyComparison({
    results,
}: StrategyComparisonProps) {
    const rankedResults = [...results].sort(
        (a, b) =>
            b.simulation.finalWealth - a.simulation.finalWealth,
    )

    if (rankedResults.length === 0) {
        return null
    }

    return (
        <>
            <section className="strategy-panel strategy-ranking-panel">
                <div className="strategy-panel-header">
                    <div>
                        <span className="simulation-eyebrow">
                            Strategy ranking
                        </span>
                        <h2>Best performing methods</h2>
                        <p>
                            Ranked by final portfolio wealth at the end
                            of the historical period.
                        </p>
                    </div>
                </div>

                <div className="strategy-ranking-list">
                    {rankedResults.map((item, index) => (
                        <div
                            className={`strategy-ranking-item ${
                                index === 0 ? 'strategy-ranking-first' : ''
                            }`}
                            key={item.strategy}
                        >
                            <div className="strategy-ranking-position">
                                #{index + 1}
                            </div>

                            <div className="strategy-ranking-details">
                                <strong>{item.label}</strong>
                                <span>
                                    Return: {formatSignedPercent(
                                        item.simulation.returnPercent,
                                    )}
                                </span>
                            </div>

                            <div className="strategy-ranking-wealth">
                                {formatCurrency(item.simulation.finalWealth)}
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            <section className="strategy-panel">
                <div className="strategy-panel-header">
                    <div>
                        <span className="simulation-eyebrow">
                            Historical strategy comparison
                        </span>
                        <h2>Investment strategy performance</h2>
                        <p>
                            Every strategy uses the same historical period
                            and starting budget. Random Buying uses its
                            representative Monte Carlo run.
                        </p>
                    </div>
                </div>

                <div className="strategy-table-wrap">
                    <table className="strategy-table">
                        <thead>
                            <tr>
                                <th>Rank</th>
                                <th>Strategy</th>
                                <th>Final wealth</th>
                                <th>Invested</th>
                                <th>Unused cash</th>
                                <th>Quantity</th>
                                <th>Average entry</th>
                                <th>P&amp;L</th>
                                <th>Return</th>
                                <th>Max drawdown</th>
                            </tr>
                        </thead>

                        <tbody>
                            {rankedResults.map((item, index) => {
                                const result = item.simulation

                                return (
                                    <tr key={item.strategy}>
                                        <td>
                                            <strong>#{index + 1}</strong>
                                        </td>
                                        <td>
                                            <strong>{item.label}</strong>
                                        </td>
                                        <td className="strategy-value-strong">
                                            {formatCurrency(result.finalWealth)}
                                        </td>
                                        <td>
                                            {formatCurrency(result.investedCapital)}
                                        </td>
                                        <td>
                                            {formatCurrency(result.unusedCash)}
                                        </td>
                                        <td>
                                            {formatNumber(result.totalQuantity)}
                                        </td>
                                        <td>
                                            {formatCurrency(result.averageEntryPrice)}
                                        </td>
                                        <td>
                                            {formatCurrency(result.pnl)}
                                        </td>
                                        <td>
                                            {formatSignedPercent(result.returnPercent)}
                                        </td>
                                        <td>
                                            {formatSignedPercent(
                                                item.analytics.maxDrawdownPercent,
                                            )}
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            </section>
        </>
    )
}
