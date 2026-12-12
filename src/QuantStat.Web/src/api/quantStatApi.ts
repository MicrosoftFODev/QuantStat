import type {
  DashboardResult,
  MarketMetadata,
} from '../models/market'


const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.DEV ? 'http://localhost:5094' : '')


export type AssetClass =
  | 'stock'
  | 'crypto'


export function currentAssetClass():
  AssetClass {
  return localStorage.getItem(
    'quantstat-asset-class',
  ) === 'crypto'
    ? 'crypto'
    : 'stock'
}


export function assetClassLabel(
  assetClass: AssetClass,
): string {
  return assetClass === 'crypto'
    ? 'Crypto'
    : 'Stocks'
}


export function defaultSymbolForAssetClass(
  assetClass: AssetClass,
): string {
  return assetClass === 'crypto'
    ? 'BTC/USD'
    : 'AAPL'
}


async function request<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  const response =
    await fetch(
      `${API_BASE_URL}${path}`,
      {
        signal,
        headers: {
          Accept:
            'application/json',
        },
      },
    )

  if (!response.ok) {
    let message =
      `Request failed with status ${response.status}.`

    try {
      const body =
        await response.json()

      message =
        body.error ??
        body.detail ??
        body.title ??
        message
    }
    catch {
      // Keep default message.
    }

    throw new Error(
      message,
    )
  }

  return response.json() as Promise<T>
}


export function getMarkets(
  signal?: AbortSignal,
  assetClass:
    AssetClass =
      currentAssetClass(),
): Promise<MarketMetadata> {
  const query =
    new URLSearchParams({
      assetClass,
    })

  return request<MarketMetadata>(
    `/api/markets?${query.toString()}`,
    signal,
  )
}


export function getDashboard(
  symbol: string,
  interval: number,
  periodDays: number,
  signal?: AbortSignal,
  assetClass:
    AssetClass =
      currentAssetClass(),
  rsiPeriod?: number,
): Promise<DashboardResult> {
  const query =
    new URLSearchParams({
      assetClass,
      symbol,
      interval:
        interval.toString(),
      periodDays:
        periodDays.toString(),
    })

  if (
    rsiPeriod !== undefined
  ) {
    query.set(
      'rsiPeriod',
      rsiPeriod.toString(),
    )
  }

  return request<DashboardResult>(
    `/api/dashboard?${query.toString()}`,
    signal,
  )
}
export interface PortfolioAsset {
  symbol: string
  name: string
  sector: string | null
  currency: string
}

export interface PortfolioAllocation {
  symbol: string
  name: string
  sector: string | null
  weight: number
}

export interface PortfolioMetrics {
  expectedReturnAnnual: number
  varianceAnnual: number
  volatilityAnnual: number
  sharpeRatio: number
  valueAtRisk95: number
  valueAtRisk99: number
  expectedShortfall95: number
  expectedShortfall99: number
  currency: string
  riskMeasureHorizon: string
}

export interface OptimizedPortfolio {
  strategy: string
  allocations: PortfolioAllocation[]
  metrics: PortfolioMetrics
}

export interface EfficientFrontierPoint {
  targetReturnAnnual: number
  allocations: PortfolioAllocation[]
  metrics: PortfolioMetrics
}

export interface FeasiblePortfolioPoint {
  metrics: PortfolioMetrics
}
export interface PortfolioOptimizationResult {
  startDate: string
  endDate: string
  observationCount: number
  assetCount: number
  currency: string
  maximumSharpe: OptimizedPortfolio
  minimumVariance: OptimizedPortfolio
  maximumReturn: OptimizedPortfolio
  equalWeightBenchmark: OptimizedPortfolio
  efficientFrontier: EfficientFrontierPoint[]
  feasiblePortfolios: FeasiblePortfolioPoint[]
}

export interface PortfolioUniverseResponse {
  provider: string
  items: PortfolioAsset[]
  totalCount: number
  page?: number
  pageSize?: number
  totalPages?: number
}

export interface PortfolioOptimizationRequest {
  symbols: string[]
  startDate: string
  endDate: string
  weightConstraints: {
    symbol: string
    minimumWeight: number
    maximumWeight: number
  }[]
  riskFreeRateAnnual: number
  tradingDaysPerYear: number
}

export interface PortfolioOptimizationResponse {
  provider: string
  currency: string
  startDate: string
  endDate: string
  observations: number
  assets: PortfolioAsset[]
  result: PortfolioOptimizationResult
}

export function getDefaultPortfolioUniverse(
  signal?: AbortSignal,
): Promise<PortfolioUniverseResponse> {
  return request<PortfolioUniverseResponse>(
    '/api/portfolio/universe/default',
    signal,
  )
}

export function searchPortfolioUniverse(
  search: string,
  page = 1,
  pageSize = 25,
  signal?: AbortSignal,
): Promise<PortfolioUniverseResponse> {
  const query = new URLSearchParams({
    search,
    page: page.toString(),
    pageSize: pageSize.toString(),
  })

  return request<PortfolioUniverseResponse>(
    `/api/portfolio/universe?${query.toString()}`,
    signal,
  )
}

export function optimizePortfolio(
  payload: PortfolioOptimizationRequest,
  signal?: AbortSignal,
): Promise<PortfolioOptimizationResponse> {
  return fetch(
    `${API_BASE_URL}/api/portfolio/optimize`,
    {
      method: 'POST',
      signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
  ).then(async response => {
    if (!response.ok) {
      let message =
        `Request failed with status ${response.status}.`

      try {
        const body = await response.json()
        message =
          body.error ??
          body.detail ??
          body.title ??
          message
      }
      catch {
        // Keep default message.
      }

      throw new Error(message)
    }

    return response.json() as Promise<PortfolioOptimizationResponse>
  })
}



