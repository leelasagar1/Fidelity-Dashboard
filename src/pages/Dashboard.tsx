import { useState } from 'react'
import type { PortfolioSummary } from '../types'
import UploadCSV from '../components/UploadCSV'
import PortfolioSummaryBar from '../components/PortfolioSummary'
import HoldingsTable from '../components/HoldingsTable'
import AllocationChart from '../components/AllocationChart'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { RefreshCw, Upload } from 'lucide-react'
import { clearPortfolio } from '../utils/financeApi'

interface Props {
  portfolio: PortfolioSummary | null
  portfolioSavedAt: string | null
  onPortfolioLoad: (p: PortfolioSummary) => void
  onSelectSymbol: (s: string) => void
}

function timeAgo(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000)
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`
  return new Date(dateStr).toLocaleDateString()
}

interface GainTooltipProps {
  active?: boolean
  payload?: Array<{ value: number; payload: { name: string } }>
}

function GainTooltip({ active, payload }: GainTooltipProps) {
  if (!active || !payload?.length) return null
  const d = payload[0]
  const pos = d.value >= 0
  return (
    <div className="bg-bg-card border border-bg-border rounded-lg p-3 shadow-xl">
      <p className="font-semibold text-text-primary text-sm">{d.payload.name}</p>
      <p className={`text-xs number-font mt-1 ${pos ? 'positive' : 'negative'}`}>
        {pos ? '+' : ''}${Math.abs(d.value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </p>
    </div>
  )
}

export default function Dashboard({ portfolio, portfolioSavedAt, onPortfolioLoad, onSelectSymbol }: Props) {
  const [reuploadMode, setReuploadMode] = useState(false)

  if (!portfolio || reuploadMode) {
    return (
      <UploadCSV
        onLoad={p => { onPortfolioLoad(p); setReuploadMode(false) }}
        showBack={reuploadMode}
        onBack={() => setReuploadMode(false)}
      />
    )
  }

  // Gain/Loss chart data — top performers and worst performers
  const sorted = [...portfolio.holdings].sort((a, b) => b.totalGainLossPct - a.totalGainLossPct)
  const chartData = sorted.slice(0, 12).map(h => ({
    name: h.symbol,
    value: parseFloat(h.totalGainLoss.toFixed(2)),
    pct: h.totalGainLossPct,
  }))

  return (
    <div className="space-y-6 fade-in">
      {/* Portfolio Summary */}
      <PortfolioSummaryBar portfolio={portfolio} />

      {/* Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        {portfolioSavedAt && (
          <span className="text-text-muted text-xs flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-accent-green" />
            Portfolio data from {timeAgo(portfolioSavedAt)}
          </span>
        )}
        <div className="flex items-center gap-2 ml-auto">
          <button
            onClick={() => setReuploadMode(true)}
            className="flex items-center gap-2 text-text-muted text-xs hover:text-text-secondary transition-colors px-3 py-1.5 rounded-lg border border-bg-border hover:border-bg-hover"
          >
            <Upload size={12} />
            Update CSV
          </button>
          <button
            onClick={async () => { await clearPortfolio().catch(() => {}); window.location.reload() }}
            className="flex items-center gap-2 text-text-muted text-xs hover:text-accent-red transition-colors px-3 py-1.5 rounded-lg border border-bg-border hover:border-accent-red/30"
          >
            <RefreshCw size={12} />
            Clear
          </button>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Allocation Pie */}
        <AllocationChart holdings={portfolio.holdings} />

        {/* Total Return Bar Chart */}
        <div className="card">
          <h2 className="font-semibold text-text-primary mb-4">Total Return by Position</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#8888a8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={v => `$${Math.abs(v) >= 1000 ? (v / 1000).toFixed(0) + 'k' : v}`}
                  tick={{ fill: '#8888a8', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={50}
                />
                <Tooltip content={<GainTooltip />} />
                <Bar dataKey="value" radius={[3, 3, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell
                      key={index}
                      fill={entry.value >= 0 ? '#22c55e' : '#f43f5e'}
                      opacity={0.85}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Top Performers / Worst Performers */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Top Winners */}
        <div className="card">
          <h3 className="text-text-secondary text-sm font-medium mb-3">Top Performers</h3>
          <div className="space-y-2">
            {[...portfolio.holdings]
              .sort((a, b) => b.totalGainLossPct - a.totalGainLossPct)
              .slice(0, 5)
              .map(h => (
                <button
                  key={h.symbol}
                  className="w-full flex items-center justify-between py-2 px-2 rounded-lg hover:bg-bg-hover/50 transition-colors group"
                  onClick={() => onSelectSymbol(h.symbol)}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-md bg-accent-green/10 flex items-center justify-center">
                      <span className="text-accent-green text-xs font-bold">{h.symbol.slice(0, 2)}</span>
                    </div>
                    <span className="text-text-primary text-sm font-medium">{h.symbol}</span>
                  </div>
                  <span className="badge-green number-font">+{h.totalGainLossPct.toFixed(1)}%</span>
                </button>
              ))}
          </div>
        </div>

        {/* Worst Performers */}
        <div className="card">
          <h3 className="text-text-secondary text-sm font-medium mb-3">Underperformers</h3>
          <div className="space-y-2">
            {[...portfolio.holdings]
              .sort((a, b) => a.totalGainLossPct - b.totalGainLossPct)
              .slice(0, 5)
              .map(h => (
                <button
                  key={h.symbol}
                  className="w-full flex items-center justify-between py-2 px-2 rounded-lg hover:bg-bg-hover/50 transition-colors"
                  onClick={() => onSelectSymbol(h.symbol)}
                >
                  <div className="flex items-center gap-2">
                    <div className={`w-7 h-7 rounded-md flex items-center justify-center ${h.totalGainLoss < 0 ? 'bg-accent-red/10' : 'bg-accent-yellow/10'}`}>
                      <span className={`text-xs font-bold ${h.totalGainLoss < 0 ? 'text-accent-red' : 'text-accent-yellow'}`}>
                        {h.symbol.slice(0, 2)}
                      </span>
                    </div>
                    <span className="text-text-primary text-sm font-medium">{h.symbol}</span>
                  </div>
                  <span className={`number-font text-sm ${h.totalGainLoss < 0 ? 'badge-red' : 'badge-yellow'}`}>
                    {h.totalGainLossPct >= 0 ? '+' : ''}{h.totalGainLossPct.toFixed(1)}%
                  </span>
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* Holdings Table */}
      <HoldingsTable holdings={portfolio.holdings} onSelectSymbol={onSelectSymbol} />
    </div>
  )
}
