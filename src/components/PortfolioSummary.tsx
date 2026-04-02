import type { PortfolioSummary } from '../types'
import { TrendingUp, TrendingDown, DollarSign, Percent, Briefcase } from 'lucide-react'

interface Props {
  portfolio: PortfolioSummary
}

function StatCard({
  label,
  value,
  sub,
  isPositive,
  isNeutral,
  icon: Icon,
}: {
  label: string
  value: string
  sub?: string
  isPositive?: boolean
  isNeutral?: boolean
  icon?: React.ElementType
}) {
  const color = isNeutral ? 'text-text-primary' : isPositive ? 'text-accent-green' : 'text-accent-red'

  return (
    <div className="stat-card flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-text-muted text-xs uppercase tracking-wider">{label}</span>
        {Icon && (
          <div className="w-7 h-7 rounded-lg bg-bg-hover flex items-center justify-center">
            <Icon size={13} className="text-text-secondary" />
          </div>
        )}
      </div>
      <div>
        <div className={`number-font text-2xl font-bold ${isNeutral ? 'text-text-primary' : color}`}>
          {value}
        </div>
        {sub && <div className={`text-sm mt-1 ${color}`}>{sub}</div>}
      </div>
    </div>
  )
}

export default function PortfolioSummaryBar({ portfolio }: Props) {
  const fmt = (n: number) =>
    '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  const pctFmt = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`

  const todayPos = portfolio.todaysGainLoss >= 0
  const totalPos = portfolio.totalGainLoss >= 0
  const equities = portfolio.holdings.filter(h => !['SPAXX', 'FDRXX', 'FCASH'].includes(h.symbol.toUpperCase()))

  return (
    <div className="space-y-4 fade-in">
      {/* Account info */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-accent-blue/10 flex items-center justify-center">
            <Briefcase size={14} className="text-accent-blue" />
          </div>
          <div>
            <div className="text-text-primary font-medium">{portfolio.accountName}</div>
            {portfolio.accountNumber && (
              <div className="text-text-muted text-xs">
                Account {portfolio.accountNumber.slice(-4).padStart(portfolio.accountNumber.length, '·')}
              </div>
            )}
          </div>
        </div>
        <div className="text-text-muted text-sm">
          {equities.length} positions
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Total Value"
          value={'$' + portfolio.totalValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          isNeutral
          icon={DollarSign}
        />
        <StatCard
          label="Today's Gain/Loss"
          value={(todayPos ? '+' : '-') + fmt(portfolio.todaysGainLoss)}
          isPositive={todayPos}
          icon={todayPos ? TrendingUp : TrendingDown}
        />
        <StatCard
          label="Total Return"
          value={(totalPos ? '+' : '-') + fmt(portfolio.totalGainLoss)}
          sub={pctFmt(portfolio.totalGainLossPct)}
          isPositive={totalPos}
          icon={Percent}
        />
        <StatCard
          label="Cost Basis"
          value={'$' + portfolio.totalCostBasis.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          isNeutral
          icon={DollarSign}
        />
      </div>
    </div>
  )
}
