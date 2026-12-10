
export type AssetClass =
    | 'stock'
    | 'crypto'

export interface SimulationSelection {
    assetClass: AssetClass
    symbol: string
    interval: number
    periodDays: number
}

export interface SimulationTrade {
    index: number
    date: string
    price: number
    amount: number
    quantity: number
    signalDate?: string
    signalValue?: number
}

export interface EquityPoint {
    date: string
    price: number
    accumulatedQuantity: number
    investedCapital: number
    cash: number
    holdingsValue: number
    wealth: number
    drawdownPercent: number
}

export interface EquityAnalytics {
    equityCurve: EquityPoint[]
    maxDrawdownPercent: number
    capitalUtilizationPercent: number
}

export interface SimulationResult {
    seed: number
    requestedPurchases: number
    executedPurchases: number
    amountPerPurchase: number
    startingBudget: number
    investedCapital: number
    unusedCash: number
    totalQuantity: number
    averageEntryPrice: number
    finalPrice: number
    holdingsValue: number
    finalWealth: number
    pnl: number
    returnPercent: number
    trades: SimulationTrade[]
}

export type BelowMeanType =
    | 'rolling'
    | 'expanding'

export type SimulationStrategyId =
    | 'random'
    | 'dca'
    | 'rsi'
    | 'belowMean'
    | 'lumpSum'

// Monte Carlo now controls random buying only.
export interface MonteCarloParameters {
    runCount: number
    masterSeed: number
    amountPerPurchase: number
    requestedPurchases: number
}

// Distribution statistics for random-buying outcomes.
export interface MonteCarloDistributionSummary {
    mean: number
    median: number
    standardDeviation: number
    minimum: number
    percentile05: number
    percentile25: number
    percentile75: number
    percentile95: number
    maximum: number
}

// One Monte Carlo iteration.
export interface MonteCarloRun {
    runNumber: number
    seed: number
    executedPurchases: number
    finalWealth: number
    returnPercent: number
    maxDrawdownPercent: number
}

// Complete Monte Carlo result.
export interface MonteCarloResult {
    parameters: MonteCarloParameters

    runs: MonteCarloRun[]

    finalWealth: MonteCarloDistributionSummary
    returns: MonteCarloDistributionSummary
    maxDrawdowns: MonteCarloDistributionSummary

    lossProbabilityPercent: number

    representativeRunNumber: number
    representativeRandom: SimulationResult
}
export interface HistoricalStrategyResult {
    strategy: SimulationStrategyId
    label: string
    simulation: SimulationResult
    analytics: EquityAnalytics
}