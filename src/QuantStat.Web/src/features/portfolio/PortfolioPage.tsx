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
  BookOpen,
  X,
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


import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import NumericInput from '../../components/inputs/NumericInput'

import './PortfolioPage.css'


interface WeightBounds {
  minimum: number
  maximum: number
}


const DEFAULT_START_DATE = '2023-12-11'
const DEFAULT_END_DATE = '2026-12-10'
const PAGE_SIZE = 25

const OPTIMIZATION_STAGES = [
  {
    title: 'Preparing market data',
    description: 'Loading adjusted prices and aligning historical trading dates.',
  },
  {
    title: 'Estimating expected returns',
    description: 'Calculating daily returns and annualized expected performance.',
  },
  {
    title: 'Measuring portfolio risk',
    description: 'Estimating asset variances and the covariance matrix.',
  },
  {
    title: 'Applying allocation constraints',
    description: 'Validating individual minimum and maximum asset weights.',
  },
  {
    title: 'Finding optimal allocations',
    description: 'Solving the portfolio optimization models.',
  },
  {
    title: 'Analyzing portfolio performance',
    description: 'Comparing risk, return and risk-adjusted performance.',
  },
]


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


  const [defaultLoading, setDefaultLoading] =
    useState(true)

  const [universeLoading, setUniverseLoading] =
    useState(false)

  const [optimizationLoading, setOptimizationLoading] =
    useState(false)

  const [optimizationStage, setOptimizationStage] = useState<number>(0)

  const [pageError, setPageError] =
    useState<string | null>(null)

  const [optimizationError, setOptimizationError] =
    useState<string | null>(null)

  const [isMathHelpOpen, setIsMathHelpOpen] = useState(false)

  const [response, setResponse] =
    useState<PortfolioOptimizationResponse | null>(null)


  useEffect(() => {
  if (!optimizationLoading) {
    setOptimizationStage(0)
    return
  }

  const interval = window.setInterval(() => {
    setOptimizationStage(current =>
      Math.min(current + 1, OPTIMIZATION_STAGES.length - 1),
    )
  }, 2200)

  return () => window.clearInterval(interval)
}, [optimizationLoading])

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
        response.result.maximumReturn,
        response.result.equalWeightBenchmark,
      ]
    : []
  const frontierChartData = response?.result.efficientFrontier.map(point => ({
    x: point.metrics.volatilityAnnual,
    y: point.metrics.expectedReturnAnnual,
    sharpeRatio: point.metrics.sharpeRatio,
  })) ?? []

  const feasiblePortfolioChartData = response?.result.feasiblePortfolios.map(point => ({
    x: point.metrics.volatilityAnnual,
    y: point.metrics.expectedReturnAnnual,
    sharpeRatio: point.metrics.sharpeRatio,
  })) ?? []
  const minimumVarianceMarker = response
    ? [{
        x: response.result.minimumVariance.metrics.volatilityAnnual,
        y: response.result.minimumVariance.metrics.expectedReturnAnnual,
      }]
    : []

  const maximumSharpeMarker = response
    ? [{
        x: response.result.maximumSharpe.metrics.volatilityAnnual,
        y: response.result.maximumSharpe.metrics.expectedReturnAnnual,
      }]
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

        <button
          type="button"
          className="portfolio-math-help-button"
          onClick={() => setIsMathHelpOpen(true)}
        >
          <BookOpen size={16} />
          Math & Methodology
        </button>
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


        {optimizationLoading && (
          <div
            className="portfolio-progress-panel"
            role="status"
            aria-live="polite"
          >
            <div className="portfolio-progress-header">
              <div>
                <span className="portfolio-progress-eyebrow">
                  QUANTSTAT OPTIMIZATION ENGINE
                </span>

                <h3>
                  {OPTIMIZATION_STAGES[optimizationStage].title}
                </h3>

                <p>
                  {OPTIMIZATION_STAGES[optimizationStage].description}
                </p>
              </div>

              <div className="portfolio-progress-indicator">
                <RefreshCw className="spin" size={19} />
                <span>PROCESSING</span>
              </div>
            </div>

            <div className="portfolio-progress-track">
              <div className="portfolio-progress-bar" />
            </div>

            <div className="portfolio-progress-footer">
              <span>
                Stage {optimizationStage + 1} of {OPTIMIZATION_STAGES.length}
              </span>
              <span>Analyzing {selectedAssets.length} assets</span>
            </div>
          </div>
        )}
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
          {frontierChartData.length > 0 && (
            <section className="portfolio-frontier-panel">
              <div className="portfolio-frontier-heading">
                <div>
                  <div className="portfolio-eyebrow">
                    RISK / RETURN ANALYSIS
                  </div>
                  <h3>Efficient frontier</h3>
                  <p>
                    Optimal risk-return combinations under your portfolio
                    allocation constraints.
                  </p>
                </div>

                <div className="portfolio-frontier-badge">
                  {feasiblePortfolioChartData.length.toLocaleString()} feasible portfolios sampled
                </div>
              </div>

              <div className="portfolio-frontier-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={frontierChartData}
                    margin={{ top: 16, right: 22, bottom: 12, left: 8 }}
                  >
                    <CartesianGrid
                      stroke="var(--border)"
                      strokeDasharray="3 5"
                      vertical={false}
                    />

                    <XAxis
                      type="number"
                      dataKey="x"
                      name="Volatility"
                      tickFormatter={formatPercent}
                      tick={{ fill: "var(--muted)", fontSize: 11 }}
                      axisLine={{ stroke: "var(--border)" }}
                      tickLine={false}
                      domain={["auto", "auto"]}
                      label={{
                        value: "Annualized volatility",
                        position: "insideBottom",
                        offset: -5,
                        fill: "var(--muted)",
                        fontSize: 11,
                      }}
                    />

                    <YAxis
                      type="number"
                      dataKey="y"
                      name="Expected return"
                      tickFormatter={formatPercent}
                      tick={{ fill: "var(--muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={64}
                      domain={["auto", "auto"]}
                    />

                    <Tooltip
                      cursor={{ stroke: "var(--muted)", strokeDasharray: "4 4" }}
                      formatter={(value, name) => [
                        formatPercent(Number(value)),
                        String(name),
                      ]}
                      labelFormatter={(value) =>
                        `Annualized volatility: ${formatPercent(Number(value))}`
                      }
                      contentStyle={{
                        background: "var(--surface)",
                        border: "1px solid var(--border)",
                        borderRadius: 10,
                        color: "var(--text)",
                        fontSize: 12,
                        boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
                      }}
                    />

                    <Legend
                      verticalAlign="top"
                      align="right"
                      height={36}
                      wrapperStyle={{ fontSize: 11, color: "var(--muted)" }}
                    />

                    <Scatter
                      data={feasiblePortfolioChartData}
                      dataKey="y"
                      xAxisId={0}
                      yAxisId={0}
                      name="Feasible portfolios"
                      fill="#94a3b8"
                      fillOpacity={0.28}
                      shape="circle"
                      r={2}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="y"
                      name="Efficient frontier"
                      stroke="#34d399"
                      strokeWidth={2.8}
                      dot={false}
                      activeDot={{ r: 5, strokeWidth: 0 }}
                      isAnimationActive={true}
                      animationDuration={900}
                    />

                    <Scatter
                      data={minimumVarianceMarker}
                      dataKey="y"
                      xAxisId={0}
                      yAxisId={0}
                      name="Minimum Variance"
                      fill="#60a5fa"
                      shape="circle"
                      r={7}
                    />

                    <Scatter
                      data={maximumSharpeMarker}
                      dataKey="y"
                      xAxisId={0}
                      yAxisId={0}
                      name="Maximum Sharpe"
                      fill="#f59e0b"
                      shape="diamond"
                      r={8}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="portfolio-frontier-footer">
                <span>
                  <i className="frontier-dot frontier-dot-minimum" />
                  Minimum Variance
                </span>
                <span>
                  <i className="frontier-dot frontier-dot-sharpe" />
                  Maximum Sharpe
                </span>
                <span>
                  <i className="frontier-line" />
                  Efficient Frontier
                </span>
              </div>
            </section>
          )}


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

      {isMathHelpOpen && (
        <div
          className="portfolio-math-modal-backdrop"
          onClick={() => setIsMathHelpOpen(false)}
        >
          <section
            className="portfolio-math-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="portfolio-math-modal-title"
            onClick={event => event.stopPropagation()}
          >
            <div className="portfolio-math-modal-header">
              <div>
                <div className="portfolio-eyebrow">
                  QUANTITATIVE REFERENCE
                </div>
                <h2 id="portfolio-math-modal-title">
                  Math & Methodology
                </h2>
                <p>
                  The mathematical foundations behind portfolio
                  construction, optimization, and risk measurement.
                </p>
              </div>

              <button
                type="button"
                className="portfolio-math-close"
                aria-label="Close methodology"
                onClick={() => setIsMathHelpOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="portfolio-math-modal-content">
              <section className="portfolio-math-section">
                <h3>1. Portfolio representation</h3>
                <p>
                  A portfolio is represented by a vector of asset
                  weights. Each weight describes the proportion of
                  the portfolio invested in an individual asset.
                </p>

                <div className="portfolio-math-formula">
                  w = (w₁, w₂, …, wₙ)ᵀ
                  <br />
                  ∑ᵢ₌₁ⁿ wᵢ = 1
                  <br />
                  wᵢ ≥ 0, for all i
                </div>

                <p>
                  The weights must sum to 100%. The non-negative
                  weights enforce a long-only portfolio, meaning
                  short selling is not permitted.
                </p>
              </section>

              <section className="portfolio-math-section">
                <h3>2. Expected return and portfolio risk</h3>
                <p>
                  Let μ represent the vector of annualized expected
                  asset returns and Σ the annualized covariance
                  matrix of asset returns.
                </p>

                <div className="portfolio-math-formula">
                  Expected portfolio return:
                  <br />
                  μₚ = wᵀμ
                  <br /><br />
                  Portfolio variance:
                  <br />
                  σₚ² = wᵀΣw
                  <br /><br />
                  Portfolio volatility:
                  <br />
                  σₚ = √(wᵀΣw)
                </div>

                <p>
                  Expected return is the weighted average of asset
                  returns. Risk accounts not only for each asset's
                  volatility, but also for how asset returns move
                  together. This is why covariance matters when
                  diversifying a portfolio.
                </p>
              </section>

              <section className="portfolio-math-section">
                <h3>3. Optimization strategies</h3>

                <h4>Equal Weight</h4>
                <div className="portfolio-math-formula">
                  wᵢ = 1 / N
                </div>
                <p>
                  Allocates the same proportion to every selected
                  asset. It serves as a benchmark for comparison
                  and does not apply the user-defined allocation
                  bounds.
                </p>

                <h4>Maximum Sharpe Ratio</h4>
                <div className="portfolio-math-formula">
                  Maximize: (wᵀμ − rᶠ) / √(wᵀΣw)
                </div>
                <p>
                  Finds the portfolio with the highest expected
                  excess return per unit of volatility. The risk-free
                  rate rᶠ is the annual rate supplied in the
                  optimization settings.
                </p>

                <h4>Minimum Variance</h4>
                <div className="portfolio-math-formula">
                  Minimize: wᵀΣw
                </div>
                <p>
                  Finds the allocation with the lowest estimated
                  portfolio variance, based on the historical
                  covariance between selected assets.
                </p>

                <h4>Maximum Expected Return</h4>
                <div className="portfolio-math-formula">
                  Maximize: wᵀμ
                </div>
                <p>
                  Allocates capital to maximize estimated annual
                  expected return while respecting the portfolio
                  constraints. It does not directly minimize risk
                  or maximize risk-adjusted performance.
                </p>
              </section>

              <section className="portfolio-math-section">
                <h3>4. Portfolio constraints</h3>
                <div className="portfolio-math-formula">
                  ∑ᵢ₌₁ⁿ wᵢ = 1
                  <br />
                  wᵢ ≥ 0
                  <br />
                  wᵢ minimum ≤ wᵢ ≤ wᵢ maximum
                </div>
                <p>
                  The optimized portfolios are fully invested and
                  long-only. Where specified, each asset's minimum
                  and maximum allocation limits are applied
                  individually. The constraints must also be
                  collectively feasible: minimum allocations cannot
                  exceed 100%, and maximum allocations must allow
                  the portfolio to reach 100%.
                </p>
                <p>
                  The Equal Weight portfolio is an unconstrained
                  comparison benchmark and is not subject to
                  user-defined allocation bounds.
                </p>
              </section>

              <section className="portfolio-math-section">
                <h3>5. Historical data and annualization</h3>
                <p>
                  The calculations use historical adjusted closing
                  prices. Daily simple returns are calculated for
                  each asset:
                </p>

                <div className="portfolio-math-formula">
                  rᵢ,ₜ = (Pᵢ,ₜ / Pᵢ,ₜ₋₁) − 1
                </div>

                <p>
                  Returns are aligned by date so that covariance
                  calculations use matching observations. Daily
                  estimates are annualized using 252 trading days:
                </p>

                <div className="portfolio-math-formula">
                  Annual expected return = 252 × daily mean return
                  <br /><br />
                  Annual covariance = 252 × daily covariance
                  <br /><br />
                  Annual volatility = √252 × daily standard deviation
                </div>

                <p>
                  These are historical estimates. They describe
                  the selected observation period and should not
                  be interpreted as guaranteed future performance.
                </p>
              </section>

              <section className="portfolio-math-section">
                <h3>6. Value at Risk and Expected Shortfall</h3>
                <p>
                  Value at Risk (VaR) estimates a loss threshold
                  for a chosen confidence level. Expected Shortfall
                  (ES) estimates the average loss in the tail beyond
                  that threshold.
                </p>

                <div className="portfolio-math-formula">
                  VaR at confidence level α: loss quantile
                  <br /><br />
                  ES at confidence level α: expected tail loss beyond VaR
                </div>

                <p>
                  QuantStat uses a parametric normal-distribution
                  approach with a one-year horizon for these
                  estimates. The results depend on the estimated
                  portfolio return and volatility and on the
                  normality assumption.
                </p>
              </section>

              <section className="portfolio-math-section">
                <h3>7. Efficient Frontier</h3>
                <p>
                  The Efficient Frontier describes portfolios
                  offering the lowest possible risk for each
                  attainable expected return, or equivalently the
                  highest expected return for each level of risk.
                </p>

                <div className="portfolio-math-formula">
                  Minimize: wᵀΣw
                  <br />
                  Subject to: wᵀμ = target return
                  <br />
                  ∑ᵢ₌₁ⁿ wᵢ = 1
                  <br />
                  Subject to the allocation constraints
                </div>

                <p>
                  This is a separate risk-return analysis, not an
                  additional portfolio strategy. The Efficient
                  Frontier is not currently calculated or displayed
                  by this page.
                </p>
              </section>

              <div className="portfolio-math-disclaimer">
                <strong>Important:</strong> Optimization results
                depend on historical estimates and model assumptions.
                They are mathematical outputs, not guarantees of
                future returns.
              </div>
            </div>
          </section>
        </div>
      )}

    </div>
  )
}


export default PortfolioPage








