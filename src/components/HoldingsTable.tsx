import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronUp, ChevronDown, ExternalLink, ArrowUpDown } from 'lucide-react'
import type { Holding, SortDirection, SortField } from '../types'

interface Props {
  holdings: Holding[]
  onSelectSymbol: (symbol: string) => void
}

function SortIcon({ field, active, dir }: { field: string; active: boolean; dir: SortDirection }) {
  if (!active) return <ArrowUpDown size={12} className="text-text-muted" />
  return dir === 'asc' ? (
    <ChevronUp size={12} className="text-accent-blue" />
  ) : (
    <ChevronDown size={12} className="text-accent-blue" />
  )
}

export default function HoldingsTable({ holdings, onSelectSymbol }: Props) {
  const navigate = useNavigate()
  const [sortField, setSortField] = useState<SortField>('currentValue')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [search, setSearch] = useState('')

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDir('desc')
    }
  }

  function handleRowClick(symbol: string) {
    onSelectSymbol(symbol)
    navigate(`/research/${symbol}`)
  }

  const filtered = holdings.filter(h =>
    h.symbol.toLowerCase().includes(search.toLowerCase()) ||
    h.description.toLowerCase().includes(search.toLowerCase())
  )

  const sorted = [...filtered].sort((a, b) => {
    let av = 0
    let bv = 0
    if (sortField === 'symbol') {
      return sortDir === 'asc'
        ? a.symbol.localeCompare(b.symbol)
        : b.symbol.localeCompare(a.symbol)
    }
    if (sortField === 'currentValue') { av = a.currentValue; bv = b.currentValue }
    if (sortField === 'todaysGainLossPct') { av = a.todaysGainLossPct; bv = b.todaysGainLossPct }
    if (sortField === 'totalGainLossPct') { av = a.totalGainLossPct; bv = b.totalGainLossPct }
    if (sortField === 'percentOfAccount') { av = a.percentOfAccount; bv = b.percentOfAccount }
    return sortDir === 'asc' ? av - bv : bv - av
  })

  const fmt$ = (n: number) =>
    '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const fmtPct = (n: number, showSign = true) =>
    (showSign && n >= 0 ? '+' : '') + n.toFixed(2) + '%'

  function ColHeader({
    field,
    label,
    align = 'right',
  }: {
    field: SortField
    label: string
    align?: 'left' | 'right'
  }) {
    const active = sortField === field
    return (
      <th
        className={`py-3 px-3 text-xs font-medium text-text-muted uppercase tracking-wider cursor-pointer select-none hover:text-text-secondary transition-colors ${align === 'right' ? 'text-right' : 'text-left'}`}
        onClick={() => toggleSort(field)}
      >
        <span className="inline-flex items-center gap-1">
          {align === 'right' && <SortIcon field={field} active={active} dir={sortDir} />}
          {label}
          {align === 'left' && <SortIcon field={field} active={active} dir={sortDir} />}
        </span>
      </th>
    )
  }

  return (
    <div className="card fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-text-primary">Holdings</h2>
        <input
          type="text"
          placeholder="Search symbol or name..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="bg-bg-hover border border-bg-border rounded-lg px-3 py-1.5 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-accent-blue/50 w-52 transition-colors"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto -mx-4">
        <table className="w-full min-w-[900px]">
          <thead>
            <tr className="border-b border-bg-border">
              <ColHeader field="symbol" label="Symbol" align="left" />
              <th className="py-3 px-3 text-xs font-medium text-text-muted uppercase tracking-wider text-left">
                Shares
              </th>
              <th className="py-3 px-3 text-xs font-medium text-text-muted uppercase tracking-wider text-right">
                Avg Cost
              </th>
              <th className="py-3 px-3 text-xs font-medium text-text-muted uppercase tracking-wider text-right">
                Last Price
              </th>
              <ColHeader field="currentValue" label="Value" />
              <ColHeader field="todaysGainLossPct" label="Today" />
              <ColHeader field="totalGainLossPct" label="Total Return" />
              <ColHeader field="totalGainLossPct" label="Return %" />
              <ColHeader field="percentOfAccount" label="% Port" />
              <th className="py-3 px-3 text-xs font-medium text-text-muted uppercase tracking-wider text-right">
                Research
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((h, idx) => {
              const todayPos = h.todaysGainLoss >= 0
              const totalPos = h.totalGainLoss >= 0
              return (
                <tr
                  key={h.symbol + idx}
                  className="border-b border-bg-border/50 hover:bg-bg-hover/50 cursor-pointer transition-colors group"
                  onClick={() => handleRowClick(h.symbol)}
                >
                  {/* Symbol */}
                  <td className="py-3.5 px-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-accent-blue/10 flex items-center justify-center shrink-0">
                        <span className="text-accent-blue font-bold text-xs">{h.symbol.slice(0, 2)}</span>
                      </div>
                      <div>
                        <div className="font-semibold text-text-primary text-sm">{h.symbol}</div>
                        <div className="text-text-muted text-xs truncate max-w-[160px]">{h.description}</div>
                      </div>
                    </div>
                  </td>

                  {/* Shares */}
                  <td className="py-3.5 px-3 text-sm number-font text-text-secondary">
                    {h.quantity.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                  </td>

                  {/* Avg Cost */}
                  <td className="py-3.5 px-3 text-sm number-font text-text-secondary text-right">
                    {h.avgCostBasis > 0 ? fmt$(h.avgCostBasis) : '—'}
                  </td>

                  {/* Last Price */}
                  <td className="py-3.5 px-3 text-sm number-font text-text-primary text-right">
                    {fmt$(h.lastPrice)}
                    {h.lastPriceChange !== 0 && (
                      <div className={`text-xs ${h.lastPriceChange >= 0 ? 'positive' : 'negative'}`}>
                        {h.lastPriceChange >= 0 ? '+' : ''}{h.lastPriceChange.toFixed(2)}
                      </div>
                    )}
                  </td>

                  {/* Current Value */}
                  <td className="py-3.5 px-3 number-font text-text-primary font-medium text-right text-sm">
                    {fmt$(h.currentValue)}
                  </td>

                  {/* Today Gain/Loss */}
                  <td className="py-3.5 px-3 text-right">
                    <span className={`text-sm number-font ${todayPos ? 'positive' : 'negative'}`}>
                      {todayPos ? '+' : '-'}{fmt$(h.todaysGainLoss)}
                    </span>
                    <div className={`text-xs number-font ${todayPos ? 'positive' : 'negative'}`}>
                      {fmtPct(h.todaysGainLossPct)}
                    </div>
                  </td>

                  {/* Total Gain/Loss */}
                  <td className="py-3.5 px-3 text-right">
                    <span className={`text-sm number-font ${totalPos ? 'positive' : 'negative'}`}>
                      {totalPos ? '+' : '-'}{fmt$(h.totalGainLoss)}
                    </span>
                  </td>

                  {/* Return % */}
                  <td className="py-3.5 px-3 text-right">
                    <span className={`text-sm number-font px-2 py-0.5 rounded ${totalPos ? 'badge-green' : 'badge-red'}`}>
                      {fmtPct(h.totalGainLossPct)}
                    </span>
                  </td>

                  {/* % Portfolio */}
                  <td className="py-3.5 px-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div className="w-16 bg-bg-hover rounded-full h-1.5 hidden sm:block">
                        <div
                          className="bg-accent-blue h-1.5 rounded-full"
                          style={{ width: `${Math.min(h.percentOfAccount, 100)}%` }}
                        />
                      </div>
                      <span className="text-sm number-font text-text-secondary w-12 text-right">
                        {h.percentOfAccount.toFixed(1)}%
                      </span>
                    </div>
                  </td>

                  {/* Research Link */}
                  <td className="py-3.5 px-3 text-right">
                    <button
                      className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg hover:bg-accent-blue/10 text-accent-blue"
                      onClick={e => { e.stopPropagation(); handleRowClick(h.symbol) }}
                    >
                      <ExternalLink size={13} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {sorted.length === 0 && (
          <div className="text-center py-12 text-text-muted">
            No holdings match your search.
          </div>
        )}
      </div>

      <div className="mt-3 text-text-muted text-xs px-3">
        {sorted.length} of {holdings.length} positions · Click any row to view research
      </div>
    </div>
  )
}
