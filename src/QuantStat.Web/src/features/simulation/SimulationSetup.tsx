
import NumericInput
    from '../../components/inputs/NumericInput'


interface SimulationSetupProps {
    amountPerPurchase: number
    numberOfPurchases: number
    startingBudget: number

    seed: number
    availableObservations: number

    loading: boolean
    parametersValid: boolean
    purchaseWarning: string | null

    onAmountChange: (value: number) => void
    onPurchasesChange: (value: number) => void
    onSeedChange: (value: number) => void

    onGenerateSeed: () => void
    onRunNewSeed: () => void
    onRun: () => void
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


function SimulationSetup({
    amountPerPurchase,
    numberOfPurchases,
    startingBudget,
    seed,
    availableObservations,
    loading,
    parametersValid,
    purchaseWarning,
    onAmountChange,
    onPurchasesChange,
    onSeedChange,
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

                <h2>
            Simulation setup
        </h2>

        <p>
            Configure your investment budget and random purchase parameters.
          </p>
        </div>

        < span className = "simulation-sampling-note" >
            Uniform random timing
                </span>
                </div>

                < div className = "simulation-core-controls" >
                    <label className="simulation-inline-field" >
                        <span>
                        $ / buy
                        </span>

                        < NumericInput
    value = { amountPerPurchase }
    minimum = { 0.01}
    decimalScale = { 2}
    allowNegative = { false}
    onNumericValueChange = { onAmountChange }
        />
        </label>

        < label className = "simulation-inline-field" >
            <span>
            Purchases
            </span>

            < NumericInput
    value = { numberOfPurchases }
    minimum = { 1}
    integer
    allowNegative = { false}
    onNumericValueChange = { onPurchasesChange }
        />
        </label>

        < div className = "simulation-inline-stat" >
            <span>
            Budget
            </span>

            <strong>
    { currency(startingBudget) }
    </strong>
        </div>
        </div>

    {
        !parametersValid && (
            <div className="error-banner simulation-setup-message" >
                Enter valid investment, purchase and seed parameters.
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
            <summary>
            Advanced settings
                </summary>

                < div className = "simulation-advanced-panel" >
                    <label className="simulation-inline-field" >
                        <span>
                        Random seed
                            </span>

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
            <span>
            Sampling
            </span>

            <strong>
    Uniform, without replacement
        </strong>
        </div>

        < div className = "simulation-advanced-value" >
            <span>
            Available candles
                </span>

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
{ loading? 'Loading Data...': 'Run Simulation' }
    </button>
    </div>
    </section>
  )
}


export default SimulationSetup
