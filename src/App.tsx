import { Routes, Route, Navigate } from 'react-router-dom'
import { useState, useEffect } from 'react'
import type { PortfolioSummary } from './types'
import Header from './components/Header'
import Dashboard from './pages/Dashboard'
import Research from './pages/Research'
import Watchlist from './pages/Watchlist'
import { getSavedPortfolio, savePortfolio } from './utils/financeApi'
import ChatAssistant from './components/ChatAssistant'

export default function App() {
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null)
  const [portfolioSavedAt, setPortfolioSavedAt] = useState<string | null>(null)
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null)
  const [restoring, setRestoring] = useState(true)

  // Restore portfolio from DB on first load
  useEffect(() => {
    getSavedPortfolio()
      .then(({ portfolio: saved, savedAt }) => {
        if (saved) { setPortfolio(saved); setPortfolioSavedAt(savedAt) }
      })
      .catch(() => {})
      .finally(() => setRestoring(false))
  }, [])

  async function handlePortfolioLoad(p: PortfolioSummary) {
    setPortfolio(p)
    try {
      const { savedAt } = await savePortfolio(p)
      setPortfolioSavedAt(savedAt)
    } catch { /* non-fatal */ }
  }

  if (restoring) {
    return (
      <div className="min-h-screen bg-bg-primary flex items-center justify-center">
        <div className="flex items-center gap-3 text-text-muted">
          <div className="w-4 h-4 border-2 border-accent-blue/30 border-t-accent-blue rounded-full animate-spin" />
          <span className="text-sm">Loading portfolio…</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-bg-primary">
      <Header portfolio={portfolio} />
      <main className="max-w-[1600px] mx-auto px-4 py-6">
        <Routes>
          <Route
            path="/"
            element={
              <Dashboard
                portfolio={portfolio}
                portfolioSavedAt={portfolioSavedAt}
                onPortfolioLoad={handlePortfolioLoad}
                onSelectSymbol={setSelectedSymbol}
              />
            }
          />
          <Route
            path="/research/:symbol"
            element={
              <Research
                portfolio={portfolio}
                selectedSymbol={selectedSymbol}
                onSelectSymbol={setSelectedSymbol}
              />
            }
          />
          <Route path="/watchlist" element={<Watchlist />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <ChatAssistant portfolio={portfolio} />
    </div>
  )
}
