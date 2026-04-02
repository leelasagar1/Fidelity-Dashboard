import { Link, useLocation } from 'react-router-dom'
import { TrendingUp, BarChart2, Layers, Star } from 'lucide-react'
import type { PortfolioSummary } from '../types'

interface Props {
  portfolio: PortfolioSummary | null
}

export default function Header({ portfolio }: Props) {
  const location = useLocation()
  const isResearch = location.pathname.startsWith('/research')
  const isWatchlist = location.pathname === '/watchlist'

  const todayGain = portfolio?.todaysGainLoss ?? 0
  const isPositive = todayGain >= 0

  return (
    <header className="border-b border-bg-border bg-bg-secondary sticky top-0 z-50">
      <div className="max-w-[1600px] mx-auto px-4">
        <div className="flex items-center justify-between h-14">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-accent-blue/20 rounded-lg flex items-center justify-center">
              <TrendingUp size={16} className="text-accent-blue" />
            </div>
            <span className="font-semibold text-text-primary tracking-tight">
              Portfolio<span className="text-accent-blue">Pro</span>
            </span>
          </div>

          {/* Nav Tabs */}
          <nav className="flex items-center gap-1">
            <Link
              to="/"
              className={`flex items-center gap-2 px-4 py-4 text-sm font-medium transition-colors border-b-2 ${
                !isResearch
                  ? 'border-accent-blue text-text-primary'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              <Layers size={14} />
              Portfolio
            </Link>
            <Link
              to={portfolio ? `/research/${portfolio.holdings[0]?.symbol || 'AAPL'}` : '/research/AAPL'}
              className={`flex items-center gap-2 px-4 py-4 text-sm font-medium transition-colors border-b-2 ${
                isResearch
                  ? 'border-accent-blue text-text-primary'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              <BarChart2 size={14} />
              Research
            </Link>
            <Link
              to="/watchlist"
              className={`flex items-center gap-2 px-4 py-4 text-sm font-medium transition-colors border-b-2 ${
                isWatchlist
                  ? 'border-accent-yellow text-text-primary'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              <Star size={14} className={isWatchlist ? 'fill-accent-yellow text-accent-yellow' : ''} />
              Watchlist
            </Link>
          </nav>

          {/* Portfolio Value Summary */}
          {portfolio && (
            <div className="flex items-center gap-6 text-sm">
              <div className="text-right hidden sm:block">
                <div className="text-text-muted text-xs uppercase tracking-wider">Portfolio Value</div>
                <div className="number-font font-semibold text-text-primary">
                  ${portfolio.totalValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
              <div className="text-right">
                <div className="text-text-muted text-xs uppercase tracking-wider">Today</div>
                <div className={`number-font font-medium ${isPositive ? 'positive' : 'negative'}`}>
                  {isPositive ? '+' : ''}${todayGain.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
