
import type {
    DashboardResult,
} from '../../models/market'

import type {
    MonteCarloDistributionSummary,
    MonteCarloParameters,
    MonteCarloResult,
    MonteCarloRun,
    SimulationResult,
} from './simulationTypes'

import {
    buildEquityAnalytics,
    runRandomSimulation,
} from './simulationEngine'


const minimumRunCount = 1
const maximumRunCount = 10_000


interface CompletedRun {
    summary: MonteCarloRun
    result: SimulationResult
}


function normalizeSeed(seed: number): number {
    if (!Number.isFinite(seed)) {
        return 1
    }

    return (Math.trunc(seed) >>> 0) || 1
}


function mixSeed(
    masterSeed: number,
    runIndex: number,
): number {
    let value = normalizeSeed(masterSeed)

    value ^= Math.imul(
        runIndex + 1,
        0x9e3779b1,
    )

    value ^= value >>> 16
    value = Math.imul(value, 0x7feb352d)
    value ^= value >>> 15
    value = Math.imul(value, 0x846ca68b)
    value ^= value >>> 16

    return (value >>> 0) || 1
}


function mean(values: number[]): number {
    if (values.length === 0) {
        return 0
    }

    return values.reduce(
        (total, value) => total + value,
        0,
    ) / values.length
}


function quantile(
    sortedValues: number[],
    probability: number,
): number {
    if (sortedValues.length === 0) {
        return 0
    }

    if (sortedValues.length === 1) {
        return sortedValues[0]
    }

    const p = Math.min(
        1,
        Math.max(0, probability),
    )

    const position =
        (sortedValues.length - 1) * p

    const lower = Math.floor(position)
    const upper = Math.ceil(position)

    if (lower === upper) {
        return sortedValues[lower]
    }

    const weight = position - lower

    return (
        sortedValues[lower] * (1 - weight) +
        sortedValues[upper] * weight
    )
}


function summarize(
    values: number[],
): MonteCarloDistributionSummary {
    if (values.length === 0) {
        return {
            mean: 0,
            median: 0,
            standardDeviation: 0,
            minimum: 0,
            percentile05: 0,
            percentile25: 0,
            percentile75: 0,
            percentile95: 0,
            maximum: 0,
        }
    }

    const sorted = [...values].sort(
        (a, b) => a - b,
    )

    const average = mean(sorted)

    // Sample standard deviation.
    const variance =
        sorted.length <= 1
            ? 0
            : sorted.reduce(
                (total, value) =>
                    total + (value - average) ** 2,
                0,
            ) / (sorted.length - 1)

    return {
        mean: average,

        median: quantile(sorted, 0.5),

        standardDeviation: Math.sqrt(variance),

        minimum: sorted[0],

        percentile05: quantile(sorted, 0.05),

        percentile25: quantile(sorted, 0.25),

        percentile75: quantile(sorted, 0.75),

        percentile95: quantile(sorted, 0.95),

        maximum: sorted[sorted.length - 1],
    }
}


function selectRepresentativeRun(
    completedRuns: CompletedRun[],
): CompletedRun {
    const sortedReturns = completedRuns
        .map(run => run.summary.returnPercent)
        .sort((a, b) => a - b)

    const medianReturn = quantile(
        sortedReturns,
        0.5,
    )

    return [...completedRuns].sort(
        (left, right) => {
            const leftDistance = Math.abs(
                left.summary.returnPercent - medianReturn,
            )

            const rightDistance = Math.abs(
                right.summary.returnPercent - medianReturn,
            )

            if (leftDistance !== rightDistance) {
                return leftDistance - rightDistance
            }

            return (
                left.summary.runNumber -
                right.summary.runNumber
            )
        },
    )[0]
}


export function runMonteCarloSimulation(
    dashboard: DashboardResult,
    parameters: MonteCarloParameters,
): MonteCarloResult {
    if (
        !Number.isInteger(parameters.runCount) ||
        parameters.runCount < minimumRunCount ||
        parameters.runCount > maximumRunCount
    ) {
        throw new Error(
            `Monte Carlo runs must be between ${minimumRunCount} and ${maximumRunCount}.`,
        )
    }

    if (
        !Number.isFinite(parameters.amountPerPurchase) ||
        parameters.amountPerPurchase <= 0
    ) {
        throw new Error(
            'Amount per purchase must be greater than zero.',
        )
    }

    if (
        !Number.isInteger(parameters.requestedPurchases) ||
        parameters.requestedPurchases < 1
    ) {
        throw new Error(
            'The number of requested purchases must be at least one.',
        )
    }

    // Keep the entire selected historical period.
    // Only invalid prices are excluded.
    const validPoints = dashboard.points.filter(
        point =>
            Number.isFinite(point.price) &&
            point.price > 0,
    )

    if (validPoints.length < 2) {
        throw new Error(
            'At least two valid candles are required for Monte Carlo simulation.',
        )
    }

    const normalizedDashboard: DashboardResult = {
        ...dashboard,
        points: validPoints,
    }

    const completedRuns: CompletedRun[] = []

    for (
        let runIndex = 0;
        runIndex < parameters.runCount;
        runIndex++
    ) {
        const seed = mixSeed(
            parameters.masterSeed,
            runIndex,
        )

        // Each run uses the full historical dataset.
        // Only the randomly selected purchase dates differ.
        const result = runRandomSimulation(
            normalizedDashboard,
            parameters.amountPerPurchase,
            parameters.requestedPurchases,
            seed,
        )

        const analytics = buildEquityAnalytics(
            normalizedDashboard,
            result.trades,
            result.startingBudget,
        )

        const summary: MonteCarloRun = {
            runNumber: runIndex + 1,
            seed,
            executedPurchases: result.executedPurchases,
            finalWealth: result.finalWealth,
            returnPercent: result.returnPercent,
            maxDrawdownPercent: analytics.maxDrawdownPercent,
        }

        completedRuns.push({
            summary,
            result,
        })
    }

    const runs = completedRuns.map(
        run => run.summary,
    )

    const returns = runs.map(
        run => run.returnPercent,
    )

    const finalWealth = runs.map(
        run => run.finalWealth,
    )

    const maxDrawdowns = runs.map(
        run => run.maxDrawdownPercent,
    )

    const losses = returns.filter(
        value => value < 0,
    ).length

    const representative = selectRepresentativeRun(
        completedRuns,
    )

    return {
        parameters: {
            ...parameters,
            masterSeed: normalizeSeed(parameters.masterSeed),
        },

        runs,

        finalWealth: summarize(finalWealth),

        returns: summarize(returns),

        maxDrawdowns: summarize(maxDrawdowns),

        lossProbabilityPercent:
            losses / runs.length * 100,

        representativeRunNumber:
            representative.summary.runNumber,

        representativeRandom:
            representative.result,
    }
}
