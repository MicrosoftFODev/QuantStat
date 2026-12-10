
import NumericInput
    from '../../components/inputs/NumericInput'

import type {
    BelowMeanType,
} from './simulationTypes'

import type {
    SimulationRsiType,
} from './simulationEngine'

interface SimulationSetupProps {
    amountPerPurchase: number
    numberOfPurchases: number
    startingBudget: number

    seed: number
    availableObservations: number

    rsiType: SimulationRsiType
    rsiThreshold: number

    belowMeanType: BelowMeanType
    meanPeriod: number
    belowPercent: number

    loading: boolean
    parametersValid: boolean
    purchaseWarning: string | null

    onAmountChange: (value: number) => void
    onPurchasesChange: (value: number) => void
    onSeedChange: (value: number) => void

    onRsiTypeChange: (value: SimulationRsiType) => void
    onRsiThresholdChange: (value: number) => void

    onBelowMeanTypeChange: (value: BelowMeanType) => void
    onMeanPeriodChange: (value: number) => void
    onBelowPercentChange: (value: number) => void

    onGenerateSeed: () => void
    onRunNewSeed: () => void
    onRun: () => void
}

function currency(value: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 2,
    }).format(value)
}

function SimulationSetup({
    amountPerPurchase,
    numberOfPurchases,
    startingBudget,
    seed,
    availableObservations,

    rsiType,
    rsiThreshold,

    belowMeanType,
    meanPeriod,
    belowPercent,

    loading,
    parametersValid,
    purchaseWarning,

    onAmountChange,
    onPurchasesChange,
    onSeedChange,

    onRsiTypeChange,
    onRsiThresholdChange,

    onBelowMeanTypeChange,
    onMeanPeriodChange,
    onBelowPercentChange,

    onGenerateSeed,
    onRunNewSeed,
    onRun,
}: SimulationSetupProps) {
    return (
        <section className= "simulation-setup" >
        <div className="simulation-setup-header" >
            <div>
            <span className="simulation-eyebrow" >
                Experiment
                </span>

                < h2 > Simulation setup </h2>

                    <p>
                        Configure the investment budget and historical
                        strategy parameters.
                    </p>
        </div>

        < span className = "simulation-sampling-note" >
            Historical strategy testing
                </span>
                </div>

                < div className = "simulation-core-controls" >
                    <label className="simulation-inline-field" >
                        <span>$ / buy </span>

                        < NumericInput
    value = { amountPerPurchase }
    minimum = { 0.01}
    decimalScale = { 2}
    allowNegative = { false}
    onNumericValueChange = { onAmountChange }
        />
        </label>

        < label className = "simulation-inline-field" >
            <span>Purchases </span>

            < NumericInput
    value = { numberOfPurchases }
    minimum = { 1}
    integer
    allowNegative = { false}
    onNumericValueChange = { onPurchasesChange }
        />
        </label>

        < div className = "simulation-inline-stat" >
            <span>Starting budget </span>

                < strong > { currency(startingBudget) } </strong>
                </div>
                </div>

                < div className = "simulation-advanced-panel" >
                    <h3>RSI strategy </h3>

                        < div className = "simulation-core-controls" >
                            <label className="simulation-inline-field" >
                                <span>RSI calculation </span>

                                    < select
    value = { rsiType }
    onChange = {
        event =>
        onRsiTypeChange(
            event.target.value as SimulationRsiType,
                                )
    }
        >
        <option value="wilder" > Wilder </option>
            < option value = "cutler" > Cutler </option>
                < option value = "exponential" > Exponential </option>
                    </select>
                    </label>

                    < label className = "simulation-inline-field" >
                        <span>Buy threshold </span>

                            < NumericInput
    value = { rsiThreshold }
    minimum = { 0}
    maximum = { 100}
    decimalScale = { 2}
    allowNegative = { false}
    onNumericValueChange = { onRsiThresholdChange }
        />
        </label>
        </div>

        <p>
                    A purchase signal is generated when RSI falls below
                    the selected threshold.
                </p>

        < h3 > Below Mean strategy </h3>

            < div className = "simulation-core-controls" >
                <label className="simulation-inline-field" >
                    <span>Mean calculation </span>

                        < select
    value = { belowMeanType }
    onChange = {
        event =>
        onBelowMeanTypeChange(
            event.target.value as BelowMeanType,
                                )
    }
        >
        <option value="rolling" > Rolling </option>
            < option value = "expanding" > Expanding </option>
                </select>
                </label>

                < label className = "simulation-inline-field" >
                    <span>Mean period </span>

                        < NumericInput
    value = { meanPeriod }
    minimum = { 1}
    integer
    allowNegative = { false}
    onNumericValueChange = { onMeanPeriodChange }
        />
        </label>

        < label className = "simulation-inline-field" >
            <span>Below mean(%) </span>

                < NumericInput
    value = { belowPercent }
    minimum = { 0}
    maximum = { 99}
    decimalScale = { 2}
    allowNegative = { false}
    onNumericValueChange = { onBelowPercentChange }
        />
        </label>
        </div>

        <p>
                    A purchase signal is generated when the price falls
                    below the calculated mean by the specified percentage.
                    The mean period applies to the Rolling method.
                </p>
        </div>

    {
        !parametersValid && (
            <div className="error-banner simulation-setup-message" >
                Enter valid investment, purchase, seed and strategy
        parameters.
                </div>
            )
    }

    {
        purchaseWarning && (
            <div className="simulation-warning simulation-setup-message" >
            { purchaseWarning }
                </div>
            )
    }

    <div className="simulation-setup-footer" >
        <details className="simulation-advanced" >
            <summary>Advanced settings </summary>

                < div className = "simulation-advanced-panel" >
                    <label className="simulation-inline-field" >
                        <span>Random seed </span>

                            < NumericInput
    value = { seed }
    minimum = { 0}
    integer
    allowNegative = { false}
    thousandSeparator = { false}
    onNumericValueChange = { onSeedChange }
        />
        </label>

        < div className = "simulation-advanced-value" >
            <span>Random sampling </span>
                < strong > Uniform, without replacement </strong>
                    </div>

                    < div className = "simulation-advanced-value" >
                        <span>Available candles </span>
                            <strong>
    { loading ? '...' : availableObservations }
    </strong>
        </div>

        < div className = "simulation-advanced-actions" >
            <button
                                type="button"
    className = "secondary-button"
    onClick = { onGenerateSeed }
        >
        Regenerate Seed
            </button>

            < button
    type = "button"
    className = "secondary-button"
    disabled = { loading || !parametersValid
}
onClick = { onRunNewSeed }
    >
    Run New Random Sample
        </button>
        </div>
        </div>
        </details>

        < button
type = "button"
className = "primary-button simulation-run-button"
disabled = { loading || !parametersValid}
onClick = { onRun }
    >
{ loading? 'Loading Data...': 'Run All Strategies' }
    </button>
    </div>
    </section>
    )
}

export default SimulationSetup
