
import type {
    MonteCarloResult,
} from './simulationTypes'


interface StrategyComparisonProps {
    result: MonteCarloResult
}


function formatCurrency(
    value: number,
): string {
    return new Intl.NumberFormat(
        'en-US',
        {
            style: 'currency',
            currency: 'USD',
            maximumFractionDigits: 2,
        },
    ).format(value)
}


function formatSignedPercent(
    value: number,
): string {
    if (value > 0) {
        return `+${value.toFixed(2)}%`
    }

    return `${value.toFixed(2)}%`
}


function StrategyComparison({
    result,
}: StrategyComparisonProps) {
    const metrics = [
        {
            label: 'Mean final wealth',
            value: formatCurrency(
                result.finalWealth.mean,
            ),
        },
        {
            label: 'Median final wealth',
            value: formatCurrency(
                result.finalWealth.median,
            ),
        },
        {
            label: 'Mean return',
            value: formatSignedPercent(
                result.returns.mean,
            ),
        },
        {
            label: 'Median return',
            value: formatSignedPercent(
                result.returns.median,
            ),
        },
        {
            label: 'Loss probability',
            value: `${result.lossProbabilityPercent.toFixed(2)}%`,
        },
        {
            label: 'Median maximum drawdown',
            value: formatSignedPercent(
                result.maxDrawdowns.median,
            ),
        },
        {
            label: 'Return standard deviation',
            value: formatSignedPercent(
                result.returns.standardDeviation,
            ),
        },
        {
            label: 'Representative run',
            value: `#${result.representativeRunNumber}`,
        },
    ]

    return (
        <section className= "strategy-panel" >
        <div className="strategy-panel-header" >
            <div>
            <span className="simulation-eyebrow" >
                Overall Monte Carlo results
                    </span>

                    <h2>
                        Random buying performance
        </h2>

        <p>
                        Aggregate performance across{ ' ' }
    { result.runs.length.toLocaleString() }
    { ' ' }
                        completed simulations.
                    </p>
        </div>

        < div className = "strategy-best" >
            <span>
            Simulation runs
                </span>

                <strong>
    { result.runs.length.toLocaleString() }
    </strong>

        <small>
                        Random purchase - date simulations
        </small>
        </div>
        </div>

        < div className = "strategy-table-wrap" >
            <table className="strategy-table" >
                <thead>
                <tr>
                <th>
                Performance metric
                    </th>

                    <th>
    Result
        </th>
        </tr>
        </thead>

        <tbody>
    {
        metrics.map(metric => (
            <tr key= { metric.label } >
            <td>
            <strong>
            { metric.label }
            </strong>
            </td>

            < td className = "strategy-value-strong" >
            { metric.value }
            </td>
            </tr>
        ))
    }
    </tbody>
        </table>
        </div>
        </section>
    )
}


export default StrategyComparison
