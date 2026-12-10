
import type {
    MonteCarloResult,
} from './simulationTypes'


interface TerminalWealthDistributionProps {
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
            maximumFractionDigits: 0,
        },
    ).format(value)
}


function TerminalWealthDistribution({
    result,
}: TerminalWealthDistributionProps) {
    const distribution = result.finalWealth

    const percentiles = [
        {
            label: 'P05',
            value: distribution.percentile05,
        },
        {
            label: 'P25',
            value: distribution.percentile25,
        },
        {
            label: 'Median',
            value: distribution.median,
        },
        {
            label: 'P75',
            value: distribution.percentile75,
        },
        {
            label: 'P95',
            value: distribution.percentile95,
        },
    ]

    const minimum = distribution.minimum
    const maximum = distribution.maximum

    const range = Math.max(
        maximum - minimum,
        1,
    )

    const position = (value: number): number =>
        (
            (value - minimum) /
            range
        ) * 100

    const p05 = position(distribution.percentile05)
    const p25 = position(distribution.percentile25)
    const median = position(distribution.median)
    const p75 = position(distribution.percentile75)
    const p95 = position(distribution.percentile95)

    return (
        <section className= "chart-card terminal-wealth-card" >
        <div className="card-heading" >
            <div>
            <span className="simulation-eyebrow" >
                Monte Carlo distribution
                    </span>

                    <h2>
                        Terminal wealth percentiles
        </h2>

        <p>
                        Distribution of final portfolio wealth
                        across{ ' ' }
    { result.runs.length.toLocaleString() }
    { ' ' }
    random - buying simulations.
                    </p>
        </div>
        </div>

        < div className = "terminal-wealth-legend" >
        {
            percentiles.map(item => (
                <span
                        key= { item.label }
                        className = {
                    item.label === 'Median'
                        ? 'font-semibold'
                        : ''
                }
                >
                { item.label }
                </span>
            ))
        }
            </div>

            < div className = "terminal-wealth-scale" >
                <span>
                { formatCurrency(minimum) }
                </span>

                <span>
                    Terminal wealth
        </span>

        <span>
    { formatCurrency(maximum) }
    </span>
        </div>

        < div className = "terminal-wealth-rows" >
            <article className="terminal-wealth-row" >
                <div className="terminal-wealth-name" >
                    <span
                            className="strategy-dot"
    style = {{
        backgroundColor: '#6c8cff',
                            }
}
                        />

    < div >
    <strong>
    Random Buying
        </strong>

        <small>
                                Median{ ' ' }
{ formatCurrency(distribution.median) }
</small>
    </div>
    </div>

    < div className = "terminal-wealth-range" >
        <div
                            className="terminal-range-p05-p95"
style = {{
    left: `${p05}%`,
        width: `${Math.max(p95 - p05, 0.5)}%`,
                            }}
                        />

    < div
className = "terminal-range-p25-p75"
style = {{
    left: `${p25}%`,
        width: `${Math.max(p75 - p25, 0.5)}%`,
            backgroundColor: '#6c8cff',
                            }}
                        />

    < i
className = "terminal-marker terminal-marker-p05"
style = {{
    left: `${p05}%`,
                            }}
                        />

    < i
className = "terminal-marker terminal-marker-p25"
style = {{
    left: `${p25}%`,
                            }}
                        />

    < i
className = "terminal-marker terminal-marker-median"
style = {{
    left: `${median}%`,
        backgroundColor: '#6c8cff',
                            }}
                        />

    < i
className = "terminal-marker terminal-marker-p75"
style = {{
    left: `${p75}%`,
                            }}
                        />

    < i
className = "terminal-marker terminal-marker-p95"
style = {{
    left: `${p95}%`,
                            }}
                        />
    </div>

    < div className = "terminal-wealth-values" >
        <span>
        P05 { formatCurrency(distribution.percentile05) }
</span>

    <strong>
                            Median { formatCurrency(distribution.median) }
</strong>

    <span>
                            P95 { formatCurrency(distribution.percentile95) }
</span>
    </div>
    </article>
    </div>

    < div className = "terminal-wealth-note" >
        P05 - P95 contains the middle 90 % of terminal outcomes.
            P25 - P75 represents the interquartile range.
                The median represents the middle result across all completed runs.
            </div>
    </section>
    )
}


export default TerminalWealthDistribution
