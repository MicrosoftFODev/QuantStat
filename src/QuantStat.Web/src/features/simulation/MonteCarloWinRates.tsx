
import type {
    MonteCarloResult,
} from './simulationTypes'


interface MonteCarloWinRatesProps {
    result: MonteCarloResult
}


function percent(value: number): string {
    return `${value.toFixed(2)}%`
}


function currency(value: number): string {
    return new Intl.NumberFormat(
        'en-US',
        {
            style: 'currency',
            currency: 'USD',
            maximumFractionDigits: 2,
        },
    ).format(value)
}


function MonteCarloWinRates({
    result,
}: MonteCarloWinRatesProps) {
    const runCount = result.runs.length

    const metrics = [
        {
            label: 'Mean return',
            value: percent(result.returns.mean),
        },
        {
            label: 'Median return',
            value: percent(result.returns.median),
        },
        {
            label: 'Loss probability',
            value: percent(result.lossProbabilityPercent),
        },
        {
            label: 'Median final wealth',
            value: currency(result.finalWealth.median),
        },
        {
            label: 'Mean final wealth',
            value: currency(result.finalWealth.mean),
        },
        {
            label: 'Median maximum drawdown',
            value: percent(result.maxDrawdowns.median),
        },
    ]

    return (
        <section className= "mt-6 overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-950/35 shadow-xl shadow-black/10" >
        <div className="border-b border-slate-700/60 bg-slate-900/40 px-5 py-5 sm:px-6" >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between" >
                <div>
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400" >
                    Monte Carlo analysis
                        </span>

                        < h2 className = "mt-1 text-xl font-semibold text-slate-100" >
                            Random buying outcomes
                                </h2>

                                < p className = "mt-1 max-w-3xl text-sm leading-6 text-slate-400" >
                                    Distribution of outcomes from repeated random purchase - date
              simulations across the complete selected historical period.
              Each run uses the same starting budget and purchase settings.
            </p>
        </div>

        < div className = "rounded-xl border border-slate-700/60 bg-slate-900/60 px-5 py-3" >
            <span className="block text-xs uppercase tracking-wide text-slate-500" >
                Completed runs
                    </span>

                    < strong className = "mt-1 block text-2xl text-slate-100" >
                    { runCount.toLocaleString() }
                        </strong>
                        </div>
                        </div>
                        </div>

                        < div className = "grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 sm:p-6" >
                        {
                            metrics.map(metric => (
                                <article
            key= { metric.label }
            className = "rounded-xl border border-slate-700/50 bg-slate-900/35 p-4"
                                >
                                <span className="block text-xs uppercase tracking-wide text-slate-500" >
                                { metric.label }
                                </span>

                            < strong className = "mt-2 block text-lg font-semibold text-slate-100" >
                            { metric.value }
                            </strong>
                            </article>
                            ))
                        }
                            </div>

                            < div className = "border-t border-slate-700/50 px-5 py-4 sm:px-6" >
                                <p className="text-xs leading-5 text-slate-500" >
                                    These statistics describe the distribution of random - buying
    outcomes.They are not a comparison of investment strategies.
        </p>
        </div>
        </section>
  )
}


export default MonteCarloWinRates
