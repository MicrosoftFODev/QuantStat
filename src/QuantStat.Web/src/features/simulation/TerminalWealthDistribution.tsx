import type {
    HistoricalStrategyResult,
    MonteCarloResult,
} from './simulationTypes'

interface TerminalWealthDistributionProps {
    result: MonteCarloResult
    historicalResults: HistoricalStrategyResult[]
}

const STRATEGY_COLORS: Record<string, string> = {
    random: '#6c8cff',
    dca: '#3b82f6',
    rsi: '#10b981',
    belowMean: '#f59e0b',
    lumpSum: '#ef4444',
}

function formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(value)
}

export default function TerminalWealthDistribution({
    result,
    historicalResults,
}: TerminalWealthDistributionProps) {
    const distribution = result.finalWealth

    const historicalValues = historicalResults.map(
        item => item.simulation.finalWealth,
    )

    // One common scale makes the Monte Carlo range and historical
    // strategy outcomes directly comparable.
    const minimum = Math.min(
        distribution.minimum,
        ...historicalValues,
    )

    const maximum = Math.max(
        distribution.maximum,
        ...historicalValues,
    )

    const range = Math.max(maximum - minimum, 1)

    const position = (value: number): number =>
        Math.max(0, Math.min(100, ((value - minimum) / range) * 100))

    const p05 = position(distribution.percentile05)
    const p25 = position(distribution.percentile25)
    const median = position(distribution.median)
    const p75 = position(distribution.percentile75)
    const p95 = position(distribution.percentile95)

    const percentiles = [
        { label: 'P05', value: distribution.percentile05 },
        { label: 'P25', value: distribution.percentile25 },
        { label: 'Median', value: distribution.median },
        { label: 'P75', value: distribution.percentile75 },
        { label: 'P95', value: distribution.percentile95 },
    ]

    return (
        <section className="chart-card terminal-wealth-card">
            <div className="card-heading">
                <div>
                    <span className="simulation-eyebrow">
                        Historical terminal wealth
                    </span>
                    <h2>Terminal wealth comparison</h2>
                    <p>
                        Monte Carlo outcomes for Random Buying and actual
                        historical terminal wealth for the other strategies.
                    </p>
                </div>
            </div>

            <div className="terminal-wealth-legend">
                {percentiles.map(item => (
                    <span
                        key={item.label}
                        className={item.label === 'Median' ? 'font-semibold' : ''}
                    >
                        {item.label}
                    </span>
                ))}
            </div>

            <div className="terminal-wealth-scale">
                <span>{formatCurrency(minimum)}</span>
                <span>Terminal wealth</span>
                <span>{formatCurrency(maximum)}</span>
            </div>

            <div className="terminal-wealth-rows">
                <article className="terminal-wealth-row">
                    <div className="terminal-wealth-name">
                        <span
                            className="strategy-dot"
                            style={{ backgroundColor: STRATEGY_COLORS.random }}
                        />
                        <div>
                            <strong>Random Buying</strong>
                            <small>
                                Monte Carlo median {formatCurrency(distribution.median)}
                            </small>
                        </div>
                    </div>

                    <div className="terminal-wealth-range">
                        <div
                            className="terminal-range-p05-p95"
                            style={{
                                left: `${p05}%`,
                                width: `${Math.max(p95 - p05, 0.5)}%`,
                            }}
                        />
                        <div
                            className="terminal-range-p25-p75"
                            style={{
                                left: `${p25}%`,
                                width: `${Math.max(p75 - p25, 0.5)}%`,
                                backgroundColor: STRATEGY_COLORS.random,
                            }}
                        />
                        <i
                            className="terminal-marker terminal-marker-p05"
                            style={{ left: `${p05}%` }}
                        />
                        <i
                            className="terminal-marker terminal-marker-p25"
                            style={{ left: `${p25}%` }}
                        />
                        <i
                            className="terminal-marker terminal-marker-median"
                            style={{
                                left: `${median}%`,
                                backgroundColor: STRATEGY_COLORS.random,
                            }}
                        />
                        <i
                            className="terminal-marker terminal-marker-p75"
                            style={{ left: `${p75}%` }}
                        />
                        <i
                            className="terminal-marker terminal-marker-p95"
                            style={{ left: `${p95}%` }}
                        />
                    </div>

                    <div className="terminal-wealth-values">
                        <span>P05 {formatCurrency(distribution.percentile05)}</span>
                        <strong>Median {formatCurrency(distribution.median)}</strong>
                        <span>P95 {formatCurrency(distribution.percentile95)}</span>
                    </div>
                </article>

                {historicalResults.map(item => {
                    const wealth = item.simulation.finalWealth
                    const markerPosition = position(wealth)
                    const color = STRATEGY_COLORS[item.strategy] ?? '#94a3b8'

                    return (
                        <article
                            className="terminal-wealth-row terminal-historical-row"
                            key={item.strategy}
                        >
                            <div className="terminal-wealth-name">
                                <span
                                    className="strategy-dot"
                                    style={{ backgroundColor: color }}
                                />
                                <div>
                                    <strong>{item.label}</strong>
                                    <small>Historical result</small>
                                </div>
                            </div>

                            <div className="terminal-wealth-range terminal-historical-range">
                                <i
                                    className="terminal-marker terminal-historical-marker"
                                    style={{
                                        left: `${markerPosition}%`,
                                        backgroundColor: color,
                                    }}
                                />
                            </div>

                            <div className="terminal-wealth-values terminal-historical-values">
                                <strong>{formatCurrency(wealth)}</strong>
                                <span>
                                    {item.simulation.returnPercent >= 0 ? '+' : ''}
                                    {item.simulation.returnPercent.toFixed(2)}% return
                                </span>
                            </div>
                        </article>
                    )
                })}
            </div>

            <div className="terminal-wealth-note">
                Random Buying shows the distribution across {result.runs.length.toLocaleString()}
                {' '}Monte Carlo runs. DCA, RSI, Below Mean and Lump Sum show
                their individual historical outcomes using the selected parameters.
                Historical results are not statistical percentile distributions.
            </div>
        </section>
    )
}
