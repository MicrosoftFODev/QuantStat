
import {
    useEffect,
    useMemo,
    useState,
} from 'react'

import {
    getDashboard,
} from '../../api/quantStatApi'

import type {
    DashboardResult,
} from '../../models/market'

import type {
    BelowMeanType,
    HistoricalStrategyResult,
    MonteCarloResult,
    SimulationResult,
    SimulationSelection,
    SimulationStrategyId,
} from './simulationTypes'

import type {
    SimulationRsiType,
} from './simulationEngine'

import StrategyComparison
    from './StrategyComparison'

import TerminalWealthDistribution
    from './TerminalWealthDistribution'

import SimulationSetup
    from './SimulationSetup'

import MonteCarloWinRates
    from './MonteCarloWinRates'

import {
    buildEquityAnalytics,
    createSeed,
    runDcaSimulation,
    runLumpSumSimulation,
    runBelowMeanSimulation,
    runRsiSimulation,
} from './simulationEngine'

import {
    runMonteCarloSimulation,
} from './monteCarloEngine'


function readSelection(): SimulationSelection {
    const assetClass =
        localStorage.getItem('quantstat-asset-class') === 'crypto'
            ? 'crypto'
            : 'stock'

    const defaultSymbol =
        assetClass === 'crypto'
            ? 'BTC/USD'
            : 'AAPL'

    return {
        assetClass,

        symbol:
            localStorage.getItem('quantstat-symbol') ?? defaultSymbol,

        interval:
            Number(
                localStorage.getItem('quantstat-interval') ?? 1440,
            ),

        periodDays:
            Number(
                localStorage.getItem('quantstat-period-days') ?? 365,
            ),
    }
}


function displaySymbol(symbol: string): string {
    const normalized = symbol.trim()

    if (normalized.includes('/')) {
        return normalized
    }

    const quotes = [
        'USDT', 'USDC', 'USD', 'EUR', 'GBP', 'JPY',
        'CAD', 'AUD', 'CHF', 'BTC', 'ETH',
    ]

    const quote = quotes.find(
        candidate =>
            normalized.endsWith(candidate) &&
            normalized.length > candidate.length,
    )

    if (!quote) {
        return normalized
    }

    return `${normalized.slice(0, -quote.length)}/${quote}`
}


function periodLabel(days: number): string {
    const labels: Record<number, string> = {
        30: '30 Days',
        90: '90 Days',
        180: '180 Days',
        365: '1 Year',
        720: 'Maximum',
    }

    return labels[days] ?? `${days} Days`
}


function intervalLabel(minutes: number): string {
    const labels: Record<number, string> = {
        1: '1 Minute',
        5: '5 Minutes',
        15: '15 Minutes',
        30: '30 Minutes',
        60: '1 Hour',
        240: '4 Hours',
        1440: '1 Day',
        10080: '1 Week',
        21600: '15 Days',
    }

    return labels[minutes] ?? `${minutes} Minutes`
}


function formatPrice(value: number): string {
    return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
    }).format(value)
}


function formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 2,
    }).format(value)
}


function SimulationPage() {
    const [selection, setSelection] =
        useState<SimulationSelection>(readSelection)

    const [dashboard, setDashboard] =
        useState<DashboardResult | null>(null)

    const [loading, setLoading] = useState(true)

    const [error, setError] =
        useState<string | null>(null)

    const [amountPerPurchase, setAmountPerPurchase] =
        useState(100)

    const [numberOfPurchases, setNumberOfPurchases] =
        useState(20)

    const [seed, setSeed] = useState(createSeed)

    const [rsiType, setRsiType] =
        useState<SimulationRsiType>('wilder')

    const [rsiThreshold, setRsiThreshold] =
        useState(30)

    const [belowMeanType, setBelowMeanType] =
        useState<BelowMeanType>('rolling')

    const [meanPeriod, setMeanPeriod] =
        useState(20)

    const [belowPercent, setBelowPercent] =
        useState(5)

    const [monteCarlo, setMonteCarlo] =
        useState<MonteCarloResult | null>(null)

    const [historicalResults, setHistoricalResults] =
        useState<HistoricalStrategyResult[]>([])

    const [selectedStrategy, setSelectedStrategy] =
        useState<SimulationStrategyId>('random')

    const monteCarloRunCount = 1000

    const startingBudget =
        amountPerPurchase * numberOfPurchases

    const availableObservations =
        dashboard?.points.filter(
            point =>
                Number.isFinite(point.price) &&
                point.price > 0,
        ).length ?? 0

    const parametersValid =
        Number.isFinite(amountPerPurchase) &&
        amountPerPurchase > 0 &&
        Number.isInteger(numberOfPurchases) &&
        numberOfPurchases > 0 &&
        Number.isFinite(startingBudget) &&
        Number.isInteger(seed) &&
        seed >= 0 &&
        Number.isFinite(rsiThreshold) &&
        rsiThreshold >= 0 &&
        rsiThreshold <= 100 &&
        Number.isInteger(meanPeriod) &&
        meanPeriod >= 1 &&
        Number.isFinite(belowPercent) &&
        belowPercent >= 0 &&
        belowPercent < 100 &&
        availableObservations >= 2

    const purchaseWarning = useMemo(
        () => {
            if (
                dashboard &&
                numberOfPurchases > availableObservations
            ) {
                return (
                    `Only ${availableObservations} valid candles are available. ` +
                    'Strategies requiring multiple purchases may execute fewer ' +
                    'purchases than requested and retain the remaining budget as cash.'
                )
            }

            return null
        },
        [
            dashboard,
            numberOfPurchases,
            availableObservations,
        ],
    )

    const selectedHistory = historicalResults.find(
        item => item.strategy === selectedStrategy,
    ) ?? null


    const clearResults = (): void => {
        setMonteCarlo(null)
        setHistoricalResults([])
        setSelectedStrategy('random')
    }


    useEffect(() => {
        const synchronizeSelection = (): void => {
            setSelection(readSelection())
            clearResults()
        }

        window.addEventListener(
            'quantstat-market-selection-changed',
            synchronizeSelection,
        )

        window.addEventListener(
            'quantstat-market-selection-invalidated',
            synchronizeSelection,
        )

        window.addEventListener(
            'storage',
            synchronizeSelection,
        )

        return () => {
            window.removeEventListener(
                'quantstat-market-selection-changed',
                synchronizeSelection,
            )

            window.removeEventListener(
                'quantstat-market-selection-invalidated',
                synchronizeSelection,
            )

            window.removeEventListener(
                'storage',
                synchronizeSelection,
            )
        }
    }, [])


    useEffect(() => {
        const controller = new AbortController()

        setLoading(true)
        setError(null)
        setDashboard(null)
        clearResults()

        getDashboard(
            selection.symbol,
            selection.interval,
            selection.periodDays,
            controller.signal,
            selection.assetClass,
            14,
        )
            .then(result => {
                setDashboard(result)
            })
            .catch((reason: unknown) => {
                if (
                    reason instanceof DOMException &&
                    reason.name === 'AbortError'
                ) {
                    return
                }

                setError(
                    reason instanceof Error
                        ? reason.message
                        : 'Simulation data could not be loaded.',
                )
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoading(false)
                }
            })

        return () => controller.abort()
    }, [selection])


    const executeSimulation = (masterSeed: number): void => {
        if (!dashboard || !parametersValid) {
            return
        }

        try {
            setError(null)

            // Normalize the historical dataset once so that every strategy
            // and its equity analytics use identical candle indexes.
            const normalizedDashboard: DashboardResult = {
                ...dashboard,
                points: dashboard.points.filter(
                    point =>
                        Number.isFinite(point.price) &&
                        point.price > 0,
                ),
            }

            const monteCarloResult = runMonteCarloSimulation(
                normalizedDashboard,
                {
                    runCount: monteCarloRunCount,
                    masterSeed,
                    amountPerPurchase,
                    requestedPurchases: numberOfPurchases,
                },
            )

            const randomSimulation =
                monteCarloResult.representativeRandom

            const dcaSimulation = runDcaSimulation(
                normalizedDashboard,
                amountPerPurchase,
                numberOfPurchases,
            )

            const rsiSimulation = runRsiSimulation(
                normalizedDashboard,
                amountPerPurchase,
                numberOfPurchases,
                rsiType,
                rsiThreshold,
            )

            const belowMeanSimulation = runBelowMeanSimulation(
                normalizedDashboard,
                amountPerPurchase,
                numberOfPurchases,
                belowMeanType,
                meanPeriod,
                belowPercent,
            )

            const lumpSumSimulation = runLumpSumSimulation(
                normalizedDashboard,
                amountPerPurchase,
                numberOfPurchases,
            )

            const simulations: {
                strategy: SimulationStrategyId
                label: string
                simulation: SimulationResult
            }[] = [
                    {
                        strategy: 'random',
                        label: 'Random Buying',
                        simulation: randomSimulation,
                    },
                    {
                        strategy: 'dca',
                        label: 'DCA',
                        simulation: dcaSimulation,
                    },
                    {
                        strategy: 'rsi',
                        label: `RSI (${rsiType}, ${rsiThreshold})`,
                        simulation: rsiSimulation,
                    },
                    {
                        strategy: 'belowMean',
                        label: `Below Mean (${belowMeanType})`,
                        simulation: belowMeanSimulation,
                    },
                    {
                        strategy: 'lumpSum',
                        label: 'Lump Sum',
                        simulation: lumpSumSimulation,
                    },
                ]

            const results: HistoricalStrategyResult[] =
                simulations.map(item => ({
                    strategy: item.strategy,
                    label: item.label,
                    simulation: item.simulation,
                    analytics: buildEquityAnalytics(
                        normalizedDashboard,
                        item.simulation.trades,
                        startingBudget,
                    ),
                }))

            setMonteCarlo(monteCarloResult)
            setHistoricalResults(results)
            setSelectedStrategy('random')
        }
        catch (reason: unknown) {
            clearResults()

            setError(
                reason instanceof Error
                    ? reason.message
                    : 'The historical simulations could not be completed.',
            )
        }
    }


    const handleRun = (): void => {
        executeSimulation(seed)
    }


    const handleNewSeed = (): void => {
        const nextSeed = createSeed()

        setSeed(nextSeed)
        clearResults()
    }


    const handleRunNew = (): void => {
        const nextSeed = createSeed()

        setSeed(nextSeed)
        executeSimulation(nextSeed)
    }


    return (
        <>
        <section className= "page-heading" >
        <div>
        <h1>Simulation </h1>

        <p>
                        Historical investment strategy comparison

    {
        monteCarlo && (
            <>
            { ' / '}
                                { monteCarlo.runs.length.toLocaleString() }
        { ' Monte Carlo runs completed' }
        </>
                        )
    }
    </p>
        </div>
        </section>

        < section className = "selection-summary" >
            <div>
            <span>Market </span>
            < strong > { displaySymbol(selection.symbol) } </strong>
            </div>

            < div >
            <span>Asset class </span>
                <strong>
    { selection.assetClass === 'stock' ? 'Stock' : 'Crypto' }
    </strong>
        </div>

        < div >
        <span>Interval </span>
        < strong > { intervalLabel(selection.interval) } </strong>
        </div>

        < div >
        <span>Period </span>
        < strong > { periodLabel(selection.periodDays) } </strong>
        </div>

        < div className = "selection-note" >
            Change the market selection from Markets.
                </div>
                </section>

    {
        error && (
            <div className="error-banner" >
            { error }
                </div>
            )
    }

    <SimulationSetup
                amountPerPurchase={ amountPerPurchase }
    numberOfPurchases = { numberOfPurchases }
    startingBudget = { startingBudget }
    seed = { seed }
    availableObservations = { availableObservations }
    rsiType = { rsiType }
    rsiThreshold = { rsiThreshold }
    belowMeanType = { belowMeanType }
    meanPeriod = { meanPeriod }
    belowPercent = { belowPercent }
    loading = { loading }
    parametersValid = { parametersValid && dashboard !== null
}
purchaseWarning = { purchaseWarning }
onAmountChange = { value => {
    setAmountPerPurchase(value)
    clearResults()
}}
onPurchasesChange = { value => {
    setNumberOfPurchases(value)
    clearResults()
}}
onSeedChange = { value => {
    setSeed(value)
    clearResults()
}}
onRsiTypeChange = { value => {
    setRsiType(value)
    clearResults()
}}
onRsiThresholdChange = { value => {
    setRsiThreshold(value)
    clearResults()
}}
onBelowMeanTypeChange = { value => {
    setBelowMeanType(value)
    clearResults()
}}
onMeanPeriodChange = { value => {
    setMeanPeriod(value)
    clearResults()
}}
onBelowPercentChange = { value => {
    setBelowPercent(value)
    clearResults()
}}
onGenerateSeed = { handleNewSeed }
onRunNewSeed = { handleRunNew }
onRun = { handleRun }
    />

{ monteCarlo && (
        <>
        <MonteCarloWinRates result={ monteCarlo } />

            < StrategyComparison results = { historicalResults } />

                <TerminalWealthDistribution result={ monteCarlo } />
                    </>
            )}

{
    selectedHistory && (
        <section className="strategy-panel" >
            <div className="strategy-panel-header" >
                <div>
                <span className="simulation-eyebrow" >
                    Historical purchase history
                        </span>

                        < h2 > Individual purchase transactions </h2>

                            <p>
    { selectedHistory.label }
    { ' — ' }
    { selectedHistory.simulation.executedPurchases }
    { ' executed purchases' }
    </p>
        </div>

        < label className = "simulation-inline-field" >
            <span>Strategy </span>

            < select
    value = { selectedStrategy }
    onChange = {
        event =>
        setSelectedStrategy(
            event.target.value as SimulationStrategyId,
                                    )
    }
        >
    {
        historicalResults.map(item => (
            <option
                                        key= { item.strategy }
                                        value = { item.strategy }
            >
            { item.label }
            </option>
        ))
    }
        </select>
        </label>
        </div>

        < div className = "strategy-table-wrap" >
            <table className="strategy-table" >
                <thead>
                <tr>
                <th># </th>
                < th > Date </th>
                < th > Price </th>
                < th > Investment </th>
                < th > Quantity </th>
                < th > Signal date </th>
                    < th > Signal value </th>
                        </tr>
                        </thead>

                        <tbody>
    {
        selectedHistory.simulation.trades.map(
            (trade, index) => (
                <tr key= {`${trade.index}-${index}`}>
                    <td>{ trade.index + 1 } </td>
                    < td > { trade.date } </td>
                    < td > { formatPrice(trade.price) } </td>
                    < td > { formatCurrency(trade.amount) } </td>
                    < td > { trade.quantity.toFixed(8) } </td>
                    < td > { trade.signalDate ?? '—' } </td>
                    <td>
    {
        trade.signalValue !== undefined
        ? trade.signalValue.toFixed(2)
        : '—'
    }
    </td>
        </tr>
                                    ),
                                )
}
</tbody>
    </table>

{
    selectedHistory.simulation.trades.length === 0 && (
        <p>
        No purchases were triggered by this strategy
                                during the selected historical period.
                            </p>
                        )
}
</div>
    </section>
            )}

<section className="simulation-disclaimer" >
    Historical simulation only.Results depend on the selected
                market period and do not represent a forecast or investment
recommendation.
            </section>
    </>
    )
}

export default SimulationPage
