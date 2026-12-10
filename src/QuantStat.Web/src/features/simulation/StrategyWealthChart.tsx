import type { HistoricalStrategyResult } from './simulationTypes'

interface StrategyWealthChartProps {
    results: HistoricalStrategyResult[]
    startingBudget: number
}

const COLORS: Record<string, string> = {
    random: '#8b5cf6',
    dca: '#3b82f6',
    rsi: '#10b981',
    belowMean: '#f59e0b',
    lumpSum: '#ef4444',
}

const WIDTH = 960
const HEIGHT = 360
const LEFT = 86
const RIGHT = 24
const TOP = 24
const BOTTOM = 52

function formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(value)
}

function formatDate(value: string): string {
    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return value.slice(0, 10)
    }

    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        year: '2-digit',
    }).format(date)
}

export default function StrategyWealthChart({
    results,
    startingBudget,
}: StrategyWealthChartProps) {
    const validResults = results.filter(
        result => result.analytics.equityCurve.length > 0,
    )

    if (validResults.length === 0) {
        return null
    }

    const chartWidth = WIDTH - LEFT - RIGHT
    const chartHeight = HEIGHT - TOP - BOTTOM

    const allValues = validResults.flatMap(result =>
        result.analytics.equityCurve.map(point => point.wealth),
    )

    const minimum = Math.min(0, startingBudget, ...allValues)
    const maximum = Math.max(1, startingBudget, ...allValues) * 1.08
    const valueRange = maximum - minimum || 1

    const getX = (index: number, length: number) =>
        LEFT + (length <= 1 ? 0 : (index / (length - 1)) * chartWidth)

    const getY = (value: number) =>
        TOP + ((maximum - value) / valueRange) * chartHeight

    const ticks = Array.from(
        { length: 5 },
        (_, index) => minimum + (valueRange * index) / 4,
    )

    const firstCurve = validResults[0].analytics.equityCurve
    const lastCurve = validResults[0].analytics.equityCurve
    const budgetY = getY(startingBudget)

    return (
        <section className="strategy-panel strategy-wealth-panel">
            <div className="strategy-panel-header">
                <div>
                    <span className="simulation-eyebrow">
                        Historical portfolio performance
                    </span>
                    <h2>Portfolio wealth over time</h2>
                    <p>
                        Comparison of portfolio value across all five
                        investment strategies, including unused cash.
                    </p>
                </div>

                <div className="wealth-chart-budget">
                    <span>Starting budget</span>
                    <strong>{formatCurrency(startingBudget)}</strong>
                </div>
            </div>

            <div className="wealth-chart-container">
                <svg
                    className="wealth-chart"
                    viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                    role="img"
                    aria-label="Historical portfolio wealth comparison chart"
                    preserveAspectRatio="xMidYMid meet"
                >
                    {ticks.map((tick, index) => (
                        <g key={index}>
                            <line
                                x1={LEFT}
                                x2={WIDTH - RIGHT}
                                y1={getY(tick)}
                                y2={getY(tick)}
                                className="wealth-grid-line"
                            />
                            <text
                                x={LEFT - 12}
                                y={getY(tick) + 4}
                                textAnchor="end"
                                className="wealth-axis-label"
                            >
                                {formatCurrency(tick)}
                            </text>
                        </g>
                    ))}

                    <line
                        x1={LEFT}
                        x2={WIDTH - RIGHT}
                        y1={budgetY}
                        y2={budgetY}
                        className="wealth-budget-line"
                    />

                    <text
                        x={WIDTH - RIGHT - 4}
                        y={budgetY - 8}
                        textAnchor="end"
                        className="wealth-budget-label"
                    >
                        Starting budget
                    </text>

                    {validResults.map(result => {
                        const curve = result.analytics.equityCurve

                        const path = curve
                            .map((point, index) => {
                                const command = index === 0 ? 'M' : 'L'
                                return `${command} ${getX(index, curve.length)} ${getY(point.wealth)}`
                            })
                            .join(' ')

                        return (
                            <path
                                key={result.strategy}
                                d={path}
                                fill="none"
                                stroke={COLORS[result.strategy] ?? '#94a3b8'}
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        )
                    })}

                    <line
                        x1={LEFT}
                        x2={WIDTH - RIGHT}
                        y1={HEIGHT - BOTTOM}
                        y2={HEIGHT - BOTTOM}
                        className="wealth-axis-line"
                    />

                    <text
                        x={LEFT}
                        y={HEIGHT - 16}
                        textAnchor="start"
                        className="wealth-axis-label"
                    >
                        {formatDate(firstCurve[0].date)}
                    </text>

                    <text
                        x={WIDTH / 2}
                        y={HEIGHT - 16}
                        textAnchor="middle"
                        className="wealth-axis-label"
                    >
                        Historical period
                    </text>

                    <text
                        x={WIDTH - RIGHT}
                        y={HEIGHT - 16}
                        textAnchor="end"
                        className="wealth-axis-label"
                    >
                        {formatDate(lastCurve[lastCurve.length - 1].date)}
                    </text>
                </svg>
            </div>

            <div className="wealth-chart-legend">
                {validResults.map(result => (
                    <div
                        className="wealth-legend-item"
                        key={result.strategy}
                    >
                        <span
                            className="wealth-legend-dot"
                            style={{
                                backgroundColor:
                                    COLORS[result.strategy] ?? '#94a3b8',
                            }}
                        />
                        <span>{result.label}</span>
                    </div>
                ))}
            </div>
        </section>
    )
}
