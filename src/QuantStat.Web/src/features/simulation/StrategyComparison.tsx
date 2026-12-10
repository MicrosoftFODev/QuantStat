
import type {
    HistoricalStrategyResult,
} from './simulationTypes'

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

function StrategyComparison({
    results,
}: StrategyComparisonProps) {
    return (
        <section className= "strategy-panel" >
        <div className="strategy-panel-header" >
            <div>
            <span className="simulation-eyebrow" >
                Historical strategy comparison
                    </span>

                    < h2 > Investment strategy performance </h2>

                        <p>
                        Each strategy is evaluated over the same historical
                        period using the same starting budget.Random Buying
                        uses its representative Monte Carlo run.
                    </p>
        </div>
        </div>

        < div className = "strategy-table-wrap" >
            <table className="strategy-table" >
                <thead>
                <tr>
                <th>Strategy </th>
                < th > Final wealth </th>
                    < th > Invested </th>
                    < th > Unused cash </th>
                        < th > Quantity </th>
                        < th > Average entry </th>
                            < th > P & amp; L </th>
                                < th > Return </th>
                                < th > Max drawdown </th>
                                    </tr>
                                    </thead>

                                    <tbody>
    {
        results.map(item => {
            const result = item.simulation

            return (
                <tr key= { item.strategy } >
                <td>
                <strong>{ item.label } </strong>
                </td>

                < td className = "strategy-value-strong" >
                { formatCurrency(result.finalWealth)
    }
    </td>

        <td>
    { formatCurrency(result.investedCapital) }
    </td>

        <td>
    { formatCurrency(result.unusedCash) }
    </td>

        <td>
    { formatNumber(result.totalQuantity) }
    </td>

        <td>
    { formatCurrency(result.averageEntryPrice) }
    </td>

        <td>
    { formatCurrency(result.pnl) }
    </td>

        <td>
    { formatSignedPercent(result.returnPercent) }
    </td>

        <td>
    {
        formatSignedPercent(
            item.analytics.maxDrawdownPercent,
        )
    }
    </td>
        </tr>
                            )
})}
</tbody>
    </table>
    </div>
    </section>
    )
}

export default StrategyComparison
