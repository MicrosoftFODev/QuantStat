import {
  useEffect,
  useMemo,
  useState,
} from 'react'

import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'

import {
  getDefaultPortfolioUniverse,
  searchPortfolioUniverse,
  optimizePortfolio,
} from '../../api/quantStatApi'

import type {
  PortfolioAsset,
  PortfolioOptimizationResponse,
  OptimizedPortfolio,
} from '../../api/quantStatApi'

import NumericInput from '../../components/inputs/NumericInput'

import './PortfolioPage.css'


interface WeightBounds {
  minimum: number
  maximum: number
}


const DEFAULT_START_DATE = '2023-12-11'
const DEFAULT_END_DATE = '2026-12-10'
const PAGE_SIZE = 25


function formatPercent(value: number): string {
  return `${(value * 100).toFixed(2)}%`
}


function formatNumber(value: number): string {
  return value.toFixed(4)
}


function PortfolioResultCard({
  portfolio,
}: {
  portfolio: OptimizedPortfolio
}) {
  const allocations = [...portfolio.allocations]
    .sort((a, b) => b.weight - a.weight)

  return (
    <section className="portfolio-result-card">
      <div className="portfolio-result-heading">
        <div>
          <h3>{portfolio.strategy}</h3>
          <span>
            {portfolio.allocations.length} assets
          </span>
        </div>
      </div>

      <div className="portfolio-metrics-grid">
        <div className="portfolio-metric">
          <span>Expected return</span>
          <strong className={
            portfolio.metrics.expectedReturnAnnual >= 0
              ? 'metric-positive'
              : 'metric-negative'
          }>
            {formatPercent(
              portfolio.metrics.expectedReturnAnnual,
            )}
          </strong>
        </div>

        <div className="portfolio-metric">
          <span>Annual volatility</span>
          <strong>
            {formatPercent(
              portfolio.metrics.volatilityAnnual,
            )}
          </strong>
        </div>

        <div className="portfolio-metric">
          <span>Sharpe ratio</span>
          <strong>
            {formatNumber(
              portfolio.metrics.sharpeRatio,
            )}
          </strong>
        </div>

        <div className="portfolio-metric">
          <span>Annual variance</span>
          <strong>
            {formatNumber(
              portfolio.metrics.varianceAnnual,
            )}
          </strong>
        </div>
      </div>

      <div className="portfolio-risk-grid">
        <div>
          <span>VaR 95%</span>
          <strong>
            {formatPercent(
              portfolio.metrics.valueAtRisk95,
            )}
          </strong>
        </div>

        <div>
          <span>VaR 99%</span>
          <strong>
            {formatPercent(
              portfolio.metrics.valueAtRisk99,
            )}
          </strong>
        </div>

        <div>
          <span>ES 95%</span>
          <strong>
            {formatPercent(
              portfolio.metrics.expectedShortfall95,
            )}
          </strong>
        </div>

        <div>
          <span>ES 99%</span>
          <strong>
            {formatPercent(
              portfolio.metrics.expectedShortfall99,
            )}
          </strong>
        </div>
      </div>

      <div className="portfolio-allocation-section">
        <h4>Asset allocation</h4>

        <div className="portfolio-allocation-list">
          {allocations.map(allocation => (
            <div
              className="portfolio-allocation-row"
              key={allocation.symbol}
            >
              <div className="portfolio-allocation-name">
                <strong>{allocation.symbol}</strong>
                <span>{allocation.name}</span>
              </div>

              <div className="portfolio-allocation-bar-track">
                <div
                  className="portfolio-allocation-bar"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, allocation.weight * 100),
                    )}%`,
                  }}
                />
              </div>

              <strong className="portfolio-allocation-value">
                {formatPercent(allocation.weight)}
              </strong>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}


function PortfolioPage() {
  const [selectedAssets, setSelectedAssets] =
    useState<PortfolioAsset[]>([])

  const [universeAssets, setUniverseAssets] =
    useState<PortfolioAsset[]>([])

  const [searchText, setSearchText] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  const [bounds, setBounds] =
    useState<Record<string, WeightBounds>>({})

  const [startDate, setStartDate] =
    useState(DEFAULT_START_DATE)

  const [endDate, setEndDate] =
    useState(DEFAULT_END_DATE)

  const [riskFreeRate, setRiskFreeRate] =
    useState(3)

  const [targetReturn, setTargetReturn] =
    useState(10)

  const [defaultLoading, setDefaultLoading] =
    useState(true)

  const [universeLoading, setUniverseLoading] =
    useState(false)

  const [optimizationLoading, setOptimizationLoading] =
    useState(false)

  const [pageError, setPageError] =
    useState<string | null>(null)

  const [optimizationError, setOptimizationError] =
    useState<string | null>(null)

  const [response, setResponse] =
    useState<PortfolioOptimizationResponse | null>(null)


  useEffect(() => {
    const controller = new AbortController()

    async function loadDefaults() {
      setDefaultLoading(true)
      setPageError(null)

      try {
        const result =
          await getDefaultPortfolioUniverse(
            controller.signal,
          )

        setSelectedAssets(result.items)
      }
      catch (error) {
        if (!controller.signal.aborted) {
          setPageError(
            error instanceof Error
              ? error.message
              : 'Unable to load the default stock universe.',
          )
        }
      }
      finally {
        if (!controller.signal.aborted) {
          setDefaultLoading(false)
        }
      }
    }

    void loadDefaults()

    return () => controller.abort()
  }, [])


  useEffect(() => {
    const controller = new AbortController()

    async function loadUniverse() {
      setUniverseLoading(true)

      try {
        const result = await searchPortfolioUniverse(
          appliedSearch,
          page,
          PAGE_SIZE,
          controller.signal,
        )

        setUniverseAssets(result.items)
        setTotalPages(result.totalPages ?? 1)
      }
      catch (error) {
        if (!controller.signal.aborted) {
          setPageError(
            error instanceof Error
              ? error.message
              : 'Unable to search the stock universe.',
          )
        }
      }
      finally {
        if (!controller.signal.aborted) {
          setUniverseLoading(false)
        }
      }
    }

    void loadUniverse()

    return () => controller.abort()
  }, [appliedSearch, page])


  const selectedSymbols = useMemo(
    () => new Set(
      selectedAssets.map(asset => asset.symbol),
    ),
    [selectedAssets],
  )


  function addAsset(asset: PortfolioAsset) {
    setSelectedAssets(current => {
      if (
        current.some(
          item => item.symbol === asset.symbol,
        )
      ) {
        return current
      }

      return [...current, asset]
    })
  }


  function removeAsset(symbol: string) {
    setSelectedAssets(current =>
      current.filter(
        asset => asset.symbol !== symbol,
      ),
    )

    setBounds(current => {
      const updated = { ...current }
      delete updated[symbol]
      return updated
    })
  }


  function updateBound(
    symbol: string,
    field: keyof WeightBounds,
    value: number,
  ) {
    setBounds(current => {
      const existing = current[symbol] ?? {
        minimum: 0,
        maximum: 100,
      }

      return {
        ...current,
        [symbol]: {
          ...existing,
          [field]: value,
        },
      }
    })
  }


  function applySearch() {
    setPage(1)
    setAppliedSearch(searchText.trim())
  }


  async function runOptimization() {
    if (selectedAssets.length < 2) {
      setOptimizationError(
        'Select at least two stocks to optimize a portfolio.',
      )
      return
    }

    if (startDate >= endDate) {
      setOptimizationError(
        'The start date must be earlier than the end date.',
      )
      return
    }

    const constraints = selectedAssets
      .filter(asset => {
        const item = bounds[asset.symbol]

        return item && (
          item.minimum !== 0 ||
          item.maximum !== 100
        )
      })
      .map(asset => {
        const item = bounds[asset.symbol]

        return {
          symbol: asset.symbol,
          minimumWeight: item.minimum / 100,
          maximumWeight: item.maximum / 100,
        }
      })

    setOptimizationLoading(true)
    setOptimizationError(null)
    setResponse(null)

    try {
      const result = await optimizePortfolio({
        symbols: selectedAssets.map(asset => asset.symbol),
        startDate,
        endDate,
        weightConstraints: constraints,
        riskFreeRateAnnual: riskFreeRate / 100,
        targetReturnAnnual: targetReturn / 100,
        tradingDaysPerYear: 252,
      })

      setResponse(result)
    }
    catch (error) {
      setOptimizationError(
        error instanceof Error
          ? error.message
          : 'Portfolio optimization failed.',
      )
    }
    finally {
      setOptimizationLoading(false)
    }
  }


  const portfolios = response
    ? [
        response.result.maximumSharpe,
        response.result.minimumVariance,
        response.result.targetReturn,
        response.result.equalWeightBenchmark,
      ]
    : []


  return (
    <div className="portfolio-page">

      <header className="portfolio-page-header">
        <div>
          <div className="portfolio-eyebrow">
            QUANTITATIVE ANALYSIS
          </div>

          <h1>Portfolio Optimization</h1>

          <p>
            Construct and compare portfolios using historical
            market data and mean-variance optimization.
          </p>
        </div>
      </header>


      <div className="portfolio-notice">
        <strong>Market data currency: USD</strong>
        <span>
          Historical adjusted closing prices are used.
          All portfolio metrics and allocations are calculated in USD.
        </span>
      </div>


      {pageError && (
        <div className="portfolio-error">
          {pageError}
        </div>
      )}


      <div className="portfolio-workspace">

        <section className="portfolio-panel portfolio-universe-panel">
          <div className="portfolio-panel-heading">
            <div>
              <h2>Stock universe</h2>
              <p>
                Search the available stocks and customize your selection.
              </p>
            </div>

            <span className="portfolio-count">
              {selectedAssets.length} selected
            </span>
          </div>


          <div className="portfolio-search">
            <Search size={17} />

            <input
              type="search"
              placeholder="Search by symbol or company name..."
              value={searchText}
              onChange={event =>
                setSearchText(event.target.value)
              }
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  applySearch()
                }
              }}
            />

            <button
              type="button"
              onClick={applySearch}
              disabled={universeLoading}
            >
              Search
            </button>
          </div>


          <div className="portfolio-universe-list">
            {universeLoading ? (
              <div className="portfolio-empty-state">
                <RefreshCw className="spin" size={18} />
                Loading stocks...
              </div>
            ) : universeAssets.length === 0 ? (
              <div className="portfolio-empty-state">
                No stocks found.
              </div>
            ) : (
              universeAssets.map(asset => {
                const isSelected =
                  selectedSymbols.has(asset.symbol)

                return (
                  <div
                    className="portfolio-universe-row"
                    key={asset.symbol}
                  >
                    <div className="portfolio-stock-info">
                      <strong>{asset.symbol}</strong>
                      <span>{asset.name}</span>
                    </div>

                    <button
                      type="button"
                      className={
                        isSelected
                          ? 'portfolio-add-button selected'
                          : 'portfolio-add-button'
                      }
                      disabled={isSelected}
                      onClick={() => addAsset(asset)}
                      title={
                        isSelected
                          ? 'Already selected'
                          : 'Add stock'
                      }
                    >
                      {isSelected ? (
                        'Added'
                      ) : (
                        <>
                          <Plus size={15} />
                          Add
                        </>
                      )}
                    </button>
                  </div>
                )
              })
            )}
          </div>


          <div className="portfolio-pagination">
            <span>
              Page {page} of {totalPages}
            </span>

            <div>
              <button
                type="button"
                disabled={page <= 1 || universeLoading}
                onClick={() =>
                  setPage(current => Math.max(1, current - 1))
                }
              >
                <ChevronLeft size={17} />
              </button>

              <button
                type="button"
                disabled={
                  page >= totalPages ||
                  universeLoading
                }
                onClick={() =>
                  setPage(current =>
                    Math.min(totalPages, current + 1),
                  )
                }
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </section>


        <section className="portfolio-panel portfolio-selection-panel">
          <div className="portfolio-panel-heading">
            <div>
              <h2>Selected portfolio assets</h2>
              <p>
                Configure individual allocation limits.
              </p>
            </div>

            <span className="portfolio-count">
              {selectedAssets.length} assets
            </span>
          </div>


          {defaultLoading ? (
            <div className="portfolio-empty-state">
              Loading default selection...
            </div>
          ) : selectedAssets.length === 0 ? (
            <div className="portfolio-empty-state">
              No stocks selected. Add stocks from the universe.
            </div>
          ) : (
            <div className="portfolio-selected-list">
              {selectedAssets.map(asset => {
                const item = bounds[asset.symbol] ?? {
                  minimum: 0,
                  maximum: 100,
                }

                return (
                  <div
                    className="portfolio-selected-row"
                    key={asset.symbol}
                  >
                    <div className="portfolio-selected-asset">
                      <div>
                        <strong>{asset.symbol}</strong>
                        <span>{asset.name}</span>
                      </div>

                      <button
                        type="button"
                        className="portfolio-remove-button"
                        onClick={() =>
                          removeAsset(asset.symbol)
                        }
                        title={`Remove ${asset.symbol}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div className="portfolio-weight-controls">
                      <label>
                        <span>Minimum weight</span>

                        <NumericInput
                          value={item.minimum}
                          suffix="%"
                          decimalScale={2}
                          minimum={0}
                          maximum={item.maximum}
                          onNumericValueChange={value =>
                            updateBound(
                              asset.symbol,
                              'minimum',
                              value,
                            )
                          }
                        />
                      </label>

                      <label>
                        <span>Maximum weight</span>

                        <NumericInput
                          value={item.maximum}
                          suffix="%"
                          decimalScale={2}
                          minimum={item.minimum}
                          maximum={100}
                          onNumericValueChange={value =>
                            updateBound(
                              asset.symbol,
                              'maximum',
                              value,
                            )
                          }
                        />
                      </label>
                    </div>
                  </div>
                )
              })}
            </div>
          )}


          <div className="portfolio-selection-footer">
            <span>
              Long-only · Fully invested · No leverage
            </span>

            <button
              type="button"
              className="portfolio-reset-button"
              onClick={() => {
                setSelectedAssets([])
                setBounds({})
                setResponse(null)
              }}
            >
              Clear selection
            </button>
          </div>
        </section>

      </div>


      <section className="portfolio-panel portfolio-settings-panel">
        <div className="portfolio-panel-heading">
          <div>
            <h2>Optimization parameters</h2>
            <p>
              Configure the historical period and portfolio assumptions.
            </p>
          </div>
        </div>


        <div className="portfolio-settings-grid">
          <label>
            <span>Historical start date</span>
            <input
              type="date"
              value={startDate}
              max={endDate}
              onChange={event =>
                setStartDate(event.target.value)
              }
            />
          </label>

          <label>
            <span>Historical end date</span>
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={event =>
                setEndDate(event.target.value)
              }
            />
          </label>

          <label>
            <span>Annual risk-free rate</span>
            <NumericInput
              value={riskFreeRate}
              suffix="%"
              decimalScale={2}
              minimum={0}
              maximum={100}
              onNumericValueChange={setRiskFreeRate}
            />
          </label>

          <label>
            <span>Target annual return</span>
            <NumericInput
              value={targetReturn}
              suffix="%"
              decimalScale={2}
              minimum={-100}
              maximum={1000}
              onNumericValueChange={setTargetReturn}
            />
          </label>
        </div>


        <div className="portfolio-optimization-action">
          <div>
            <strong>252 trading days per year</strong>
            <span>
              Daily simple returns · Adjusted close · Annualized statistics
            </span>
          </div>

          <button
            type="button"
            className="portfolio-optimize-button"
            disabled={
              optimizationLoading ||
              defaultLoading ||
              selectedAssets.length < 2
            }
            onClick={() => void runOptimization()}
          >
            {optimizationLoading ? (
              <>
                <RefreshCw className="spin" size={17} />
                Optimizing...
              </>
            ) : (
              <>
                Run optimization
                <ArrowUp size={17} />
              </>
            )}
          </button>
        </div>


        {optimizationError && (
          <div className="portfolio-error">
            {optimizationError}
          </div>
        )}

      </section>


      {response && (
        <section className="portfolio-results-section">
          <div className="portfolio-results-heading">
            <div>
              <div className="portfolio-eyebrow">
                OPTIMIZATION RESULTS
              </div>

              <h2>Portfolio comparison</h2>

              <p>
                {response.observations.toLocaleString()} aligned
                daily observations · {response.assets.length} assets
                · {response.currency}
              </p>
            </div>
          </div>


          <div className="portfolio-results-grid">
            {portfolios.map(portfolio => (
              <PortfolioResultCard
                key={portfolio.strategy}
                portfolio={portfolio}
              />
            ))}
          </div>


          <div className="portfolio-methodology-note">
            <ArrowDown size={16} />

            <span>
              Value at Risk and Expected Shortfall are parametric
              normal estimates over a one-year horizon. The equal-weight
              benchmark is a comparison portfolio and does not apply
              user-defined allocation constraints.
            </span>
          </div>
        </section>
      )}

    </div>
  )
}


export default PortfolioPage
