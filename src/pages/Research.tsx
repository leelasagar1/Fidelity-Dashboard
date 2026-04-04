import { useEffect, useState, useCallback, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  ReferenceLine, CartesianGrid, BarChart, Bar, Cell,
} from 'recharts'
import {
  TrendingUp, TrendingDown, ExternalLink, ChevronLeft, ChevronRight,
  Building2, Users, Globe, AlertCircle, RefreshCw, Star,
  Target, Shield, Zap, BookOpen, Search, X, Sparkles,
  TrendingUp as TrendUp, CheckCircle, AlertTriangle, ArrowUpRight,
  ArrowDownRight, Minus, ChevronDown, ChevronUp,
  Newspaper, ClipboardList, Award, XCircle, StarOff,
} from 'lucide-react'
import type { AISummary, CompanyProfile, Decision, FundamentalData, HistoricalPrice, NewsItem, NewsSentiment, RecommendationTrend, ResearchData, StockQuote, TimeRange } from '../types'
import type { PortfolioSummary, Holding } from '../types'
import { fetchQuoteSummary, fetchHistoricalPrices, formatMarketCap, formatNumber, fetchCompanyProfile, fetchNews, fetchNewsSentiment, getDecision, saveDecision, getAICache, getNewsSentimentCache, addToWatchlist, removeFromWatchlist, getWatchlist } from '../utils/financeApi'
import axios from 'axios'

interface Props {
  portfolio: PortfolioSummary | null
  selectedSymbol: string | null
  onSelectSymbol: (s: string) => void
}

const TIME_RANGES: TimeRange[] = ['1M', '3M', '6M', '1Y', '2Y', '5Y']
type SignalTone = 'positive' | 'warning' | 'negative' | 'neutral'

const EMPTY_DECISION: Decision = {
  verdict: null,
  targetPrice: null,
  notes: '',
  thesis: '',
  whyNow: '',
  keyTriggers: '',
  disconfirmingEvidence: '',
  targetAllocationPct: null,
  addPrice: null,
  trimPrice: null,
  thesisBreakPrice: null,
  reviewDate: '',
  checklist: {
    understandBusiness: false,
    balanceSheetAcceptable: false,
    valuationReasonable: false,
    downsideUnderstood: false,
    positionSizeAppropriate: false,
  },
  updatedAt: '',
}

// ── Search ────────────────────────────────────────────────────────────────────
interface SearchResult {
  symbol: string
  name: string
  exchange: string
  type: string
  sector: string
}

function StockSearch({ onSelect }: { onSelect: (symbol: string) => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!query.trim()) { setResults([]); return }
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      try {
        const { data } = await axios.get(`/api/search?q=${encodeURIComponent(query)}`)
        setResults(data)
        setOpen(true)
      } catch { setResults([]) }
      setLoading(false)
    }, 250)
  }, [query])

  function select(symbol: string) {
    setQuery('')
    setResults([])
    setOpen(false)
    onSelect(symbol)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && query.trim()) {
      select(query.trim().toUpperCase())
    }
    if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur() }
  }

  return (
    <div className="relative w-full max-w-sm">
      <div className="flex items-center gap-2 bg-bg-hover border border-bg-border rounded-xl px-3 py-2 focus-within:border-accent-blue/50 transition-colors">
        {loading
          ? <RefreshCw size={14} className="text-text-muted animate-spin shrink-0" />
          : <Search size={14} className="text-text-muted shrink-0" />}
        <input
          ref={inputRef}
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder="Search any stock, ETF…"
          className="bg-transparent text-sm text-text-primary placeholder-text-muted outline-none w-full"
        />
        {query && (
          <button onClick={() => { setQuery(''); setResults([]) }}>
            <X size={13} className="text-text-muted hover:text-text-secondary" />
          </button>
        )}
      </div>

      {open && results.length > 0 && (
        <div className="absolute top-full mt-1 left-0 right-0 z-50 bg-bg-card border border-bg-border rounded-xl shadow-2xl overflow-hidden">
          {results.map(r => (
            <button
              key={r.symbol}
              className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-bg-hover transition-colors text-left"
              onClick={() => select(r.symbol)}
            >
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-md bg-accent-blue/10 flex items-center justify-center shrink-0">
                  <span className="text-accent-blue text-xs font-bold">{r.symbol.slice(0, 2)}</span>
                </div>
                <div>
                  <div className="text-text-primary text-sm font-medium">{r.symbol}</div>
                  <div className="text-text-muted text-xs truncate max-w-[180px]">{r.name}</div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-text-muted text-xs">{r.exchange}</div>
                <div className="text-text-muted text-xs">{r.type}</div>
              </div>
            </button>
          ))}
          <div className="px-4 py-2 border-t border-bg-border text-text-muted text-xs">
            Press Enter to search "{query.toUpperCase()}" directly
          </div>
        </div>
      )}
    </div>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function Skeleton({ w = 'w-24', h = 'h-4' }: { w?: string; h?: string }) {
  return <div className={`skeleton ${w} ${h} rounded`} />
}

function MetricItem({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="metric-row">
      <span className="text-text-secondary text-sm">{label}</span>
      <div className="text-right">
        <span className={`text-sm font-medium number-font ${color || 'text-text-primary'}`}>{value}</span>
        {sub && <div className="text-xs text-text-muted">{sub}</div>}
      </div>
    </div>
  )
}

function Section({ title, icon: Icon, children }: { title: string; icon?: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4">
        {Icon && <Icon size={15} className="text-accent-blue" />}
        <h3 className="font-semibold text-text-primary">{title}</h3>
      </div>
      {children}
    </div>
  )
}

function ScoreBar({ label, score, max = 5, color = 'bg-accent-blue' }: { label: string; score: number; max?: number; color?: string }) {
  const pct = Math.max(0, Math.min(100, (score / max) * 100))
  return (
    <div className="flex items-center gap-3 py-2">
      <span className="text-text-secondary text-sm w-32 shrink-0">{label}</span>
      <div className="flex-1 bg-bg-hover rounded-full h-2">
        <div className={`${color} h-2 rounded-full transition-all duration-700`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-text-primary text-sm number-font w-8 text-right">{score.toFixed(1)}</span>
    </div>
  )
}

// ── Scorecard & Pros/Cons ─────────────────────────────────────────────────────
interface ScoreItem { metric: string; value: string; status: 'pass' | 'warn' | 'fail' | 'na'; note: string }

function computeScorecard(f: FundamentalData): ScoreItem[] {
  const items: ScoreItem[] = []
  if (f.trailingPE > 0) {
    const s = f.trailingPE < 20 ? 'pass' : f.trailingPE < 35 ? 'warn' : 'fail'
    items.push({ metric: 'P/E Ratio', value: `${f.trailingPE.toFixed(1)}x`, status: s, note: s === 'pass' ? 'Attractively valued' : s === 'warn' ? 'Fair to premium' : 'Expensive' })
  } else {
    items.push({ metric: 'P/E Ratio', value: 'N/A', status: 'na', note: 'Not profitable or unavailable' })
  }
  if (f.debtToEquity > 0) {
    const s = f.debtToEquity < 50 ? 'pass' : f.debtToEquity < 150 ? 'warn' : 'fail'
    items.push({ metric: 'Debt / Equity', value: `${(f.debtToEquity / 100).toFixed(2)}x`, status: s, note: s === 'pass' ? 'Low leverage' : s === 'warn' ? 'Moderate leverage' : 'High leverage' })
  } else {
    items.push({ metric: 'Debt / Equity', value: 'N/A', status: 'na', note: 'Not available' })
  }
  if (f.currentRatio > 0) {
    const s = f.currentRatio >= 1.5 ? 'pass' : f.currentRatio >= 1 ? 'warn' : 'fail'
    items.push({ metric: 'Current Ratio', value: f.currentRatio.toFixed(2), status: s, note: s === 'pass' ? 'Good liquidity' : s === 'warn' ? 'Adequate liquidity' : 'Liquidity concern' })
  }
  const fcfS = f.freeCashflow > 0 ? 'pass' : f.freeCashflow < 0 ? 'fail' : 'na'
  items.push({ metric: 'Free Cash Flow', value: f.freeCashflow !== 0 ? formatMarketCap(f.freeCashflow) : 'N/A', status: fcfS, note: fcfS === 'pass' ? 'Positive FCF' : fcfS === 'fail' ? 'Cash burn' : 'Not available' })
  if (f.fiftyTwoWeekChange !== 0) {
    const s = f.fiftyTwoWeekChange > 10 ? 'pass' : f.fiftyTwoWeekChange > -15 ? 'warn' : 'fail'
    items.push({ metric: '52W Change', value: `${f.fiftyTwoWeekChange >= 0 ? '+' : ''}${f.fiftyTwoWeekChange.toFixed(1)}%`, status: s, note: s === 'pass' ? 'Strong momentum' : s === 'warn' ? 'Moderate' : 'Underperforming' })
  }
  if (f.revenueGrowth !== 0) {
    const s = f.revenueGrowth > 10 ? 'pass' : f.revenueGrowth > 0 ? 'warn' : 'fail'
    items.push({ metric: 'Revenue Growth', value: `${f.revenueGrowth >= 0 ? '+' : ''}${f.revenueGrowth.toFixed(1)}%`, status: s, note: s === 'pass' ? 'Strong growth' : s === 'warn' ? 'Moderate growth' : 'Declining' })
  }
  if (f.profitMargins !== 0) {
    const s = f.profitMargins > 15 ? 'pass' : f.profitMargins > 5 ? 'warn' : 'fail'
    items.push({ metric: 'Profit Margin', value: `${f.profitMargins.toFixed(1)}%`, status: s, note: s === 'pass' ? 'Healthy margins' : s === 'warn' ? 'Thin margins' : 'Margin concern' })
  }
  if (f.returnOnEquity !== 0) {
    const s = f.returnOnEquity > 15 ? 'pass' : f.returnOnEquity > 8 ? 'warn' : 'fail'
    items.push({ metric: 'Return on Equity', value: `${f.returnOnEquity.toFixed(1)}%`, status: s, note: s === 'pass' ? 'Excellent capital efficiency' : s === 'warn' ? 'Average' : 'Low returns' })
  }
  if (f.beta > 0) {
    const s = f.beta < 1 ? 'pass' : f.beta < 1.5 ? 'warn' : 'fail'
    items.push({ metric: 'Beta', value: f.beta.toFixed(2), status: s, note: s === 'pass' ? 'Low volatility' : s === 'warn' ? 'Moderate volatility' : 'High volatility' })
  }
  if (f.pegRatio > 0) {
    const s = f.pegRatio < 1 ? 'pass' : f.pegRatio < 2 ? 'warn' : 'fail'
    items.push({ metric: 'PEG Ratio', value: f.pegRatio.toFixed(2), status: s, note: s === 'pass' ? 'Growth at reasonable price' : s === 'warn' ? 'Fairly priced' : 'Growth priced in' })
  }
  return items
}

function computeProsCons(f: FundamentalData): { pros: string[]; cons: string[] } {
  const pros: string[] = []
  const cons: string[] = []
  if (f.freeCashflow > 0) pros.push(`Generates ${formatMarketCap(f.freeCashflow)} in free cash flow`)
  if (f.returnOnEquity > 20) pros.push(`Exceptional ROE of ${f.returnOnEquity.toFixed(1)}% — strong capital efficiency`)
  if (f.revenueGrowth > 15) pros.push(`Strong revenue growth of ${f.revenueGrowth.toFixed(1)}% YoY`)
  if (f.profitMargins > 20) pros.push(`High-quality net margins at ${f.profitMargins.toFixed(1)}%`)
  if (f.debtToEquity > 0 && f.debtToEquity < 50) pros.push(`Low leverage (D/E ${(f.debtToEquity / 100).toFixed(2)}x) — strong balance sheet`)
  if (f.dividendYield > 2) pros.push(`Dividend yield of ${f.dividendYield.toFixed(2)}% provides income`)
  if (f.fiftyTwoWeekChange > 15) pros.push(`Up ${f.fiftyTwoWeekChange.toFixed(1)}% over the past year — strong momentum`)
  if (f.pegRatio > 0 && f.pegRatio < 1) pros.push(`PEG of ${f.pegRatio.toFixed(2)} — growth at a reasonable price`)
  if (f.beta > 0 && f.beta < 0.8) pros.push(`Low beta (${f.beta.toFixed(2)}) — defensive, low correlation to market`)
  if (f.trailingPE > 40) cons.push(`High P/E of ${f.trailingPE.toFixed(1)}x — limited margin of safety`)
  if (f.debtToEquity > 150) cons.push(`Elevated leverage (D/E ${(f.debtToEquity / 100).toFixed(2)}x) increases risk`)
  if (f.freeCashflow < 0) cons.push(`Negative FCF — burning cash faster than generating it`)
  if (f.revenueGrowth < 0) cons.push(`Revenue declining ${Math.abs(f.revenueGrowth).toFixed(1)}% YoY — top-line pressure`)
  if (f.profitMargins < 5 && f.profitMargins !== 0) cons.push(`Thin net margins of ${f.profitMargins.toFixed(1)}% — limited pricing power`)
  if (f.beta > 1.5) cons.push(`High beta (${f.beta.toFixed(2)}) — amplified market volatility`)
  if (f.shortRatio > 7) cons.push(`High short interest (${f.shortRatio.toFixed(1)} days to cover) — bearish sentiment`)
  if (f.fiftyTwoWeekChange < -20) cons.push(`Down ${Math.abs(f.fiftyTwoWeekChange).toFixed(1)}% over the past year — significant underperformance`)
  return { pros: pros.slice(0, 6), cons: cons.slice(0, 6) }
}

function timeAgo(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000)
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

// ── Fundamental-based long-term outlook ───────────────────────────────────────
function generateLongTermOutlook(symbol: string, f: FundamentalData, q: StockQuote) {
  let valScore = 2.5
  if (f.trailingPE > 0) {
    if (f.trailingPE < 15) valScore = 4.5
    else if (f.trailingPE < 25) valScore = 3.5
    else if (f.trailingPE < 40) valScore = 2.5
    else if (f.trailingPE < 60) valScore = 1.5
    else valScore = 0.5
  }
  if (f.pegRatio > 0 && f.pegRatio < 1) valScore = Math.min(5, valScore + 0.5)
  if (f.pegRatio > 3) valScore = Math.max(0, valScore - 0.5)

  let growthScore = 2.5
  if (f.revenueGrowth > 25) growthScore = 5
  else if (f.revenueGrowth > 15) growthScore = 4
  else if (f.revenueGrowth > 8) growthScore = 3
  else if (f.revenueGrowth > 0) growthScore = 2
  else growthScore = 1
  if (f.earningsGrowth > 20) growthScore = Math.min(5, growthScore + 0.5)

  let profitScore = 2.5
  if (f.profitMargins > 25) profitScore = 5
  else if (f.profitMargins > 15) profitScore = 4
  else if (f.profitMargins > 5) profitScore = 3
  else if (f.profitMargins > 0) profitScore = 2
  else profitScore = 1
  if (f.returnOnEquity > 20) profitScore = Math.min(5, profitScore + 0.3)

  let healthScore = 2.5
  const debt = f.debtToEquity / 100
  if (debt < 0.3) healthScore = 5
  else if (debt < 0.7) healthScore = 4
  else if (debt < 1.5) healthScore = 3
  else if (debt < 3) healthScore = 2
  else healthScore = 1
  if (f.currentRatio > 2) healthScore = Math.min(5, healthScore + 0.5)

  let analystScore = 2.5
  if (f.recommendationMean > 0) analystScore = ((5 - f.recommendationMean) / 4) * 5
  if (f.targetMeanPrice > 0 && q.regularMarketPrice > 0) {
    const upside = (f.targetMeanPrice - q.regularMarketPrice) / q.regularMarketPrice * 100
    if (upside > 25) analystScore = Math.min(5, analystScore + 0.5)
    else if (upside < -10) analystScore = Math.max(0, analystScore - 0.5)
  }

  const avg = (valScore + growthScore + profitScore + healthScore + analystScore) / 5

  let rating = 'Hold', ratingColor = 'text-accent-yellow'
  if (avg >= 4) { rating = 'Strong Buy'; ratingColor = 'text-accent-green' }
  else if (avg >= 3.3) { rating = 'Buy'; ratingColor = 'text-accent-green' }
  else if (avg >= 2.6) { rating = 'Hold'; ratingColor = 'text-accent-yellow' }
  else if (avg >= 1.8) { rating = 'Sell'; ratingColor = 'text-accent-red' }
  else { rating = 'Strong Sell'; ratingColor = 'text-accent-red' }

  const bullets: string[] = []
  if (f.trailingPE > 0) {
    const assess = f.trailingPE < 20 ? 'attractively valued' : f.trailingPE < 35 ? 'fairly valued' : 'premium-priced'
    bullets.push(`Trailing P/E of ${f.trailingPE.toFixed(1)}x — ${assess} relative to historical norms`)
  }
  if (f.revenueGrowth > 0) bullets.push(`Revenue growing at ${f.revenueGrowth.toFixed(1)}% YoY`)
  if (f.returnOnEquity > 0) bullets.push(`ROE of ${f.returnOnEquity.toFixed(1)}% — ${f.returnOnEquity > 20 ? 'exceptional' : f.returnOnEquity > 12 ? 'solid' : 'below average'} capital efficiency`)
  if (f.freeCashflow > 0) bullets.push(`Generates ${formatMarketCap(f.freeCashflow)} in free cash flow`)
  if (f.targetMeanPrice > 0 && q.regularMarketPrice > 0) {
    const upside = ((f.targetMeanPrice - q.regularMarketPrice) / q.regularMarketPrice * 100)
    bullets.push(`Analyst consensus target of $${f.targetMeanPrice.toFixed(2)} implies ${upside >= 0 ? '+' : ''}${upside.toFixed(1)}% ${upside >= 0 ? 'upside' : 'downside'}`)
  }

  const catalysts: string[] = []
  if (f.revenueGrowth > 15) catalysts.push('Accelerating top-line growth driven by market expansion')
  if (f.profitMargins > 20) catalysts.push('Industry-leading margins with room for operating leverage')
  if (f.freeCashflow > 0) catalysts.push('Strong FCF generation enabling capital returns and M&A')
  if (catalysts.length === 0) catalysts.push('Monitor upcoming earnings for catalysts', 'Watch for margin expansion opportunities')

  const risks: string[] = []
  if (f.trailingPE > 40) risks.push(`Elevated valuation (P/E ${f.trailingPE.toFixed(0)}x) leaves little room for error`)
  if (f.debtToEquity > 200) risks.push(`High leverage (D/E ${(f.debtToEquity / 100).toFixed(1)}x) increases financial risk`)
  if (f.beta > 1.5) risks.push(`High beta (${f.beta.toFixed(2)}) means amplified volatility vs. market`)
  if (risks.length === 0) risks.push('Macroeconomic headwinds could impact valuations', 'Competition remains a watch item')

  return {
    scores: [
      { label: 'Valuation', score: valScore, color: valScore >= 3.5 ? 'bg-accent-green' : valScore >= 2.5 ? 'bg-accent-yellow' : 'bg-accent-red' },
      { label: 'Growth', score: growthScore, color: growthScore >= 3.5 ? 'bg-accent-green' : growthScore >= 2.5 ? 'bg-accent-blue' : 'bg-accent-red' },
      { label: 'Profitability', score: profitScore, color: profitScore >= 3.5 ? 'bg-accent-green' : profitScore >= 2.5 ? 'bg-accent-blue' : 'bg-accent-red' },
      { label: 'Financial Health', score: healthScore, color: healthScore >= 3.5 ? 'bg-accent-green' : healthScore >= 2.5 ? 'bg-accent-yellow' : 'bg-accent-red' },
      { label: 'Analyst Sentiment', score: analystScore, color: analystScore >= 3.5 ? 'bg-accent-green' : analystScore >= 2.5 ? 'bg-accent-blue' : 'bg-accent-red' },
    ],
    rating, ratingColor, bullets, catalysts, risks,
  }
}

function createEmptyDecision(): Decision {
  return {
    ...EMPTY_DECISION,
    checklist: { ...EMPTY_DECISION.checklist },
  }
}

function normalizeDecision(decision?: Partial<Decision> | null): Decision {
  return {
    ...createEmptyDecision(),
    ...decision,
    checklist: {
      ...EMPTY_DECISION.checklist,
      ...(decision?.checklist ?? {}),
    },
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function formatSignedPercent(value: number, digits = 1): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}%`
}

function formatSignedDollars(value: number): string {
  return `${value >= 0 ? '+' : '-'}$${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function badgeClass(tone: SignalTone) {
  if (tone === 'positive') return 'badge-green'
  if (tone === 'warning') return 'badge-yellow'
  if (tone === 'negative') return 'badge-red'
  return 'badge-blue'
}

function checklistCompletion(decision: Decision) {
  const items = Object.values(decision.checklist)
  const done = items.filter(Boolean).length
  return { done, total: items.length }
}

function valuationScenarioDefaults(f: FundamentalData, q: StockQuote) {
  const peAnchor = f.forwardPE > 0 ? f.forwardPE : f.trailingPE > 0 ? f.trailingPE : 18
  const growthAnchor = f.earningsGrowth !== 0
    ? f.earningsGrowth
    : f.revenueGrowth !== 0
      ? f.revenueGrowth
      : 8

  return {
    years: 3,
    bearGrowth: clamp(growthAnchor - 8, -10, 20),
    baseGrowth: clamp(growthAnchor, -5, 25),
    bullGrowth: clamp(growthAnchor + 8, 0, 35),
    bearPE: clamp(peAnchor - 6, 8, 35),
    basePE: clamp(peAnchor, 10, 40),
    bullPE: clamp(peAnchor + 5, 12, 50),
    currentPrice: q.regularMarketPrice,
  }
}

function fairValueFromScenario(
  q: StockQuote,
  f: FundamentalData,
  years: number,
  growthPct: number,
  exitPE: number
) {
  const peAnchor = f.forwardPE > 0 ? f.forwardPE : f.trailingPE > 0 ? f.trailingPE : 18
  const baseEps = f.forwardEps > 0
    ? f.forwardEps
    : f.trailingEps > 0
      ? f.trailingEps
      : q.regularMarketPrice / Math.max(peAnchor, 1)
  const projectedEps = baseEps * Math.pow(1 + growthPct / 100, years)
  const fairValue = projectedEps * exitPE
  const upsidePct = q.regularMarketPrice > 0
    ? ((fairValue - q.regularMarketPrice) / q.regularMarketPrice) * 100
    : 0
  const annualized = q.regularMarketPrice > 0 && fairValue > 0
    ? (Math.pow(fairValue / q.regularMarketPrice, 1 / years) - 1) * 100
    : 0
  const marginOfSafety = fairValue > 0
    ? ((fairValue - q.regularMarketPrice) / fairValue) * 100
    : 0

  return {
    fairValue,
    projectedEps,
    upsidePct,
    annualized,
    marginOfSafety,
  }
}

function overviewSignals(
  f: FundamentalData,
  q: StockQuote,
  holding: Holding | undefined,
  decision: Decision
): Array<{ label: string; tone: SignalTone; value: string; note: string }> {
  const valuationTone = f.trailingPE > 0 && (f.trailingPE < 20 || (f.pegRatio > 0 && f.pegRatio < 1))
    ? 'positive'
    : f.trailingPE > 40 || f.pegRatio > 2
      ? 'negative'
      : 'warning'

  const valuationValue = valuationTone === 'positive'
    ? 'Attractive'
    : valuationTone === 'negative'
      ? 'Demanding'
      : 'Mixed'

  const qualityScore = [
    f.freeCashflow > 0,
    f.returnOnEquity > 15,
    f.profitMargins > 10,
    f.debtToEquity === 0 || f.debtToEquity < 100,
  ].filter(Boolean).length

  const qualityTone = qualityScore >= 3 ? 'positive' : qualityScore <= 1 ? 'negative' : 'warning'
  const qualityValue = qualityTone === 'positive' ? 'High Quality' : qualityTone === 'negative' ? 'Fragile' : 'Average'

  const momentumTone = (f.fiftyTwoWeekChange > 15 && q.regularMarketPrice >= f.twoHundredDayAverage) || (q.regularMarketPrice >= f.fiftyDayAverage && f.fiftyTwoWeekChange > 0)
    ? 'positive'
    : f.fiftyTwoWeekChange < -15 || (f.twoHundredDayAverage > 0 && q.regularMarketPrice < f.twoHundredDayAverage)
      ? 'negative'
      : 'warning'

  const positionTone = !holding
    ? 'neutral'
    : holding.percentOfAccount >= 15 || (holding.percentOfAccount >= 10 && f.beta > 1.3)
      ? 'negative'
      : holding.percentOfAccount >= 7
        ? 'warning'
        : 'positive'

  let thesisTone: SignalTone = 'neutral'
  let thesisValue = 'Not Logged'
  let thesisNote = 'Add a thesis and review date to make this position decision-ready.'

  if (decision.thesis || decision.verdict || decision.reviewDate) {
    thesisValue = decision.verdict || 'Logged'
    thesisTone = 'positive'
    thesisNote = decision.reviewDate
      ? `Next review ${new Date(decision.reviewDate).toLocaleDateString()}`
      : 'Decision saved, but review timing is still open.'

    if (decision.reviewDate && new Date(decision.reviewDate).getTime() < Date.now()) {
      thesisTone = 'warning'
      thesisNote = `Review overdue since ${new Date(decision.reviewDate).toLocaleDateString()}`
    }
    if (decision.thesisBreakPrice && q.regularMarketPrice <= decision.thesisBreakPrice) {
      thesisTone = 'negative'
      thesisValue = 'Thesis At Risk'
      thesisNote = `Current price is below the thesis-break level of $${decision.thesisBreakPrice.toFixed(2)}.`
    }
  }

  return [
    {
      label: 'Valuation',
      tone: valuationTone,
      value: valuationValue,
      note: f.trailingPE > 0
        ? `Trailing P/E ${f.trailingPE.toFixed(1)}x${f.pegRatio > 0 ? ` · PEG ${f.pegRatio.toFixed(2)}` : ''}`
        : 'Profitability-based multiples are limited right now.',
    },
    {
      label: 'Business Quality',
      tone: qualityTone,
      value: qualityValue,
      note: `${f.freeCashflow > 0 ? 'Positive' : 'Negative'} FCF · ${f.returnOnEquity > 0 ? `${f.returnOnEquity.toFixed(1)}% ROE` : 'ROE N/A'}`,
    },
    {
      label: 'Momentum',
      tone: momentumTone,
      value: momentumTone === 'positive' ? 'Supporting' : momentumTone === 'negative' ? 'Weakening' : 'Neutral',
      note: `${formatSignedPercent(f.fiftyTwoWeekChange)} over 52 weeks${f.twoHundredDayAverage > 0 ? ` · 200D avg $${f.twoHundredDayAverage.toFixed(2)}` : ''}`,
    },
    {
      label: 'Position Risk',
      tone: positionTone,
      value: holding ? `${holding.percentOfAccount.toFixed(1)}% Weight` : 'Not Held',
      note: holding
        ? `A 20% drawdown would move portfolio value by about ${(holding.percentOfAccount * 0.2).toFixed(1)}%.`
        : 'No capital allocated yet.',
    },
    {
      label: 'Thesis Status',
      tone: thesisTone,
      value: thesisValue,
      note: thesisNote,
    },
  ]
}

function decisionTriggerRows(q: StockQuote, decision: Decision) {
  const rows: Array<{ label: string; tone: SignalTone; detail: string }> = []

  if (decision.addPrice) {
    rows.push({
      label: 'Add More',
      tone: q.regularMarketPrice <= decision.addPrice ? 'positive' : 'neutral',
      detail: `${formatSignedPercent(((decision.addPrice - q.regularMarketPrice) / q.regularMarketPrice) * 100)} to $${decision.addPrice.toFixed(2)}`,
    })
  }
  if (decision.targetPrice) {
    rows.push({
      label: 'Target',
      tone: q.regularMarketPrice >= decision.targetPrice ? 'positive' : 'warning',
      detail: `${formatSignedPercent(((decision.targetPrice - q.regularMarketPrice) / q.regularMarketPrice) * 100)} to $${decision.targetPrice.toFixed(2)}`,
    })
  }
  if (decision.trimPrice) {
    rows.push({
      label: 'Trim',
      tone: q.regularMarketPrice >= decision.trimPrice ? 'warning' : 'neutral',
      detail: `${formatSignedPercent(((decision.trimPrice - q.regularMarketPrice) / q.regularMarketPrice) * 100)} to $${decision.trimPrice.toFixed(2)}`,
    })
  }
  if (decision.thesisBreakPrice) {
    rows.push({
      label: 'Thesis Break',
      tone: q.regularMarketPrice <= decision.thesisBreakPrice ? 'negative' : 'neutral',
      detail: `${formatSignedPercent(((decision.thesisBreakPrice - q.regularMarketPrice) / q.regularMarketPrice) * 100)} to $${decision.thesisBreakPrice.toFixed(2)}`,
    })
  }
  if (decision.reviewDate) {
    const due = new Date(decision.reviewDate).getTime() < Date.now()
    rows.push({
      label: 'Review',
      tone: due ? 'warning' : 'neutral',
      detail: `${due ? 'Due since' : 'Planned for'} ${new Date(decision.reviewDate).toLocaleDateString()}`,
    })
  }

  return rows.slice(0, 5)
}

function monitorItems(
  f: FundamentalData,
  q: StockQuote,
  decision: Decision
): Array<{ label: string; current: string; guardrail: string; tone: SignalTone }> {
  const items: Array<{ label: string; current: string; guardrail: string; tone: SignalTone }> = []

  if (f.revenueGrowth !== 0) {
    const floor = Math.max(0, Math.floor(Math.abs(f.revenueGrowth >= 8 ? f.revenueGrowth / 2 : f.revenueGrowth)))
    items.push({
      label: 'Revenue Growth',
      current: `${formatSignedPercent(f.revenueGrowth)}`,
      guardrail: `Keep above ${floor}%`,
      tone: f.revenueGrowth > floor ? 'positive' : 'warning',
    })
  }

  if (f.profitMargins !== 0) {
    const floor = Math.max(5, Math.round(f.profitMargins - 5))
    items.push({
      label: 'Profit Margin',
      current: `${f.profitMargins.toFixed(1)}%`,
      guardrail: `Stay above ${floor}%`,
      tone: f.profitMargins > floor ? 'positive' : 'warning',
    })
  }

  items.push({
    label: 'Free Cash Flow',
    current: f.freeCashflow !== 0 ? formatMarketCap(f.freeCashflow) : 'N/A',
    guardrail: f.freeCashflow > 0 ? 'Remain positive' : 'Turn positive',
    tone: f.freeCashflow > 0 ? 'positive' : 'negative',
  })

  if (f.debtToEquity > 0) {
    const ceiling = (f.debtToEquity / 100) < 1 ? 1 : Math.round((f.debtToEquity / 100) * 1.25 * 10) / 10
    items.push({
      label: 'Debt / Equity',
      current: `${(f.debtToEquity / 100).toFixed(2)}x`,
      guardrail: `Keep below ${ceiling.toFixed(1)}x`,
      tone: f.debtToEquity / 100 < ceiling ? 'positive' : 'warning',
    })
  }

  if (decision.thesisBreakPrice) {
    items.push({
      label: 'Price Discipline',
      current: `$${q.regularMarketPrice.toFixed(2)}`,
      guardrail: `Respect $${decision.thesisBreakPrice.toFixed(2)} thesis-break`,
      tone: q.regularMarketPrice <= decision.thesisBreakPrice ? 'negative' : 'neutral',
    })
  }

  return items.slice(0, 5)
}

function thesisBreakers(f: FundamentalData, decision: Decision) {
  const items: string[] = []
  if (decision.thesisBreakPrice) items.push(`Price breaks below your thesis-break level of $${decision.thesisBreakPrice.toFixed(2)}.`)
  if (f.revenueGrowth > 0) items.push('Revenue growth stalls or turns negative, breaking the growth part of the thesis.')
  if (f.freeCashflow > 0) items.push('Free cash flow flips negative for multiple quarters.')
  if (f.debtToEquity > 0) items.push(`Debt / equity rises materially above ${(Math.max(1, (f.debtToEquity / 100) * 1.25)).toFixed(1)}x.`)
  if (f.profitMargins > 0) items.push(`Profit margins compress below ${Math.max(5, Math.round(f.profitMargins - 5))}%.`)
  return items.slice(0, 4)
}

// ── AI Summary Component ──────────────────────────────────────────────────────
function AIAnalysisPanel({
  symbol,
  fundamentals,
  quote,
  holding,
}: {
  symbol: string
  fundamentals: FundamentalData | null
  quote: StockQuote | null
  holding?: Holding
}) {
  const [aiData, setAiData] = useState<AISummary | null>(null)
  const [fetchedAt, setFetchedAt] = useState<string | null>(null)
  const [cacheLoading, setCacheLoading] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [streamText, setStreamText] = useState('')
  const [expandedSection, setExpandedSection] = useState<string | null>('bull')

  // Load from cache on mount / symbol change
  useEffect(() => {
    setCacheLoading(true)
    setAiData(null)
    setFetchedAt(null)
    setError(null)
    getAICache(symbol)
      .then(({ summary, fetchedAt: fa }) => {
        if (summary) { setAiData(summary); setFetchedAt(fa) }
      })
      .catch(() => {})
      .finally(() => setCacheLoading(false))
  }, [symbol])

  async function runAnalysis() {
    if (!fundamentals || !quote) return
    setLoading(true)
    setError(null)
    setAiData(null)
    setStreamText('')

    try {
      const response = await fetch('/api/ai-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, fundamentals, quote, holding }),
      })

      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error || `HTTP ${response.status}`)
      }

      const reader = response.body!.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let full = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const msg = JSON.parse(line.slice(6))
          if (msg.error) throw new Error(msg.error)
          if (msg.done) {
            if (msg.fetchedAt) setFetchedAt(msg.fetchedAt)
            break
          }
          if (msg.chunk) { full += msg.chunk; setStreamText(full) }
        }
      }

      const jsonMatch = full.match(/\{[\s\S]*\}/)
      if (!jsonMatch) throw new Error('Invalid response format from AI')
      setAiData(JSON.parse(jsonMatch[0]))
      setFetchedAt(prev => prev ?? new Date().toISOString())
      setStreamText('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  const verdictConfig = {
    BUY_MORE: { color: 'text-accent-green', bg: 'bg-accent-green/15 border-accent-green/30', icon: ArrowUpRight, dot: 'bg-accent-green' },
    INITIATE: { color: 'text-accent-green', bg: 'bg-accent-green/15 border-accent-green/30', icon: ArrowUpRight, dot: 'bg-accent-green' },
    HOLD: { color: 'text-accent-yellow', bg: 'bg-accent-yellow/15 border-accent-yellow/30', icon: Minus, dot: 'bg-accent-yellow' },
    TRIM: { color: 'text-accent-yellow', bg: 'bg-accent-yellow/15 border-accent-yellow/30', icon: ArrowDownRight, dot: 'bg-accent-yellow' },
    SELL: { color: 'text-accent-red', bg: 'bg-accent-red/15 border-accent-red/30', icon: ArrowDownRight, dot: 'bg-accent-red' },
  }

  const impactColor = { HIGH: 'text-accent-red', MEDIUM: 'text-accent-yellow', LOW: 'text-accent-green' }
  const signalIcon = { POSITIVE: CheckCircle, NEUTRAL: Minus, NEGATIVE: AlertTriangle }
  const signalColor = { POSITIVE: 'text-accent-green', NEUTRAL: 'text-text-muted', NEGATIVE: 'text-accent-red' }
  const horizonLabel = { SHORT_TERM: '< 1 Year', MEDIUM_TERM: '1–3 Years', LONG_TERM: '3–5 Years' }

  // Cache loading spinner
  if (cacheLoading) {
    return (
      <div className="card flex items-center justify-center py-12 gap-3">
        <RefreshCw size={16} className="text-accent-blue animate-spin" />
        <span className="text-text-muted text-sm">Loading cached analysis…</span>
      </div>
    )
  }

  // Not yet run and no cache
  if (!aiData && !loading && !error && !streamText) {
    return (
      <div className="card flex flex-col items-center justify-center py-16 text-center gap-5">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-blue/20 to-accent-purple/20 border border-accent-blue/20 flex items-center justify-center">
          <Sparkles size={28} className="text-accent-blue" />
        </div>
        <div>
          <h3 className="text-text-primary font-semibold text-lg mb-2">AI Investment Analysis</h3>
          <p className="text-text-secondary text-sm max-w-md">
            Get a comprehensive AI-powered breakdown of {symbol}'s fundamentals, a future outlook score,
            and a clear recommendation — tailored to your position.
          </p>
        </div>
        <button
          onClick={runAnalysis}
          disabled={!fundamentals || !quote}
          className="flex items-center gap-2 bg-accent-blue hover:bg-accent-blue/80 disabled:opacity-40 disabled:cursor-not-allowed text-white px-6 py-2.5 rounded-xl font-medium transition-colors text-sm"
        >
          <Sparkles size={14} />
          Generate AI Analysis
        </button>
        {(!fundamentals || !quote) && (
          <p className="text-text-muted text-xs">Load market data first by visiting Overview tab</p>
        )}
      </div>
    )
  }

  // Loading / streaming
  if (loading) {
    return (
      <div className="card flex flex-col items-center justify-center py-16 gap-5">
        <div className="relative">
          <div className="w-16 h-16 rounded-full border-2 border-accent-blue/20 animate-pulse" />
          <div className="absolute inset-0 flex items-center justify-center">
            <Sparkles size={22} className="text-accent-blue animate-pulse" />
          </div>
        </div>
        <div className="text-center">
          <p className="text-text-primary font-medium mb-1">Analyzing {symbol}…</p>
          <p className="text-text-muted text-sm">Claude is reviewing the fundamentals</p>
        </div>
        {streamText && (
          <div className="w-full max-w-lg bg-bg-hover rounded-xl p-4 text-xs text-text-muted font-mono overflow-hidden max-h-32 relative">
            <div className="overflow-hidden">{streamText.slice(-300)}</div>
            <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-bg-hover to-transparent" />
          </div>
        )}
      </div>
    )
  }

  // Error
  if (error && !aiData) {
    return (
      <div className="card">
        <div className="flex items-start gap-3 bg-accent-red/10 border border-accent-red/20 rounded-xl p-4 mb-4">
          <AlertCircle size={16} className="text-accent-red mt-0.5 shrink-0" />
          <div>
            <p className="text-accent-red font-medium text-sm">Analysis failed</p>
            <p className="text-text-secondary text-xs mt-1">{error}</p>
            {error.includes('ANTHROPIC_API_KEY') && (
              <p className="text-text-muted text-xs mt-2">
                Create a <code className="text-accent-blue">.env</code> file in the project root with{' '}
                <code className="text-accent-blue">ANTHROPIC_API_KEY=sk-ant-...</code> and restart the server.
              </p>
            )}
          </div>
        </div>
        <button onClick={runAnalysis} className="text-accent-blue text-sm hover:underline flex items-center gap-1">
          <RefreshCw size={12} /> Try again
        </button>
      </div>
    )
  }

  if (!aiData) return null

  const vc = verdictConfig[aiData.verdict] || verdictConfig.HOLD
  const VIcon = vc.icon

  function Toggle({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
    const open = expandedSection === id
    return (
      <div className="border border-bg-border rounded-xl overflow-hidden">
        <button
          className="w-full flex items-center justify-between px-4 py-3 hover:bg-bg-hover/50 transition-colors"
          onClick={() => setExpandedSection(open ? null : id)}
        >
          <span className="text-text-primary font-medium text-sm">{label}</span>
          {open ? <ChevronUp size={14} className="text-text-muted" /> : <ChevronDown size={14} className="text-text-muted" />}
        </button>
        {open && <div className="px-4 pb-4 pt-1">{children}</div>}
      </div>
    )
  }

  return (
    <div className="space-y-4 fade-in">
      {/* Cache info bar */}
      <div className="flex items-center justify-between flex-wrap gap-3 px-1">
        <div className="flex items-center gap-2 text-text-muted text-xs">
          <Sparkles size={12} className="text-accent-blue" />
          {fetchedAt ? (
            <span>Analysis from <span className="text-text-secondary">{timeAgo(fetchedAt)}</span></span>
          ) : (
            <span>Fresh analysis</span>
          )}
        </div>
        <button
          onClick={runAnalysis}
          disabled={loading || !fundamentals || !quote}
          className="flex items-center gap-1.5 text-xs text-text-muted hover:text-accent-blue disabled:opacity-40 disabled:cursor-not-allowed transition-colors border border-bg-border hover:border-accent-blue/40 rounded-lg px-3 py-1.5"
        >
          <RefreshCw size={11} className={loading ? 'animate-spin' : ''} />
          Refresh Analysis
        </button>
      </div>

      {/* Verdict Header */}
      <div className={`card border ${vc.bg}`}>
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="flex items-start gap-4">
            <div className={`w-12 h-12 rounded-xl ${vc.bg} border ${vc.bg} flex items-center justify-center shrink-0`}>
              <VIcon size={22} className={vc.color} />
            </div>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <span className={`text-2xl font-bold ${vc.color}`}>{aiData.verdictLabel}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full border ${vc.bg} ${vc.color}`}>
                  {aiData.confidenceLevel} confidence
                </span>
              </div>
              <p className="text-text-primary font-medium mt-1 text-sm leading-relaxed max-w-xl">
                {aiData.headline}
              </p>
            </div>
          </div>

          {/* Future Score */}
          <div className="text-center shrink-0">
            <div className="relative w-20 h-20">
              <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="32" fill="none" stroke="#1e1e35" strokeWidth="6" />
                <circle
                  cx="40" cy="40" r="32" fill="none"
                  stroke={aiData.futureScore >= 7 ? '#22c55e' : aiData.futureScore >= 5 ? '#f59e0b' : '#f43f5e'}
                  strokeWidth="6"
                  strokeDasharray={`${(aiData.futureScore / 10) * 201} 201`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={`text-xl font-bold number-font ${aiData.futureScore >= 7 ? 'text-accent-green' : aiData.futureScore >= 5 ? 'text-accent-yellow' : 'text-accent-red'}`}>
                  {aiData.futureScore.toFixed(1)}
                </span>
              </div>
            </div>
            <div className="text-text-muted text-xs mt-1">Future Score</div>
            <div className="text-text-muted text-xs">{horizonLabel[aiData.timeHorizon]}</div>
          </div>
        </div>

        {/* Executive Summary */}
        <p className="mt-4 text-text-secondary text-sm leading-relaxed border-t border-bg-border/50 pt-4">
          {aiData.executiveSummary}
        </p>

        {/* Action Plan highlight */}
        <div className="mt-4 p-4 bg-bg-primary/60 rounded-xl border border-bg-border/80">
          <div className="flex items-center gap-2 mb-2">
            <Target size={13} className="text-accent-blue" />
            <span className="text-accent-blue text-xs font-semibold uppercase tracking-wider">Action Plan</span>
          </div>
          <p className="text-text-primary text-sm leading-relaxed">{aiData.actionPlan}</p>
        </div>
      </div>

      {/* Price Targets */}
      {aiData.priceTargets && (
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <Target size={14} className="text-accent-blue" />
            <h3 className="font-semibold text-text-primary text-sm">AI Price Targets</h3>
          </div>
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[
              { label: 'Bear Case', val: aiData.priceTargets.bear, color: 'text-accent-red', bg: 'bg-accent-red/10' },
              { label: 'Base Case', val: aiData.priceTargets.base, color: 'text-accent-blue', bg: 'bg-accent-blue/10' },
              { label: 'Bull Case', val: aiData.priceTargets.bull, color: 'text-accent-green', bg: 'bg-accent-green/10' },
            ].map(t => (
              <div key={t.label} className={`${t.bg} rounded-xl p-3 text-center`}>
                <div className="text-text-muted text-xs mb-1">{t.label}</div>
                <div className={`number-font text-lg font-bold ${t.color}`}>${t.val}</div>
                {quote && (
                  <div className={`text-xs number-font mt-0.5 ${t.val >= quote.regularMarketPrice ? 'positive' : 'negative'}`}>
                    {t.val >= quote.regularMarketPrice ? '+' : ''}
                    {(((t.val - quote.regularMarketPrice) / quote.regularMarketPrice) * 100).toFixed(1)}%
                  </div>
                )}
              </div>
            ))}
          </div>
          {aiData.priceTargets.note && (
            <p className="text-text-muted text-xs leading-relaxed">{aiData.priceTargets.note}</p>
          )}
        </div>
      )}

      {/* Key Metrics */}
      {aiData.keyMetrics?.length > 0 && (
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <Zap size={14} className="text-accent-blue" />
            <h3 className="font-semibold text-text-primary text-sm">Key Metric Insights</h3>
          </div>
          <div className="space-y-3">
            {aiData.keyMetrics.map((m, i) => {
              const SIcon = signalIcon[m.signal]
              return (
                <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-bg-hover/40">
                  <SIcon size={14} className={`${signalColor[m.signal]} mt-0.5 shrink-0`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-text-primary text-sm font-medium">{m.metric}</span>
                      <span className="number-font text-accent-blue text-sm">{m.value}</span>
                    </div>
                    <p className="text-text-secondary text-xs mt-0.5 leading-relaxed">{m.interpretation}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Bull / Bear / Catalysts / Risks — collapsible */}
      <div className="space-y-2">
        <Toggle id="bull" label={`Bull Case (${aiData.bullCase?.length || 0} factors)`}>
          <div className="space-y-3">
            {aiData.bullCase?.map((b, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="w-5 h-5 rounded-full bg-accent-green/15 flex items-center justify-center shrink-0 mt-0.5">
                  <TrendUp size={10} className="text-accent-green" />
                </div>
                <div>
                  <div className="text-text-primary text-sm font-medium">{b.title}</div>
                  <div className="text-text-secondary text-xs mt-0.5 leading-relaxed">{b.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </Toggle>

        <Toggle id="bear" label={`Bear Case (${aiData.bearCase?.length || 0} risks)`}>
          <div className="space-y-3">
            {aiData.bearCase?.map((b, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="w-5 h-5 rounded-full bg-accent-red/15 flex items-center justify-center shrink-0 mt-0.5">
                  <TrendingDown size={10} className="text-accent-red" />
                </div>
                <div>
                  <div className="text-text-primary text-sm font-medium">{b.title}</div>
                  <div className="text-text-secondary text-xs mt-0.5 leading-relaxed">{b.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </Toggle>

        <Toggle id="catalysts" label={`Upcoming Catalysts (${aiData.catalysts?.length || 0})`}>
          <div className="space-y-3">
            {aiData.catalysts?.map((c, i) => (
              <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-bg-hover/40">
                <div className="text-right shrink-0 w-14">
                  <span className={`text-xs font-semibold ${impactColor[c.impact]}`}>{c.impact}</span>
                  <div className="text-text-muted text-xs">{c.timeframe}</div>
                </div>
                <p className="text-text-secondary text-sm leading-relaxed">{c.event}</p>
              </div>
            ))}
          </div>
        </Toggle>

        <Toggle id="risks" label={`Risk Factors (${aiData.riskFactors?.length || 0})`}>
          <div className="space-y-3">
            {aiData.riskFactors?.map((r, i) => (
              <div key={i} className="p-3 rounded-lg bg-bg-hover/40">
                <div className="flex items-center gap-2 mb-1">
                  <AlertTriangle size={12} className={impactColor[r.severity]} />
                  <span className="text-text-primary text-sm font-medium">{r.risk}</span>
                  <span className={`text-xs ${impactColor[r.severity]}`}>{r.severity}</span>
                </div>
                <p className="text-text-muted text-xs leading-relaxed pl-5">Mitigation: {r.mitigation}</p>
              </div>
            ))}
          </div>
        </Toggle>
      </div>

      {/* Valuation Take */}
      {aiData.valuationTake && (
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <BookOpen size={14} className="text-accent-blue" />
            <h3 className="font-semibold text-text-primary text-sm">Valuation Assessment</h3>
          </div>
          <p className="text-text-secondary text-sm leading-relaxed">{aiData.valuationTake}</p>
        </div>
      )}

      {/* Bottom Line */}
      <div className="card bg-gradient-to-r from-bg-card to-bg-hover border-accent-blue/20">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-accent-blue/15 flex items-center justify-center shrink-0">
            <Sparkles size={14} className="text-accent-blue" />
          </div>
          <div>
            <div className="text-accent-blue text-xs font-semibold uppercase tracking-wider mb-1">Bottom Line</div>
            <p className="text-text-primary font-medium text-sm leading-relaxed">{aiData.bottomLine}</p>
          </div>
        </div>
      </div>

      {/* Refresh */}
      <div className="flex items-center justify-between">
        <p className="text-text-muted text-xs">
          AI analysis by Claude · For informational purposes only, not financial advice
        </p>
        <button
          onClick={runAnalysis}
          className="flex items-center gap-1 text-text-muted text-xs hover:text-text-secondary transition-colors"
        >
          <RefreshCw size={11} />
          Regenerate
        </button>
      </div>
    </div>
  )
}

// ── Price chart tooltip ───────────────────────────────────────────────────────
interface PriceTooltipProps { active?: boolean; payload?: Array<{ value: number }>; label?: string }
function PriceTooltip({ active, payload, label }: PriceTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-bg-card border border-bg-border rounded-lg p-3 shadow-xl text-sm">
      <p className="text-text-muted text-xs mb-1">{label}</p>
      <p className="number-font text-text-primary font-semibold">${payload[0].value.toFixed(2)}</p>
    </div>
  )
}

// ── Main Research Page ────────────────────────────────────────────────────────
export default function Research({ portfolio, selectedSymbol, onSelectSymbol }: Props) {
  const { symbol: paramSymbol } = useParams<{ symbol: string }>()
  const navigate = useNavigate()
  const symbol = (paramSymbol || selectedSymbol || '').toUpperCase()

  const [data, setData] = useState<ResearchData>({
    quote: null, fundamentals: null, recommendations: [],
    historicalPrices: [], loading: false, error: null,
  })
  const [range, setRange] = useState<TimeRange>('1Y')
  const [activeTab, setActiveTab] = useState<'overview' | 'financials' | 'valuation' | 'outlook' | 'ai' | 'news' | 'decision'>('overview')
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [news, setNews] = useState<NewsItem[]>([])
  const [newsLoading, setNewsLoading] = useState(false)
  const [sentiment, setSentiment] = useState<NewsSentiment | null>(null)
  const [sentimentLoading, setSentimentLoading] = useState(false)
  const [sentimentError, setSentimentError] = useState<string | null>(null)
  const [sentimentStream, setSentimentStream] = useState('')
  const [sentimentFetchedAt, setSentimentFetchedAt] = useState<string | null>(null)
  const [decision, setDecision] = useState<Decision>(() => createEmptyDecision())
  const [decisionSaving, setDecisionSaving] = useState(false)
  const [watchlist, setWatchlist] = useState<string[]>([])
  const [watchlistToggling, setWatchlistToggling] = useState(false)
  const [valuationInputs, setValuationInputs] = useState({
    years: 3,
    bearGrowth: 0,
    baseGrowth: 0,
    bullGrowth: 0,
    bearPE: 10,
    basePE: 15,
    bullPE: 20,
  })

  const load = useCallback(async (sym: string, r: TimeRange) => {
    if (!sym) return
    setData(d => ({ ...d, loading: true, error: null }))
    try {
      const [summary, prices] = await Promise.all([
        fetchQuoteSummary(sym),
        fetchHistoricalPrices(sym, r),
      ])
      setData({ quote: summary.quote, fundamentals: summary.fundamentals, recommendations: summary.recommendations, historicalPrices: prices, loading: false, error: null })
    } catch (err) {
      setData(d => ({ ...d, loading: false, error: err instanceof Error ? err.message : 'Failed to load data.' }))
    }
  }, [])

  useEffect(() => { if (symbol) load(symbol, range) }, [symbol, range, load])

  function navigateTo(sym: string) {
    onSelectSymbol(sym)
    navigate(`/research/${sym}`)
    setActiveTab('overview')
    setData({ quote: null, fundamentals: null, recommendations: [], historicalPrices: [], loading: false, error: null })
    setCompanyProfile(null)
    setNews([])
    setSentiment(null)
    setSentimentError(null)
    setSentimentStream('')
    setSentimentFetchedAt(null)
  }

  // Auto-load company profile when on overview tab
  useEffect(() => {
    if (activeTab === 'overview' && symbol && !companyProfile && !profileLoading) {
      setProfileLoading(true)
      fetchCompanyProfile(symbol).then(setCompanyProfile).catch(() => {}).finally(() => setProfileLoading(false))
    }
  }, [activeTab, symbol])

  // Auto-load news + sentiment cache when on news tab
  useEffect(() => {
    if (activeTab === 'news' && symbol) {
      if (news.length === 0 && !newsLoading) {
        setNewsLoading(true)
        fetchNews(symbol).then(setNews).catch(() => {}).finally(() => setNewsLoading(false))
      }
      if (!sentiment && !sentimentLoading) {
        getNewsSentimentCache(symbol)
          .then(({ sentiment: s, fetchedAt: fa }) => {
            if (s) { setSentiment(s); setSentimentFetchedAt(fa) }
          })
          .catch(() => {})
      }
    }
  }, [activeTab, symbol])

  // Load decision for overview/outlook/decision surfaces
  useEffect(() => {
    if (symbol) {
      setDecision(createEmptyDecision())
      getDecision(symbol)
        .then(saved => setDecision(normalizeDecision(saved)))
        .catch(() => setDecision(createEmptyDecision()))
    }
  }, [symbol])

  // Load watchlist on mount
  useEffect(() => {
    getWatchlist().then(items => setWatchlist(items.map(i => i.symbol))).catch(() => {})
  }, [])

  const holdings = portfolio?.holdings || []
  const currentIdx = holdings.findIndex(h => h.symbol === symbol)
  const prev = currentIdx > 0 ? holdings[currentIdx - 1] : null
  const next = currentIdx < holdings.length - 1 ? holdings[currentIdx + 1] : null
  const { quote: q, fundamentals: f, recommendations, historicalPrices } = data
  const holding = holdings.find(h => h.symbol === symbol)

  const priceChangePct = historicalPrices.length >= 2 && historicalPrices[0].close > 0
    ? ((historicalPrices[historicalPrices.length - 1].close - historicalPrices[0].close) / historicalPrices[0].close) * 100
    : 0

  const latestRec = recommendations[0] || null
  const totalRec = latestRec ? latestRec.strongBuy + latestRec.buy + latestRec.hold + latestRec.sell + latestRec.strongSell : 0
  const outlook = q && f ? generateLongTermOutlook(symbol, f, q) : null

  useEffect(() => {
    if (q && f) {
      const defaults = valuationScenarioDefaults(f, q)
      setValuationInputs({
        years: defaults.years,
        bearGrowth: defaults.bearGrowth,
        baseGrowth: defaults.baseGrowth,
        bullGrowth: defaults.bullGrowth,
        bearPE: defaults.bearPE,
        basePE: defaults.basePE,
        bullPE: defaults.bullPE,
      })
    }
  }, [symbol, q, f])

  const signalCards = q && f ? overviewSignals(f, q, holding, decision) : []
  const decisionTriggers = q ? decisionTriggerRows(q, decision) : []
  const monitorList = q && f ? monitorItems(f, q, decision) : []
  const breakerList = f ? thesisBreakers(f, decision) : []
  const checklistProgress = checklistCompletion(decision)
  const positionRank = holding
    ? [...holdings].sort((a, b) => b.percentOfAccount - a.percentOfAccount).findIndex(h => h.symbol === holding.symbol) + 1
    : 0
  const scenarioRows = q && f ? [
    {
      label: 'Bear',
      color: 'text-accent-red',
      bg: 'bg-accent-red/10',
      growth: valuationInputs.bearGrowth,
      exitPE: valuationInputs.bearPE,
      result: fairValueFromScenario(q, f, valuationInputs.years, valuationInputs.bearGrowth, valuationInputs.bearPE),
    },
    {
      label: 'Base',
      color: 'text-accent-blue',
      bg: 'bg-accent-blue/10',
      growth: valuationInputs.baseGrowth,
      exitPE: valuationInputs.basePE,
      result: fairValueFromScenario(q, f, valuationInputs.years, valuationInputs.baseGrowth, valuationInputs.basePE),
    },
    {
      label: 'Bull',
      color: 'text-accent-green',
      bg: 'bg-accent-green/10',
      growth: valuationInputs.bullGrowth,
      exitPE: valuationInputs.bullPE,
      result: fairValueFromScenario(q, f, valuationInputs.years, valuationInputs.bullGrowth, valuationInputs.bullPE),
    },
  ] : []
  const baseScenario = scenarioRows[1]?.result ?? null
  const fcfYield = f && f.marketCap > 0 ? (f.freeCashflow / f.marketCap) * 100 : 0

  const tabs = [
    { id: 'overview' as const, label: 'Overview' },
    { id: 'financials' as const, label: 'Financials' },
    { id: 'valuation' as const, label: 'Valuation' },
    { id: 'outlook' as const, label: 'Long-Term Outlook' },
    { id: 'news' as const, label: 'News' },
    { id: 'ai' as const, label: '✦ AI Analysis', accent: true },
    { id: 'decision' as const, label: 'Decision' },
  ]

  return (
    <div className="flex gap-4 min-h-[80vh] fade-in">
      {/* Sidebar */}
      {holdings.length > 0 && (
        <aside className="hidden xl:flex flex-col w-52 shrink-0 gap-1">
          <div className="text-text-muted text-xs uppercase tracking-wider px-2 mb-2">Your Holdings</div>
          {holdings.map(h => (
            <button
              key={h.symbol}
              className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm transition-colors ${
                h.symbol === symbol ? 'bg-accent-blue/15 text-accent-blue' : 'text-text-secondary hover:text-text-primary hover:bg-bg-hover'
              }`}
              onClick={() => navigateTo(h.symbol)}
            >
              <span className="font-medium">{h.symbol}</span>
              <span className={`text-xs number-font ${h.totalGainLoss >= 0 ? 'positive' : 'negative'}`}>
                {h.totalGainLossPct >= 0 ? '+' : ''}{h.totalGainLossPct.toFixed(1)}%
              </span>
            </button>
          ))}
        </aside>
      )}

      {/* Main */}
      <div className="flex-1 space-y-4 min-w-0">
        {/* Search Bar */}
        <div className="flex items-center gap-3 flex-wrap">
          <StockSearch onSelect={sym => navigateTo(sym)} />
          {symbol && (
            <div className="text-text-muted text-sm flex items-center gap-1">
              <span>→</span>
              <span className="text-text-secondary font-medium">{symbol}</span>
              {q && <span className="text-text-muted">· {q.shortName || q.longName}</span>}
            </div>
          )}
        </div>

        {/* Stock Header */}
        {symbol && (
          <div className="card">
            <div className="flex items-start justify-between flex-wrap gap-4">
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-accent-blue/20 to-accent-purple/20 border border-bg-border flex items-center justify-center shrink-0">
                  <span className="text-accent-blue font-bold text-lg">{symbol.slice(0, 2)}</span>
                </div>
                <div>
                  {data.loading && !q ? (
                    <><Skeleton w="w-48" h="h-6" /><Skeleton w="w-32 mt-1" h="h-4" /></>
                  ) : (
                    <>
                      <h1 className="text-xl font-bold text-text-primary">{q?.longName || q?.shortName || symbol}</h1>
                      <div className="flex items-center gap-3 mt-1 flex-wrap">
                        <span className="text-text-muted text-sm number-font">{symbol}</span>
                        {f?.sector && <span className="badge-blue text-xs">{f.sector}</span>}
                        {f?.industry && <span className="text-text-muted text-xs">{f.industry}</span>}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="text-right">
                {data.loading && !q ? (
                  <><Skeleton w="w-28" h="h-8" /><Skeleton w="w-20 mt-1" h="h-4" /></>
                ) : q ? (
                  <>
                    <div className="number-font text-3xl font-bold text-text-primary">${q.regularMarketPrice.toFixed(2)}</div>
                    <div className={`number-font text-sm ${q.regularMarketChange >= 0 ? 'positive' : 'negative'}`}>
                      {q.regularMarketChange >= 0 ? '+' : ''}${q.regularMarketChange.toFixed(2)} ({q.regularMarketChangePercent >= 0 ? '+' : ''}{q.regularMarketChangePercent.toFixed(2)}%)
                    </div>
                    <div className="text-text-muted text-xs mt-1">Today</div>
                  </>
                ) : null}
              </div>
            </div>

            {/* Position info */}
            {holding && (
              <div className="mt-4 p-3 bg-bg-hover/50 rounded-xl border border-bg-border/50 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div><div className="text-text-muted text-xs">Shares</div><div className="number-font text-text-primary font-medium mt-0.5">{holding.quantity}</div></div>
                <div><div className="text-text-muted text-xs">Avg Cost</div><div className="number-font text-text-primary font-medium mt-0.5">${holding.avgCostBasis.toFixed(2)}</div></div>
                <div><div className="text-text-muted text-xs">Market Value</div><div className="number-font text-text-primary font-medium mt-0.5">${holding.currentValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div></div>
                <div>
                  <div className="text-text-muted text-xs">Total Return</div>
                  <div className={`number-font font-medium mt-0.5 ${holding.totalGainLoss >= 0 ? 'positive' : 'negative'}`}>
                    {holding.totalGainLoss >= 0 ? '+' : ''}${Math.abs(holding.totalGainLoss).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ({holding.totalGainLossPct >= 0 ? '+' : ''}{holding.totalGainLossPct.toFixed(2)}%)
                  </div>
                </div>
              </div>
            )}

            {/* Nav */}
            <div className="flex items-center gap-2 mt-4">
              <button disabled={!prev} onClick={() => prev && navigateTo(prev.symbol)}
                className="flex items-center gap-1 text-xs text-text-muted hover:text-text-secondary disabled:opacity-30 disabled:cursor-not-allowed px-2 py-1 rounded-lg hover:bg-bg-hover">
                <ChevronLeft size={12} /> {prev?.symbol}
              </button>
              <span className="text-text-muted text-xs">{currentIdx >= 0 ? `${currentIdx + 1} / ${holdings.length}` : symbol}</span>
              <button disabled={!next} onClick={() => next && navigateTo(next.symbol)}
                className="flex items-center gap-1 text-xs text-text-muted hover:text-text-secondary disabled:opacity-30 disabled:cursor-not-allowed px-2 py-1 rounded-lg hover:bg-bg-hover">
                {next?.symbol} <ChevronRight size={12} />
              </button>
              <button onClick={() => load(symbol, range)}
                className="ml-auto flex items-center gap-1 text-xs text-text-muted hover:text-text-secondary px-2 py-1 rounded-lg hover:bg-bg-hover">
                <RefreshCw size={11} className={data.loading ? 'animate-spin' : ''} /> Refresh
              </button>
              <button
                disabled={watchlistToggling}
                onClick={async () => {
                  setWatchlistToggling(true)
                  const inList = watchlist.includes(symbol)
                  try {
                    if (inList) {
                      await removeFromWatchlist(symbol)
                      setWatchlist(w => w.filter(s => s !== symbol))
                    } else {
                      await addToWatchlist(symbol, q?.longName || q?.shortName || symbol)
                      setWatchlist(w => [...w, symbol])
                    }
                  } catch { /* ignore */ }
                  setWatchlistToggling(false)
                }}
                className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-colors ${watchlist.includes(symbol) ? 'text-accent-yellow hover:bg-accent-yellow/10' : 'text-text-muted hover:text-text-secondary hover:bg-bg-hover'}`}
              >
                {watchlist.includes(symbol)
                  ? <><Star size={11} fill="currentColor" /> Watching</>
                  : <><Star size={11} /> Watch</>}
              </button>
            </div>
          </div>
        )}

        {/* Error */}
        {data.error && (
          <div className="flex items-start gap-3 bg-accent-red/10 border border-accent-red/20 rounded-xl p-4">
            <AlertCircle size={16} className="text-accent-red mt-0.5 shrink-0" />
            <div>
              <p className="text-accent-red font-medium text-sm">Failed to load market data</p>
              <p className="text-text-secondary text-xs mt-1">{data.error}</p>
            </div>
          </div>
        )}

        {/* Price Chart */}
        {symbol && (
          <div className="card">
            <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <h3 className="font-semibold text-text-primary">Price History</h3>
                {historicalPrices.length > 0 && (
                  <span className={`text-sm number-font ${priceChangePct >= 0 ? 'positive' : 'negative'}`}>
                    {priceChangePct >= 0 ? '+' : ''}{priceChangePct.toFixed(2)}% ({range})
                  </span>
                )}
              </div>
              <div className="flex gap-1">
                {TIME_RANGES.map(r => (
                  <button key={r} onClick={() => setRange(r)}
                    className={`px-3 py-1 text-xs rounded-lg transition-colors ${range === r ? 'bg-accent-blue/20 text-accent-blue' : 'text-text-muted hover:text-text-secondary hover:bg-bg-hover'}`}>
                    {r}
                  </button>
                ))}
              </div>
            </div>
            {data.loading && historicalPrices.length === 0 ? (
              <div className="h-56 skeleton rounded-xl" />
            ) : historicalPrices.length > 0 ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={historicalPrices} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e1e35" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: '#8888a8', fontSize: 10 }} tickLine={false} axisLine={false}
                      tickFormatter={d => new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      interval="preserveStartEnd" />
                    <YAxis tick={{ fill: '#8888a8', fontSize: 10 }} tickLine={false} axisLine={false}
                      tickFormatter={v => `$${v.toFixed(0)}`} width={50} domain={['auto', 'auto']} />
                    <Tooltip content={<PriceTooltip />} />
                    {holding && (
                      <ReferenceLine y={holding.avgCostBasis} stroke="#f59e0b" strokeDasharray="4 4"
                        label={{ value: 'Avg Cost', fill: '#f59e0b', fontSize: 10, position: 'right' }} />
                    )}
                    <Line type="monotone" dataKey="close" stroke={priceChangePct >= 0 ? '#22c55e' : '#f43f5e'}
                      strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-text-muted text-sm">No price data available</div>
            )}
          </div>
        )}

        {/* Tabs */}
        {symbol && (
          <>
            <div className="flex gap-1 border-b border-bg-border overflow-x-auto">
              {tabs.map(t => (
                <button key={t.id} onClick={() => setActiveTab(t.id)}
                  className={`px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    activeTab === t.id ? 'tab-active' : 'tab-inactive'
                  } ${t.accent && activeTab !== t.id ? 'text-accent-blue/70 hover:text-accent-blue' : ''}`}>
                  {t.label}
                </button>
              ))}
            </div>

            {/* AI Tab */}
            {activeTab === 'ai' && (
              <AIAnalysisPanel symbol={symbol} fundamentals={f} quote={q} holding={holding} />
            )}

            {/* Overview Tab */}
            {activeTab === 'overview' && (
              <div className="space-y-4">
              {q && f && (
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                  <div className="card">
                    <div className="flex items-center gap-2 mb-4">
                      <Zap size={15} className="text-accent-blue" />
                      <h3 className="font-semibold text-text-primary">What Matters Now</h3>
                    </div>
                    <div className="space-y-3">
                      {signalCards.map(signal => (
                        <div key={signal.label} className="rounded-xl border border-bg-border bg-bg-hover/30 p-3">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-text-secondary text-sm">{signal.label}</span>
                            <span className={`${badgeClass(signal.tone)} number-font`}>{signal.value}</span>
                          </div>
                          <p className="text-text-muted text-xs mt-2 leading-relaxed">{signal.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="card">
                    <div className="flex items-center gap-2 mb-4">
                      <Shield size={15} className="text-accent-blue" />
                      <h3 className="font-semibold text-text-primary">Portfolio Context</h3>
                    </div>
                    {holding ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-xl bg-bg-hover/40 p-3">
                            <div className="text-text-muted text-xs">Current Weight</div>
                            <div className="number-font text-lg text-text-primary mt-1">{holding.percentOfAccount.toFixed(1)}%</div>
                          </div>
                          <div className="rounded-xl bg-bg-hover/40 p-3">
                            <div className="text-text-muted text-xs">Position Rank</div>
                            <div className="number-font text-lg text-text-primary mt-1">#{positionRank || '—'}</div>
                          </div>
                          <div className="rounded-xl bg-bg-hover/40 p-3">
                            <div className="text-text-muted text-xs">20% Drawdown Impact</div>
                            <div className="number-font text-lg text-accent-red mt-1">-{(holding.percentOfAccount * 0.2).toFixed(1)}%</div>
                          </div>
                          <div className="rounded-xl bg-bg-hover/40 p-3">
                            <div className="text-text-muted text-xs">Target Allocation</div>
                            <div className="number-font text-lg text-text-primary mt-1">
                              {decision.targetAllocationPct ? `${decision.targetAllocationPct.toFixed(1)}%` : 'Not set'}
                            </div>
                          </div>
                        </div>
                        <div className="rounded-xl border border-bg-border p-3">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-text-secondary text-sm">Avg Cost vs Current</span>
                            <span className={`number-font text-sm ${q.regularMarketPrice >= holding.avgCostBasis ? 'positive' : 'negative'}`}>
                              {formatSignedPercent(((q.regularMarketPrice - holding.avgCostBasis) / holding.avgCostBasis) * 100)}
                            </span>
                          </div>
                          <p className="text-text-muted text-xs mt-2 leading-relaxed">
                            Avg cost is ${holding.avgCostBasis.toFixed(2)} and the position contributes {formatSignedDollars(holding.totalGainLoss)} in total P&amp;L.
                          </p>
                        </div>
                        {decision.targetAllocationPct && (
                          <p className="text-text-muted text-xs leading-relaxed">
                            {holding.percentOfAccount > decision.targetAllocationPct
                              ? `This position is ${(holding.percentOfAccount - decision.targetAllocationPct).toFixed(1)} points above your target size.`
                              : `This position is ${(decision.targetAllocationPct - holding.percentOfAccount).toFixed(1)} points below your target size.`}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-bg-border p-4">
                        <div className="text-text-primary font-medium">Not currently owned</div>
                        <p className="text-text-muted text-sm mt-2 leading-relaxed">
                          Use the decision journal to define a starter allocation, entry range, and thesis before initiating a position.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="card">
                    <div className="flex items-center gap-2 mb-4">
                      <ClipboardList size={15} className="text-accent-blue" />
                      <h3 className="font-semibold text-text-primary">Decision Snapshot</h3>
                    </div>
                    {decision.verdict || decision.thesis || decision.reviewDate || decisionTriggers.length > 0 ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-text-secondary text-sm">Saved Verdict</span>
                          <span className={`${badgeClass(decision.verdict === 'BUY' ? 'positive' : decision.verdict === 'SELL' ? 'negative' : decision.verdict === 'HOLD' ? 'warning' : 'neutral')} number-font`}>
                            {decision.verdict || 'Logged'}
                          </span>
                        </div>
                        <div className="rounded-xl bg-bg-hover/40 p-3">
                          <div className="text-text-muted text-xs">Checklist Completion</div>
                          <div className="number-font text-lg text-text-primary mt-1">{checklistProgress.done} / {checklistProgress.total}</div>
                          <p className="text-text-muted text-xs mt-1">Core pre-trade checks completed.</p>
                        </div>
                        {decision.thesis && (
                          <div className="rounded-xl border border-bg-border p-3">
                            <div className="text-text-muted text-xs mb-1">Current Thesis</div>
                            <p className="text-text-secondary text-sm leading-relaxed">{decision.thesis}</p>
                          </div>
                        )}
                        {decisionTriggers.length > 0 ? (
                          <div className="space-y-2">
                            {decisionTriggers.map(trigger => (
                              <div key={trigger.label} className="flex items-center justify-between gap-3 rounded-lg border border-bg-border/70 px-3 py-2">
                                <span className="text-text-secondary text-sm">{trigger.label}</span>
                                <div className="text-right">
                                  <div className={`${badgeClass(trigger.tone)} text-[11px]`}>{trigger.label}</div>
                                  <div className="text-text-muted text-xs mt-1">{trigger.detail}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-text-muted text-sm leading-relaxed">
                            No price triggers are stored yet. Add add/trim/thesis-break levels in the Decision tab.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-bg-border p-4">
                        <div className="text-text-primary font-medium">No decision journal yet</div>
                        <p className="text-text-muted text-sm mt-2 leading-relaxed">
                          Capture your thesis, target allocation, and review date so this name becomes easier to monitor over time.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Section title="Company Overview" icon={BookOpen}>
                  {data.loading && !f ? (
                    <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} w="w-full" h="h-3" />)}</div>
                  ) : f?.longBusinessSummary ? (
                    <p className="text-text-secondary text-sm leading-relaxed line-clamp-6">{f.longBusinessSummary}</p>
                  ) : (
                    <p className="text-text-muted text-sm">No description available.</p>
                  )}
                  {f && (
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      {f.sector && <div className="flex items-center gap-2 text-sm"><Building2 size={13} className="text-text-muted" /><div><div className="text-text-muted text-xs">Sector</div><div className="text-text-secondary">{f.sector}</div></div></div>}
                      {f.fullTimeEmployees > 0 && <div className="flex items-center gap-2 text-sm"><Users size={13} className="text-text-muted" /><div><div className="text-text-muted text-xs">Employees</div><div className="text-text-secondary number-font">{f.fullTimeEmployees.toLocaleString()}</div></div></div>}
                      {f.country && <div className="flex items-center gap-2 text-sm"><Globe size={13} className="text-text-muted" /><div><div className="text-text-muted text-xs">Country</div><div className="text-text-secondary">{f.city ? `${f.city}, ` : ''}{f.country}</div></div></div>}
                      {f.website && <div className="flex items-center gap-2 text-sm"><ExternalLink size={13} className="text-text-muted" /><div><div className="text-text-muted text-xs">Website</div><a href={f.website} target="_blank" rel="noopener noreferrer" className="text-accent-blue hover:underline truncate block max-w-[120px]" onClick={e => e.stopPropagation()}>{f.website.replace(/https?:\/\//, '')}</a></div></div>}
                    </div>
                  )}
                </Section>

                <Section title="Market Data" icon={TrendingUp}>
                  {data.loading && !q ? (
                    <div className="space-y-3">{[...Array(6)].map((_, i) => <div key={i} className="flex justify-between"><Skeleton w="w-28" /><Skeleton w="w-20" /></div>)}</div>
                  ) : q && f ? (
                    <>
                      <MetricItem label="Market Cap" value={formatMarketCap(f.marketCap)} />
                      <MetricItem label="52-Week High" value={`$${f.fiftyTwoWeekHigh.toFixed(2)}`} />
                      <MetricItem label="52-Week Low" value={`$${f.fiftyTwoWeekLow.toFixed(2)}`} />
                      <MetricItem label="50-Day Avg" value={f.fiftyDayAverage > 0 ? `$${f.fiftyDayAverage.toFixed(2)}` : 'N/A'} />
                      <MetricItem label="200-Day Avg" value={f.twoHundredDayAverage > 0 ? `$${f.twoHundredDayAverage.toFixed(2)}` : 'N/A'} />
                      <MetricItem label="Volume" value={formatNumber(q.regularMarketVolume, 0)} />
                      <MetricItem label="Beta" value={f.beta > 0 ? f.beta.toFixed(2) : 'N/A'} color={f.beta > 1.5 ? 'text-accent-red' : f.beta > 1 ? 'text-accent-yellow' : 'text-accent-green'} />
                      <MetricItem label="52-Week Change" value={f.fiftyTwoWeekChange !== 0 ? `${f.fiftyTwoWeekChange >= 0 ? '+' : ''}${f.fiftyTwoWeekChange.toFixed(2)}%` : 'N/A'} color={f.fiftyTwoWeekChange >= 0 ? 'text-accent-green' : 'text-accent-red'} />
                    </>
                  ) : null}
                </Section>

                {f && (f.dividendYield > 0 || f.dividendRate > 0) && (
                  <Section title="Dividend" icon={Star}>
                    <MetricItem label="Dividend Yield" value={f.dividendYield > 0 ? `${f.dividendYield.toFixed(2)}%` : 'N/A'} color="text-accent-green" />
                    <MetricItem label="Annual Dividend" value={f.dividendRate > 0 ? `$${f.dividendRate.toFixed(2)}` : 'N/A'} />
                    <MetricItem label="Payout Ratio" value={f.payoutRatio > 0 ? `${(f.payoutRatio * 100).toFixed(1)}%` : 'N/A'} />
                    <MetricItem label="Ex-Dividend Date" value={f.exDividendDate} />
                  </Section>
                )}

                {latestRec && totalRec > 0 && (
                  <Section title="Analyst Consensus" icon={Target}>
                    <div className="space-y-2">
                      {[{ key: 'strongBuy', label: 'Strong Buy', color: '#22c55e' }, { key: 'buy', label: 'Buy', color: '#86efac' }, { key: 'hold', label: 'Hold', color: '#f59e0b' }, { key: 'sell', label: 'Sell', color: '#f97316' }, { key: 'strongSell', label: 'Strong Sell', color: '#f43f5e' }].map(({ key, label, color }) => {
                        const count = latestRec[key as keyof RecommendationTrend] as number
                        const pct = totalRec > 0 ? (count / totalRec) * 100 : 0
                        return (
                          <div key={key} className="flex items-center gap-3">
                            <span className="text-text-secondary text-xs w-20 shrink-0">{label}</span>
                            <div className="flex-1 bg-bg-hover rounded-full h-2"><div className="h-2 rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: color }} /></div>
                            <span className="text-text-muted text-xs number-font w-6 text-right">{count}</span>
                          </div>
                        )
                      })}
                    </div>
                    {f && f.targetMeanPrice > 0 && (
                      <div className="mt-4 p-3 bg-bg-hover/50 rounded-xl grid grid-cols-2 gap-3">
                        <div><div className="text-text-muted text-xs">Target (Mean)</div><div className="number-font text-text-primary font-semibold">${f.targetMeanPrice.toFixed(2)}</div></div>
                        <div><div className="text-text-muted text-xs">Upside</div>{q && <div className={`number-font font-semibold ${f.targetMeanPrice > q.regularMarketPrice ? 'positive' : 'negative'}`}>{((f.targetMeanPrice - q.regularMarketPrice) / q.regularMarketPrice * 100).toFixed(1)}%</div>}</div>
                        <div><div className="text-text-muted text-xs">Target High</div><div className="number-font text-text-primary">${f.targetHighPrice.toFixed(2)}</div></div>
                        <div><div className="text-text-muted text-xs">Target Low</div><div className="number-font text-text-primary">${f.targetLowPrice.toFixed(2)}</div></div>
                      </div>
                    )}
                  </Section>
                )}
              </div>

              {/* Scorecard */}
              {f && (() => {
                const items = computeScorecard(f)
                const passing = items.filter(i => i.status === 'pass').length
                const failing = items.filter(i => i.status === 'fail').length
                const total = items.filter(i => i.status !== 'na').length
                return (
                  <div className="card">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2"><Award size={15} className="text-accent-blue" /><h3 className="font-semibold text-text-primary">Health Scorecard</h3></div>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-accent-green number-font">{passing} passing</span>
                        <span className="text-text-muted">/</span>
                        <span className="text-accent-red number-font">{failing} failing</span>
                        <span className="text-text-muted">of {total}</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2">
                      {items.map(item => {
                        const color = item.status === 'pass' ? 'border-accent-green/30 bg-accent-green/5' : item.status === 'warn' ? 'border-accent-yellow/30 bg-accent-yellow/5' : item.status === 'fail' ? 'border-accent-red/30 bg-accent-red/5' : 'border-bg-border bg-bg-hover/30'
                        const icon = item.status === 'pass' ? <CheckCircle size={13} className="text-accent-green shrink-0" /> : item.status === 'warn' ? <AlertTriangle size={13} className="text-accent-yellow shrink-0" /> : item.status === 'fail' ? <XCircle size={13} className="text-accent-red shrink-0" /> : <Minus size={13} className="text-text-muted shrink-0" />
                        return (
                          <div key={item.metric} className={`rounded-xl border p-3 ${color}`}>
                            <div className="flex items-start gap-1.5 mb-1">{icon}<span className="text-text-muted text-xs leading-tight">{item.metric}</span></div>
                            <div className="number-font text-text-primary font-semibold text-sm">{item.value}</div>
                            <div className="text-text-muted text-xs mt-0.5 leading-tight">{item.note}</div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}

              {/* Pros & Cons */}
              {f && (() => {
                const { pros, cons } = computeProsCons(f)
                if (pros.length === 0 && cons.length === 0) return null
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="card">
                      <div className="flex items-center gap-2 mb-3"><CheckCircle size={15} className="text-accent-green" /><h3 className="font-semibold text-text-primary">Strengths</h3></div>
                      {pros.length > 0 ? (
                        <ul className="space-y-2">
                          {pros.map((p, i) => (
                            <li key={i} className="flex items-start gap-2.5">
                              <div className="w-4 h-4 rounded-full bg-accent-green/15 flex items-center justify-center shrink-0 mt-0.5"><span className="text-accent-green text-xs font-bold">+</span></div>
                              <span className="text-text-secondary text-sm leading-relaxed">{p}</span>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="text-text-muted text-sm">No notable strengths identified.</p>}
                    </div>
                    <div className="card">
                      <div className="flex items-center gap-2 mb-3"><AlertTriangle size={15} className="text-accent-red" /><h3 className="font-semibold text-text-primary">Concerns</h3></div>
                      {cons.length > 0 ? (
                        <ul className="space-y-2">
                          {cons.map((c, i) => (
                            <li key={i} className="flex items-start gap-2.5">
                              <div className="w-4 h-4 rounded-full bg-accent-red/15 flex items-center justify-center shrink-0 mt-0.5"><span className="text-accent-red text-xs font-bold">!</span></div>
                              <span className="text-text-secondary text-sm leading-relaxed">{c}</span>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="text-text-muted text-sm">No notable concerns identified.</p>}
                    </div>
                  </div>
                )
              })()}

              {/* Key Executives */}
              {(companyProfile || profileLoading) && (
                <div className="card">
                  <div className="flex items-center gap-2 mb-4"><Users size={15} className="text-accent-blue" /><h3 className="font-semibold text-text-primary">Key Executives</h3></div>
                  {profileLoading ? (
                    <div className="space-y-3">{[...Array(4)].map((_, i) => <div key={i} className="flex justify-between"><Skeleton w="w-40" /><Skeleton w="w-24" /></div>)}</div>
                  ) : companyProfile && companyProfile.officers.length > 0 ? (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead><tr className="border-b border-bg-border"><th className="text-left py-2 text-text-muted font-medium text-xs">Name</th><th className="text-left py-2 text-text-muted font-medium text-xs">Title</th><th className="text-right py-2 text-text-muted font-medium text-xs">Age</th><th className="text-right py-2 text-text-muted font-medium text-xs">Total Pay</th></tr></thead>
                          <tbody>
                            {companyProfile.officers.map((o, i) => (
                              <tr key={i} className="border-b border-bg-border/50 hover:bg-bg-hover/30 transition-colors">
                                <td className="py-2.5 text-text-primary font-medium">{o.name}</td>
                                <td className="py-2.5 text-text-secondary text-xs">{o.title}</td>
                                <td className="py-2.5 text-text-muted text-xs number-font text-right">{o.age ?? '—'}</td>
                                <td className="py-2.5 text-text-secondary text-xs number-font text-right">{o.totalPay ? formatMarketCap(o.totalPay) : '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {companyProfile.overallRisk > 0 && (
                        <div className="mt-4 pt-4 border-t border-bg-border">
                          <div className="text-text-muted text-xs uppercase tracking-wider mb-3">Governance Risk Scores <span className="text-text-muted normal-case">(1 = low risk, 10 = high)</span></div>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                            {[
                              { label: 'Audit', value: companyProfile.auditRisk },
                              { label: 'Board', value: companyProfile.boardRisk },
                              { label: 'Compensation', value: companyProfile.compensationRisk },
                              { label: 'Shareholder Rights', value: companyProfile.shareHolderRightsRisk },
                              { label: 'Overall', value: companyProfile.overallRisk },
                            ].map(({ label, value }) => (
                              <div key={label} className={`rounded-lg p-2.5 text-center border ${value <= 3 ? 'border-accent-green/30 bg-accent-green/5' : value <= 6 ? 'border-accent-yellow/30 bg-accent-yellow/5' : 'border-accent-red/30 bg-accent-red/5'}`}>
                                <div className={`text-xl font-bold number-font ${value <= 3 ? 'text-accent-green' : value <= 6 ? 'text-accent-yellow' : 'text-accent-red'}`}>{value}</div>
                                <div className="text-text-muted text-xs mt-0.5">{label}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              )}
              </div>
            )}

            {/* Financials Tab */}
            {activeTab === 'financials' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Section title="Income Statement" icon={TrendingUp}>
                  {f ? <>
                    <MetricItem label="Total Revenue" value={formatMarketCap(f.totalRevenue)} />
                    <MetricItem label="Revenue Growth" value={f.revenueGrowth !== 0 ? `${f.revenueGrowth >= 0 ? '+' : ''}${f.revenueGrowth.toFixed(1)}%` : 'N/A'} color={f.revenueGrowth > 0 ? 'text-accent-green' : 'text-accent-red'} />
                    <MetricItem label="Gross Profit" value={formatMarketCap(f.grossProfits)} />
                    <MetricItem label="Gross Margin" value={f.grossMargins > 0 ? `${f.grossMargins.toFixed(1)}%` : 'N/A'} />
                    <MetricItem label="Operating Margin" value={f.operatingMargins !== 0 ? `${f.operatingMargins.toFixed(1)}%` : 'N/A'} color={f.operatingMargins > 15 ? 'text-accent-green' : f.operatingMargins > 0 ? 'text-text-primary' : 'text-accent-red'} />
                    <MetricItem label="Profit Margin" value={f.profitMargins !== 0 ? `${f.profitMargins.toFixed(1)}%` : 'N/A'} color={f.profitMargins > 15 ? 'text-accent-green' : f.profitMargins > 0 ? 'text-text-primary' : 'text-accent-red'} />
                    <MetricItem label="EBITDA Margin" value={f.ebitdaMargins !== 0 ? `${f.ebitdaMargins.toFixed(1)}%` : 'N/A'} />
                    <MetricItem label="Earnings Growth" value={f.earningsGrowth !== 0 ? `${f.earningsGrowth >= 0 ? '+' : ''}${f.earningsGrowth.toFixed(1)}%` : 'N/A'} color={f.earningsGrowth > 0 ? 'text-accent-green' : 'text-accent-red'} />
                  </> : <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="flex justify-between"><Skeleton w="w-28" /><Skeleton w="w-20" /></div>)}</div>}
                </Section>
                <Section title="Cash Flow & Balance Sheet" icon={Shield}>
                  {f ? <>
                    <MetricItem label="Free Cash Flow" value={formatMarketCap(f.freeCashflow)} color={f.freeCashflow > 0 ? 'text-accent-green' : 'text-accent-red'} />
                    <MetricItem label="Operating Cash Flow" value={formatMarketCap(f.operatingCashflow)} />
                    <MetricItem label="Total Cash" value={formatMarketCap(f.totalCash)} />
                    <MetricItem label="Total Debt" value={formatMarketCap(f.totalDebt)} />
                    <MetricItem label="Debt / Equity" value={f.debtToEquity > 0 ? `${(f.debtToEquity / 100).toFixed(2)}x` : 'N/A'} color={f.debtToEquity < 50 ? 'text-accent-green' : f.debtToEquity < 200 ? 'text-accent-yellow' : 'text-accent-red'} />
                    <MetricItem label="Current Ratio" value={f.currentRatio > 0 ? f.currentRatio.toFixed(2) : 'N/A'} color={f.currentRatio >= 2 ? 'text-accent-green' : f.currentRatio >= 1 ? 'text-accent-yellow' : 'text-accent-red'} />
                    <MetricItem label="Quick Ratio" value={f.quickRatio > 0 ? f.quickRatio.toFixed(2) : 'N/A'} />
                    <MetricItem label="Revenue / Share" value={f.revenuePerShare > 0 ? `$${f.revenuePerShare.toFixed(2)}` : 'N/A'} />
                  </> : null}
                </Section>
                <Section title="Returns & Efficiency" icon={Zap}>
                  {f ? <>
                    <MetricItem label="Return on Equity" value={f.returnOnEquity !== 0 ? `${f.returnOnEquity.toFixed(1)}%` : 'N/A'} color={f.returnOnEquity > 20 ? 'text-accent-green' : f.returnOnEquity > 10 ? 'text-text-primary' : 'text-accent-red'} />
                    <MetricItem label="Return on Assets" value={f.returnOnAssets !== 0 ? `${f.returnOnAssets.toFixed(1)}%` : 'N/A'} color={f.returnOnAssets > 10 ? 'text-accent-green' : f.returnOnAssets > 5 ? 'text-text-primary' : 'text-accent-red'} />
                    <MetricItem label="Insider Ownership" value={f.heldPercentInsiders > 0 ? `${(f.heldPercentInsiders * 100).toFixed(1)}%` : 'N/A'} />
                    <MetricItem label="Institutional Own." value={f.heldPercentInstitutions > 0 ? `${(f.heldPercentInstitutions * 100).toFixed(1)}%` : 'N/A'} />
                    <MetricItem label="Short Ratio" value={f.shortRatio > 0 ? `${f.shortRatio.toFixed(1)} days` : 'N/A'} color={f.shortRatio > 8 ? 'text-accent-red' : f.shortRatio > 4 ? 'text-accent-yellow' : 'text-accent-green'} />
                  </> : null}
                </Section>
                <Section title="Earnings Per Share" icon={TrendingUp}>
                  {f ? <>
                    <MetricItem label="Trailing EPS" value={f.trailingEps !== 0 ? `$${f.trailingEps.toFixed(2)}` : 'N/A'} />
                    <MetricItem label="Forward EPS" value={f.forwardEps !== 0 ? `$${f.forwardEps.toFixed(2)}` : 'N/A'} />
                    <MetricItem label="Book Value / Share" value={f.bookValue > 0 ? `$${f.bookValue.toFixed(2)}` : 'N/A'} />
                    <MetricItem label="Shares Outstanding" value={f.sharesOutstanding > 0 ? formatNumber(f.sharesOutstanding, 2) : 'N/A'} />
                    <MetricItem label="EPS Growth QoQ" value={f.earningsQuarterlyGrowth !== 0 ? `${(f.earningsQuarterlyGrowth * 100).toFixed(1)}%` : 'N/A'} color={f.earningsQuarterlyGrowth > 0 ? 'text-accent-green' : 'text-accent-red'} />
                  </> : null}
                </Section>
              </div>
            )}

            {/* Valuation Tab */}
            {activeTab === 'valuation' && (
              <div className="space-y-4">
                {q && f && (
                  <div className="card">
                    <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
                      <div>
                        <div className="flex items-center gap-2">
                          <Target size={15} className="text-accent-blue" />
                          <h3 className="font-semibold text-text-primary">Fair Value Workbench</h3>
                        </div>
                        <p className="text-text-muted text-sm mt-1">
                          Pressure-test what return you are underwriting by changing growth and exit multiple assumptions.
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-bg-hover/40 px-3 py-2">
                          <div className="text-text-muted text-[11px] uppercase tracking-wider">Current Price</div>
                          <div className="number-font text-text-primary">${q.regularMarketPrice.toFixed(2)}</div>
                        </div>
                        <div className="rounded-xl bg-bg-hover/40 px-3 py-2">
                          <div className="text-text-muted text-[11px] uppercase tracking-wider">FCF Yield</div>
                          <div className={`number-font ${fcfYield > 0 ? 'text-accent-green' : 'text-text-muted'}`}>
                            {f.marketCap > 0 ? `${fcfYield.toFixed(2)}%` : 'N/A'}
                          </div>
                        </div>
                        <label className="rounded-xl bg-bg-hover/40 px-3 py-2 text-sm">
                          <div className="text-text-muted text-[11px] uppercase tracking-wider">Horizon</div>
                          <select
                            value={valuationInputs.years}
                            onChange={e => setValuationInputs(prev => ({ ...prev, years: parseInt(e.target.value, 10) || 3 }))}
                            className="bg-transparent text-text-primary outline-none number-font"
                          >
                            {[2, 3, 4, 5].map(years => <option key={years} value={years}>{years}Y</option>)}
                          </select>
                        </label>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-sm">
                        <thead>
                          <tr className="border-b border-bg-border">
                            <th className="text-left py-2 text-text-muted text-xs uppercase tracking-wider">Scenario</th>
                            <th className="text-left py-2 text-text-muted text-xs uppercase tracking-wider">Growth</th>
                            <th className="text-left py-2 text-text-muted text-xs uppercase tracking-wider">Exit P/E</th>
                            <th className="text-right py-2 text-text-muted text-xs uppercase tracking-wider">Projected EPS</th>
                            <th className="text-right py-2 text-text-muted text-xs uppercase tracking-wider">Fair Value</th>
                            <th className="text-right py-2 text-text-muted text-xs uppercase tracking-wider">Upside</th>
                            <th className="text-right py-2 text-text-muted text-xs uppercase tracking-wider">Annualized</th>
                          </tr>
                        </thead>
                        <tbody>
                          {scenarioRows.map(row => (
                            <tr key={row.label} className="border-b border-bg-border/50">
                              <td className="py-3">
                                <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${row.bg} ${row.color}`}>
                                  {row.label}
                                </span>
                              </td>
                              <td className="py-3">
                                <input
                                  type="number"
                                  step="0.5"
                                  value={row.growth}
                                  onChange={e => setValuationInputs(prev => ({
                                    ...prev,
                                    [`${row.label.toLowerCase()}Growth`]: parseFloat(e.target.value) || 0,
                                  }))}
                                  className="w-24 bg-bg-hover border border-bg-border rounded-lg px-2 py-1 text-text-primary number-font outline-none focus:border-accent-blue/50"
                                />
                              </td>
                              <td className="py-3">
                                <input
                                  type="number"
                                  step="0.5"
                                  value={row.exitPE}
                                  onChange={e => setValuationInputs(prev => ({
                                    ...prev,
                                    [`${row.label.toLowerCase()}PE`]: parseFloat(e.target.value) || 0,
                                  }))}
                                  className="w-24 bg-bg-hover border border-bg-border rounded-lg px-2 py-1 text-text-primary number-font outline-none focus:border-accent-blue/50"
                                />
                              </td>
                              <td className="py-3 text-right number-font text-text-secondary">${row.result.projectedEps.toFixed(2)}</td>
                              <td className={`py-3 text-right number-font font-semibold ${row.color}`}>${row.result.fairValue.toFixed(2)}</td>
                              <td className={`py-3 text-right number-font ${row.result.upsidePct >= 0 ? 'positive' : 'negative'}`}>
                                {formatSignedPercent(row.result.upsidePct)}
                              </td>
                              <td className={`py-3 text-right number-font ${row.result.annualized >= 0 ? 'positive' : 'negative'}`}>
                                {formatSignedPercent(row.result.annualized)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {baseScenario && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
                        <div className="rounded-xl border border-bg-border p-3">
                          <div className="text-text-muted text-xs">Base Fair Value</div>
                          <div className="number-font text-xl text-accent-blue mt-1">${baseScenario.fairValue.toFixed(2)}</div>
                          <p className="text-text-muted text-xs mt-1">
                            {baseScenario.fairValue >= q.regularMarketPrice ? 'Implied upside' : 'Implied downside'} {formatSignedPercent(baseScenario.upsidePct)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-bg-border p-3">
                          <div className="text-text-muted text-xs">Margin of Safety</div>
                          <div className={`number-font text-xl mt-1 ${baseScenario.marginOfSafety >= 0 ? 'text-accent-green' : 'text-accent-red'}`}>
                            {formatSignedPercent(baseScenario.marginOfSafety)}
                          </div>
                          <p className="text-text-muted text-xs mt-1">Positive means price is below your base fair value.</p>
                        </div>
                        <div className="rounded-xl border border-bg-border p-3">
                          <div className="text-text-muted text-xs">Decision Lens</div>
                          <div className="number-font text-xl text-text-primary mt-1">
                            {f.forwardPE > 0 ? `${f.forwardPE.toFixed(1)}x` : f.trailingPE > 0 ? `${f.trailingPE.toFixed(1)}x` : 'N/A'}
                          </div>
                          <p className="text-text-muted text-xs mt-1">
                            Current earnings multiple versus a base-case exit multiple of {valuationInputs.basePE.toFixed(1)}x.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <Section title="Valuation Multiples" icon={Target}>
                    {f ? <>
                      <MetricItem label="P/E (Trailing)" value={f.trailingPE > 0 ? `${f.trailingPE.toFixed(1)}x` : 'N/A'} sub={f.trailingPE > 0 ? (f.trailingPE < 15 ? 'Undervalued' : f.trailingPE < 25 ? 'Fair value' : f.trailingPE < 40 ? 'Premium' : 'Expensive') : undefined} color={f.trailingPE > 0 && f.trailingPE < 20 ? 'text-accent-green' : f.trailingPE > 50 ? 'text-accent-red' : 'text-text-primary'} />
                      <MetricItem label="P/E (Forward)" value={f.forwardPE > 0 ? `${f.forwardPE.toFixed(1)}x` : 'N/A'} />
                      <MetricItem label="PEG Ratio" value={f.pegRatio > 0 ? f.pegRatio.toFixed(2) : 'N/A'} sub={f.pegRatio > 0 ? (f.pegRatio < 1 ? 'Growth at reasonable price' : f.pegRatio < 2 ? 'Fairly valued' : 'Growth priced in') : undefined} color={f.pegRatio > 0 && f.pegRatio < 1 ? 'text-accent-green' : f.pegRatio > 2 ? 'text-accent-red' : 'text-text-primary'} />
                      <MetricItem label="Price / Book" value={f.priceToBook > 0 ? `${f.priceToBook.toFixed(2)}x` : 'N/A'} />
                      <MetricItem label="Price / Sales" value={f.priceToSales > 0 ? `${f.priceToSales.toFixed(2)}x` : 'N/A'} />
                      <MetricItem label="Enterprise Value" value={formatMarketCap(f.enterpriseValue)} />
                      <MetricItem label="Analyst Mean Target" value={f.targetMeanPrice > 0 ? `$${f.targetMeanPrice.toFixed(2)}` : 'N/A'} color={q && f.targetMeanPrice > q.regularMarketPrice ? 'text-accent-green' : 'text-text-primary'} />
                    </> : <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="flex justify-between"><Skeleton w="w-28" /><Skeleton w="w-20" /></div>)}</div>}
                  </Section>

                  {q && f && f.fiftyTwoWeekHigh > 0 && (
                    <Section title="52-Week Price Range" icon={TrendingUp}>
                      <div className="space-y-5">
                        <div>
                          <div className="flex justify-between text-xs text-text-muted mb-2">
                            <span>52W Low: ${f.fiftyTwoWeekLow.toFixed(2)}</span>
                            <span>52W High: ${f.fiftyTwoWeekHigh.toFixed(2)}</span>
                          </div>
                          <div className="relative h-3 bg-bg-hover rounded-full">
                            <div className="absolute h-3 bg-gradient-to-r from-accent-red via-accent-yellow to-accent-green rounded-full opacity-30 w-full" />
                            {f.fiftyTwoWeekHigh > f.fiftyTwoWeekLow && (
                              <div className="absolute top-[-3px] w-1 h-[18px] bg-white rounded-full shadow-lg"
                                style={{ left: `${((q.regularMarketPrice - f.fiftyTwoWeekLow) / (f.fiftyTwoWeekHigh - f.fiftyTwoWeekLow)) * 100}%`, transform: 'translateX(-50%)' }} />
                            )}
                          </div>
                          <div className="text-center mt-2 text-text-secondary text-sm">
                            Current: <span className="number-font text-text-primary font-semibold">${q.regularMarketPrice.toFixed(2)}</span>
                            <span className="text-text-muted ml-2 text-xs">({((q.regularMarketPrice - f.fiftyTwoWeekLow) / (f.fiftyTwoWeekHigh - f.fiftyTwoWeekLow) * 100).toFixed(0)}% of range)</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div><div className="text-text-muted text-xs">Open</div><div className="number-font text-text-primary">${q.regularMarketOpen.toFixed(2)}</div></div>
                          <div><div className="text-text-muted text-xs">Prev. Close</div><div className="number-font text-text-primary">${q.regularMarketPreviousClose.toFixed(2)}</div></div>
                        </div>
                      </div>
                    </Section>
                  )}

                  {recommendations.length > 0 && (
                    <Section title="Recommendation Trend" icon={BarChart as React.ElementType}>
                      <div className="h-48">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={recommendations.slice(0, 4).reverse()} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                            <XAxis dataKey="period" tick={{ fill: '#8888a8', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: '#8888a8', fontSize: 10 }} axisLine={false} tickLine={false} />
                            <Tooltip contentStyle={{ background: '#13131f', border: '1px solid #1e1e35', borderRadius: '8px' }} labelStyle={{ color: '#e8e8f0', fontSize: 12 }} />
                            <Bar dataKey="strongBuy" stackId="a" fill="#22c55e" name="Strong Buy" />
                            <Bar dataKey="buy" stackId="a" fill="#86efac" name="Buy" />
                            <Bar dataKey="hold" stackId="a" fill="#f59e0b" name="Hold" />
                            <Bar dataKey="sell" stackId="a" fill="#f97316" name="Sell" />
                            <Bar dataKey="strongSell" stackId="a" fill="#f43f5e" name="Strong Sell" radius={[3, 3, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </Section>
                  )}
                </div>
              </div>
            )}

            {/* Outlook Tab */}
            {activeTab === 'outlook' && outlook && q && f && (
              <div className="space-y-4">
                <div className="card">
                  <div className="flex items-start justify-between flex-wrap gap-4">
                    <div>
                      <div className="text-text-muted text-xs uppercase tracking-wider mb-2">Long-Term Rating</div>
                      <div className={`text-4xl font-bold ${outlook.ratingColor}`}>{outlook.rating}</div>
                      <div className="text-text-secondary text-sm mt-2 max-w-xl">Based on fundamental scoring across 5 dimensions.</div>
                    </div>
                    <div className="text-right">
                      <div className="text-text-muted text-xs mb-1">Analyst Key</div>
                      <div className={`font-semibold capitalize ${f.recommendationKey === 'buy' || f.recommendationKey === 'strong_buy' ? 'text-accent-green' : f.recommendationKey === 'sell' || f.recommendationKey === 'strong_sell' ? 'text-accent-red' : 'text-accent-yellow'}`}>
                        {f.recommendationKey?.replace(/_/g, ' ') || 'N/A'}
                      </div>
                      {f.numberOfAnalystOpinions > 0 && <div className="text-text-muted text-xs mt-1">{f.numberOfAnalystOpinions} analysts</div>}
                    </div>
                  </div>
                  <div className="mt-6 space-y-1">
                    {outlook.scores.map(s => <ScoreBar key={s.label} label={s.label} score={s.score} color={s.color} />)}
                  </div>
                </div>

                <div className="card">
                  <div className="flex items-center gap-2 mb-4"><BookOpen size={15} className="text-accent-blue" /><h3 className="font-semibold text-text-primary">Key Investment Points</h3></div>
                  <ul className="space-y-3">
                    {outlook.bullets.map((b, i) => (
                      <li key={i} className="flex items-start gap-3"><div className="w-1.5 h-1.5 rounded-full bg-accent-blue mt-2 shrink-0" /><span className="text-text-secondary text-sm leading-relaxed">{b}</span></li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="card">
                    <div className="flex items-center gap-2 mb-4"><Shield size={15} className="text-accent-blue" /><h3 className="font-semibold text-text-primary">Must Monitor</h3></div>
                    <div className="space-y-3">
                      {monitorList.map(item => (
                        <div key={item.label} className="rounded-xl border border-bg-border p-3">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-text-primary text-sm font-medium">{item.label}</span>
                            <span className={`${badgeClass(item.tone)} text-[11px]`}>{item.current}</span>
                          </div>
                          <p className="text-text-muted text-xs mt-2">{item.guardrail}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="card">
                    <div className="flex items-center gap-2 mb-4"><AlertTriangle size={15} className="text-accent-red" /><h3 className="font-semibold text-text-primary">Thesis Breakers</h3></div>
                    {breakerList.length > 0 ? (
                      <ul className="space-y-3">
                        {breakerList.map((item, i) => (
                          <li key={i} className="flex items-start gap-3">
                            <div className="w-5 h-5 rounded-full bg-accent-red/10 flex items-center justify-center shrink-0 mt-0.5">
                              <span className="text-accent-red text-xs">!</span>
                            </div>
                            <span className="text-text-secondary text-sm leading-relaxed">{item}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-text-muted text-sm leading-relaxed">
                        No explicit thesis breakers saved yet. Add a thesis-break price or downside case in the Decision tab.
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="card">
                    <div className="flex items-center gap-2 mb-4"><TrendingUp size={15} className="text-accent-green" /><h3 className="font-semibold text-text-primary">Growth Catalysts</h3></div>
                    <ul className="space-y-3">
                      {outlook.catalysts.map((c, i) => (
                        <li key={i} className="flex items-start gap-3"><div className="w-5 h-5 rounded-full bg-accent-green/10 flex items-center justify-center shrink-0 mt-0.5"><span className="text-accent-green text-xs">+</span></div><span className="text-text-secondary text-sm leading-relaxed">{c}</span></li>
                      ))}
                    </ul>
                  </div>
                  <div className="card">
                    <div className="flex items-center gap-2 mb-4"><TrendingDown size={15} className="text-accent-red" /><h3 className="font-semibold text-text-primary">Key Risks</h3></div>
                    <ul className="space-y-3">
                      {outlook.risks.map((r, i) => (
                        <li key={i} className="flex items-start gap-3"><div className="w-5 h-5 rounded-full bg-accent-red/10 flex items-center justify-center shrink-0 mt-0.5"><span className="text-accent-red text-xs">!</span></div><span className="text-text-secondary text-sm leading-relaxed">{r}</span></li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="card">
                  <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                    <div className="flex items-center gap-2"><ClipboardList size={15} className="text-accent-blue" /><h3 className="font-semibold text-text-primary">Review Cadence</h3></div>
                    <span className={`${badgeClass(checklistProgress.done >= 4 ? 'positive' : checklistProgress.done >= 2 ? 'warning' : 'negative')} number-font`}>
                      {checklistProgress.done}/{checklistProgress.total} checks
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-bg-border p-3">
                      <div className="text-text-muted text-xs">Saved Verdict</div>
                      <div className="number-font text-text-primary mt-1">{decision.verdict || 'None yet'}</div>
                    </div>
                    <div className="rounded-xl border border-bg-border p-3">
                      <div className="text-text-muted text-xs">Next Review</div>
                      <div className="number-font text-text-primary mt-1">
                        {decision.reviewDate ? new Date(decision.reviewDate).toLocaleDateString() : 'Not scheduled'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-bg-border p-3">
                      <div className="text-text-muted text-xs">Latest Update</div>
                      <div className="number-font text-text-primary mt-1">
                        {decision.updatedAt ? timeAgo(decision.updatedAt) : 'Never'}
                      </div>
                    </div>
                  </div>
                  {(decision.whyNow || decision.keyTriggers) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                      {decision.whyNow && (
                        <div className="rounded-xl bg-bg-hover/40 p-3">
                          <div className="text-text-muted text-xs mb-1">Why It Still Matters</div>
                          <p className="text-text-secondary text-sm leading-relaxed">{decision.whyNow}</p>
                        </div>
                      )}
                      {decision.keyTriggers && (
                        <div className="rounded-xl bg-bg-hover/40 p-3">
                          <div className="text-text-muted text-xs mb-1">Key Triggers To Watch</div>
                          <p className="text-text-secondary text-sm leading-relaxed">{decision.keyTriggers}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {f.targetMeanPrice > 0 && q && (
                  <div className="card">
                    <div className="flex items-center gap-2 mb-5"><Target size={15} className="text-accent-blue" /><h3 className="font-semibold text-text-primary">Analyst Price Targets</h3></div>
                    {f.targetHighPrice > f.targetLowPrice && <>
                      <div className="flex justify-between text-xs text-text-muted mb-2"><span>Bear: ${f.targetLowPrice.toFixed(2)}</span><span>Bull: ${f.targetHighPrice.toFixed(2)}</span></div>
                      <div className="relative h-4 bg-bg-hover rounded-full overflow-hidden">
                        <div className="absolute h-4 bg-gradient-to-r from-accent-red via-accent-yellow to-accent-green rounded-full opacity-30 w-full" />
                        <div className="absolute top-0 w-0.5 h-4 bg-text-primary/60" style={{ left: `${Math.max(0, Math.min(100, (q.regularMarketPrice - f.targetLowPrice) / (f.targetHighPrice - f.targetLowPrice) * 100))}%` }} />
                        <div className="absolute top-0 w-1 h-4 bg-accent-blue rounded" style={{ left: `${Math.max(0, Math.min(100, (f.targetMeanPrice - f.targetLowPrice) / (f.targetHighPrice - f.targetLowPrice) * 100))}%`, transform: 'translateX(-50%)' }} />
                      </div>
                      <div className="flex justify-between text-xs mt-2">
                        <span className="text-text-muted">Current: <span className="number-font text-text-primary">${q.regularMarketPrice.toFixed(2)}</span></span>
                        <span className="text-accent-blue">Target: <span className="number-font">${f.targetMeanPrice.toFixed(2)}</span><span className={`ml-2 ${f.targetMeanPrice >= q.regularMarketPrice ? 'positive' : 'negative'}`}>({f.targetMeanPrice >= q.regularMarketPrice ? '+' : ''}{((f.targetMeanPrice - q.regularMarketPrice) / q.regularMarketPrice * 100).toFixed(1)}%)</span></span>
                      </div>
                    </>}
                  </div>
                )}

                <p className="text-text-muted text-xs text-center px-4">For informational purposes only. Not financial advice.</p>
              </div>
            )}

            {/* News Tab */}
            {activeTab === 'news' && (
              <div className="space-y-4 fade-in">
                {/* Sentiment Analysis Panel */}
                <div className="card">
                  <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                    <div className="flex items-center gap-2"><Sparkles size={15} className="text-accent-blue" /><h3 className="font-semibold text-text-primary">AI News Sentiment</h3></div>
                    {sentiment && sentimentFetchedAt && (
                      <div className="flex items-center gap-3">
                        <span className="text-text-muted text-xs">Analyzed {timeAgo(sentimentFetchedAt)}</span>
                        <button
                          disabled={sentimentLoading}
                          onClick={async () => {
                            setSentimentLoading(true)
                            setSentimentError(null)
                            setSentimentStream('')
                            try {
                              const result = await fetchNewsSentiment(symbol, news.map(n => n.title), t => setSentimentStream(t))
                              setSentiment(result)
                              setSentimentFetchedAt(new Date().toISOString())
                            } catch (e) {
                              setSentimentError(e instanceof Error ? e.message : 'Failed')
                            } finally { setSentimentLoading(false); setSentimentStream('') }
                          }}
                          className="flex items-center gap-1.5 text-xs text-text-muted hover:text-accent-blue border border-bg-border hover:border-accent-blue/40 rounded-lg px-3 py-1.5 transition-colors"
                        >
                          <RefreshCw size={11} className={sentimentLoading ? 'animate-spin' : ''} /> Re-analyze
                        </button>
                      </div>
                    )}
                    {!sentiment && !sentimentLoading && news.length > 0 && (
                      <button
                        onClick={async () => {
                          setSentimentLoading(true)
                          setSentimentError(null)
                          setSentimentStream('')
                          try {
                            const result = await fetchNewsSentiment(symbol, news.map(n => n.title), t => setSentimentStream(t))
                            setSentiment(result)
                            setSentimentFetchedAt(new Date().toISOString())
                          } catch (e) {
                            setSentimentError(e instanceof Error ? e.message : 'Failed')
                          } finally {
                            setSentimentLoading(false)
                            setSentimentStream('')
                          }
                        }}
                        className="flex items-center gap-2 bg-accent-blue hover:bg-accent-blue/80 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors"
                      >
                        <Sparkles size={13} /> Analyze Sentiment
                      </button>
                    )}
                  </div>

                  {sentimentLoading && (
                    <div className="flex flex-col items-center py-8 gap-3">
                      <Sparkles size={20} className="text-accent-blue animate-pulse" />
                      <p className="text-text-secondary text-sm">Analyzing {news.length} headlines…</p>
                      {sentimentStream && <p className="text-text-muted text-xs max-w-md text-center truncate">{sentimentStream.slice(-100)}</p>}
                    </div>
                  )}

                  {sentimentError && (
                    <div className="flex items-start gap-3 bg-accent-red/10 border border-accent-red/20 rounded-xl p-3">
                      <AlertCircle size={14} className="text-accent-red shrink-0 mt-0.5" />
                      <p className="text-accent-red text-sm">{sentimentError}</p>
                    </div>
                  )}

                  {sentiment && (
                    <div className="space-y-4">
                      <div className="flex items-start gap-4 flex-wrap">
                        <div className={`px-4 py-2 rounded-xl border font-bold text-lg ${sentiment.overallSentiment === 'BULLISH' ? 'bg-accent-green/10 border-accent-green/30 text-accent-green' : sentiment.overallSentiment === 'BEARISH' ? 'bg-accent-red/10 border-accent-red/30 text-accent-red' : sentiment.overallSentiment === 'MIXED' ? 'bg-accent-yellow/10 border-accent-yellow/30 text-accent-yellow' : 'bg-bg-hover border-bg-border text-text-secondary'}`}>
                          {sentiment.overallSentiment}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-24 h-2 bg-bg-hover rounded-full overflow-hidden">
                            <div className={`h-2 rounded-full transition-all duration-700 ${sentiment.sentimentScore >= 0 ? 'bg-accent-green' : 'bg-accent-red'}`} style={{ width: `${Math.abs(sentiment.sentimentScore) * 100}%`, marginLeft: sentiment.sentimentScore < 0 ? `${(1 + sentiment.sentimentScore) * 100}%` : '0' }} />
                          </div>
                          <span className="number-font text-text-secondary text-sm">{sentiment.sentimentScore >= 0 ? '+' : ''}{sentiment.sentimentScore.toFixed(2)}</span>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${sentiment.confidence === 'HIGH' ? 'bg-accent-green/10 text-accent-green' : sentiment.confidence === 'MEDIUM' ? 'bg-accent-yellow/10 text-accent-yellow' : 'bg-bg-hover text-text-muted'}`}>{sentiment.confidence} confidence</span>
                        </div>
                      </div>
                      <p className="text-text-secondary text-sm leading-relaxed">{sentiment.summary}</p>
                      {sentiment.keyThemes.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {sentiment.keyThemes.map((t, i) => <span key={i} className="badge-blue text-xs">{t}</span>)}
                        </div>
                      )}
                      {sentiment.articleSentiments.length > 0 && (
                        <div className="border-t border-bg-border pt-4 space-y-2">
                          <div className="text-text-muted text-xs uppercase tracking-wider mb-2">Per-Article Sentiment</div>
                          {sentiment.articleSentiments.map((a, i) => (
                            <div key={i} className="flex items-start gap-3 py-2 border-b border-bg-border/50 last:border-0">
                              <span className={`shrink-0 mt-0.5 text-xs px-1.5 py-0.5 rounded font-medium ${a.sentiment === 'POSITIVE' ? 'bg-accent-green/10 text-accent-green' : a.sentiment === 'NEGATIVE' ? 'bg-accent-red/10 text-accent-red' : 'bg-bg-hover text-text-muted'}`}>{a.sentiment[0]}</span>
                              <div><div className="text-text-primary text-sm leading-snug">{a.title}</div><div className="text-text-muted text-xs mt-0.5">{a.reasoning}</div></div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {!sentiment && !sentimentLoading && news.length === 0 && !newsLoading && (
                    <p className="text-text-muted text-sm text-center py-4">No news loaded yet.</p>
                  )}
                </div>

                {/* News Articles */}
                {newsLoading && (
                  <div className="space-y-3">
                    {[...Array(5)].map((_, i) => <div key={i} className="card"><Skeleton w="w-full" h="h-4" /><Skeleton w="w-2/3 mt-2" h="h-3" /></div>)}
                  </div>
                )}
                {!newsLoading && news.length > 0 && (
                  <div className="space-y-2">
                    {news.map(item => (
                      <a key={item.uuid} href={item.link} target="_blank" rel="noopener noreferrer"
                        className="card card-hover flex items-start gap-3 no-underline group">
                        {item.thumbnail && (
                          <img src={item.thumbnail} alt="" className="w-16 h-12 object-cover rounded-lg shrink-0 opacity-80 group-hover:opacity-100 transition-opacity" onError={e => { (e.target as HTMLImageElement).style.display = 'none' }} />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-text-primary text-sm font-medium leading-snug group-hover:text-accent-blue transition-colors line-clamp-2">{item.title}</div>
                          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                            <span className="text-text-muted text-xs">{item.publisher}</span>
                            <span className="text-text-muted text-xs">·</span>
                            <span className="text-text-muted text-xs">{timeAgo(item.publishedAt)}</span>
                            {item.relatedTickers.length > 0 && (
                              <>{item.relatedTickers.slice(0, 3).map(t => <span key={t} className="badge-blue text-xs">{t}</span>)}</>
                            )}
                          </div>
                        </div>
                        <ExternalLink size={12} className="text-text-muted shrink-0 mt-1 group-hover:text-accent-blue transition-colors" />
                      </a>
                    ))}
                  </div>
                )}
                {!newsLoading && news.length === 0 && (
                  <div className="card text-center py-12 text-text-muted">
                    <Newspaper size={28} className="mx-auto mb-3 opacity-40" />
                    <p className="text-sm">No news found for {symbol}.</p>
                  </div>
                )}
              </div>
            )}

            {/* Decision Tab */}
            {activeTab === 'decision' && (
              <div className="space-y-4 fade-in">
                <div className="card">
                  <div className="flex items-center gap-2 mb-5"><ClipboardList size={15} className="text-accent-blue" /><h3 className="font-semibold text-text-primary">Investment Decision</h3></div>

                  {holding && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
                      <div className="rounded-xl bg-bg-hover/40 p-3">
                        <div className="text-text-muted text-xs">Current Weight</div>
                        <div className="number-font text-text-primary mt-1">{holding.percentOfAccount.toFixed(1)}%</div>
                      </div>
                      <div className="rounded-xl bg-bg-hover/40 p-3">
                        <div className="text-text-muted text-xs">Current Value</div>
                        <div className="number-font text-text-primary mt-1">${holding.currentValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                      </div>
                      <div className="rounded-xl bg-bg-hover/40 p-3">
                        <div className="text-text-muted text-xs">Checklist</div>
                        <div className="number-font text-text-primary mt-1">{checklistProgress.done}/{checklistProgress.total}</div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
                    <div className="rounded-xl border border-bg-border p-4">
                      <div className="text-text-muted text-xs uppercase tracking-wider mb-3">Strategy</div>
                      <div className="mb-4">
                        <div className="text-text-secondary text-sm mb-2">Your Verdict</div>
                        <div className="flex flex-wrap gap-2">
                          {(['BUY', 'HOLD', 'WATCH', 'SELL'] as const).map(v => {
                            const styles: Record<string, string> = {
                              BUY: 'border-accent-green/50 bg-accent-green/10 text-accent-green',
                              HOLD: 'border-accent-yellow/50 bg-accent-yellow/10 text-accent-yellow',
                              WATCH: 'border-accent-blue/50 bg-accent-blue/10 text-accent-blue',
                              SELL: 'border-accent-red/50 bg-accent-red/10 text-accent-red',
                            }
                            const inactive = 'border-bg-border bg-bg-hover/50 text-text-muted hover:text-text-secondary'
                            return (
                              <button
                                key={v}
                                onClick={() => setDecision(d => ({ ...d, verdict: d.verdict === v ? null : v }))}
                                className={`px-5 py-2 rounded-xl border font-semibold text-sm transition-colors ${decision.verdict === v ? styles[v] : inactive}`}
                              >
                                {v}
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-text-muted text-xs uppercase tracking-wider block mb-2">Target Allocation %</label>
                          <input
                            type="number"
                            step="0.1"
                            value={decision.targetAllocationPct ?? ''}
                            onChange={e => setDecision(d => ({ ...d, targetAllocationPct: e.target.value ? parseFloat(e.target.value) : null }))}
                            placeholder="e.g. 8.0"
                            className="w-full bg-bg-hover border border-bg-border rounded-xl px-3 py-2 text-text-primary text-sm number-font outline-none focus:border-accent-blue/50 transition-colors"
                          />
                        </div>
                        <div>
                          <label className="text-text-muted text-xs uppercase tracking-wider block mb-2">Next Review Date</label>
                          <input
                            type="date"
                            value={decision.reviewDate}
                            onChange={e => setDecision(d => ({ ...d, reviewDate: e.target.value }))}
                            className="w-full bg-bg-hover border border-bg-border rounded-xl px-3 py-2 text-text-primary text-sm outline-none focus:border-accent-blue/50 transition-colors"
                          />
                        </div>
                      </div>
                      {holding && decision.targetAllocationPct && (
                        <p className="text-text-muted text-xs mt-3 leading-relaxed">
                          {holding.percentOfAccount > decision.targetAllocationPct
                            ? `Current size is ${(holding.percentOfAccount - decision.targetAllocationPct).toFixed(1)} points above target.`
                            : `Current size is ${(decision.targetAllocationPct - holding.percentOfAccount).toFixed(1)} points below target.`}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-bg-border p-4">
                      <div className="text-text-muted text-xs uppercase tracking-wider mb-3">Price Plan</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {([
                          { key: 'addPrice', label: 'Add More Price' },
                          { key: 'targetPrice', label: 'Target Price' },
                          { key: 'trimPrice', label: 'Trim Price' },
                          { key: 'thesisBreakPrice', label: 'Thesis-Break Price' },
                        ] as const).map(field => (
                          <div key={field.key}>
                            <label className="text-text-muted text-xs uppercase tracking-wider block mb-2">{field.label}</label>
                            <input
                              type="number"
                              step="0.01"
                              value={decision[field.key] ?? ''}
                              onChange={e => setDecision(d => ({
                                ...d,
                                [field.key]: e.target.value ? parseFloat(e.target.value) : null,
                              }))}
                              placeholder="e.g. 250.00"
                              className="w-full bg-bg-hover border border-bg-border rounded-xl px-3 py-2 text-text-primary text-sm number-font outline-none focus:border-accent-blue/50 transition-colors"
                            />
                            {q && typeof decision[field.key] === 'number' && Number(decision[field.key]) > 0 && (
                              <div className={`text-xs number-font mt-1 ${Number(decision[field.key]) >= q.regularMarketPrice ? 'positive' : 'negative'}`}>
                                {formatSignedPercent(((Number(decision[field.key]) - q.regularMarketPrice) / q.regularMarketPrice) * 100)}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
                    <div className="space-y-4">
                      <div>
                        <label className="text-text-muted text-xs uppercase tracking-wider block mb-2">Core Thesis</label>
                        <textarea
                          value={decision.thesis}
                          onChange={e => setDecision(d => ({ ...d, thesis: e.target.value }))}
                          placeholder="What is the business case? Why does it deserve capital?"
                          rows={4}
                          className="w-full bg-bg-hover border border-bg-border rounded-xl px-3 py-2.5 text-text-primary text-sm outline-none focus:border-accent-blue/50 transition-colors resize-none leading-relaxed"
                        />
                      </div>
                      <div>
                        <label className="text-text-muted text-xs uppercase tracking-wider block mb-2">Why Now</label>
                        <textarea
                          value={decision.whyNow}
                          onChange={e => setDecision(d => ({ ...d, whyNow: e.target.value }))}
                          placeholder="Why is this actionable now instead of later?"
                          rows={3}
                          className="w-full bg-bg-hover border border-bg-border rounded-xl px-3 py-2.5 text-text-primary text-sm outline-none focus:border-accent-blue/50 transition-colors resize-none leading-relaxed"
                        />
                      </div>
                      <div>
                        <label className="text-text-muted text-xs uppercase tracking-wider block mb-2">Key Triggers</label>
                        <textarea
                          value={decision.keyTriggers}
                          onChange={e => setDecision(d => ({ ...d, keyTriggers: e.target.value }))}
                          placeholder="Catalysts, earnings milestones, valuation triggers, or signals to monitor."
                          rows={3}
                          className="w-full bg-bg-hover border border-bg-border rounded-xl px-3 py-2.5 text-text-primary text-sm outline-none focus:border-accent-blue/50 transition-colors resize-none leading-relaxed"
                        />
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="text-text-muted text-xs uppercase tracking-wider block mb-2">Disconfirming Evidence</label>
                        <textarea
                          value={decision.disconfirmingEvidence}
                          onChange={e => setDecision(d => ({ ...d, disconfirmingEvidence: e.target.value }))}
                          placeholder="What would make you admit the thesis is wrong?"
                          rows={4}
                          className="w-full bg-bg-hover border border-bg-border rounded-xl px-3 py-2.5 text-text-primary text-sm outline-none focus:border-accent-blue/50 transition-colors resize-none leading-relaxed"
                        />
                      </div>
                      <div>
                        <label className="text-text-muted text-xs uppercase tracking-wider block mb-2">Notes</label>
                        <textarea
                          value={decision.notes}
                          onChange={e => setDecision(d => ({ ...d, notes: e.target.value }))}
                          placeholder="Any supporting notes, management comments, competitive observations, or follow-ups."
                          rows={6}
                          className="w-full bg-bg-hover border border-bg-border rounded-xl px-3 py-2.5 text-text-primary text-sm outline-none focus:border-accent-blue/50 transition-colors resize-none leading-relaxed"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-bg-border p-4 mb-5">
                    <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                      <div className="text-text-muted text-xs uppercase tracking-wider">Pre-Decision Checklist</div>
                      <span className={`${badgeClass(checklistProgress.done >= 4 ? 'positive' : checklistProgress.done >= 2 ? 'warning' : 'negative')} number-font`}>
                        {checklistProgress.done}/{checklistProgress.total}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[
                        ['understandBusiness', 'I understand the business model'],
                        ['balanceSheetAcceptable', 'Balance sheet risk is acceptable'],
                        ['valuationReasonable', 'Valuation is reasonable vs upside'],
                        ['downsideUnderstood', 'I understand the downside case'],
                        ['positionSizeAppropriate', 'Position size matches conviction'],
                      ].map(([key, label]) => (
                        <label key={key} className="flex items-center gap-3 rounded-lg bg-bg-hover/40 px-3 py-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={decision.checklist[key as keyof typeof decision.checklist]}
                            onChange={e => setDecision(d => ({
                              ...d,
                              checklist: {
                                ...d.checklist,
                                [key]: e.target.checked,
                              },
                            }))}
                            className="rounded border-bg-border bg-bg-hover text-accent-blue focus:ring-accent-blue/30"
                          />
                          <span className="text-text-secondary text-sm">{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <button
                      onClick={async () => {
                        setDecisionSaving(true)
                        try {
                          const saved = await saveDecision(symbol, decision)
                          setDecision(normalizeDecision(saved))
                        } catch { /* ignore */ }
                        setDecisionSaving(false)
                      }}
                      disabled={decisionSaving}
                      className="flex items-center gap-2 bg-accent-blue hover:bg-accent-blue/80 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-medium transition-colors"
                    >
                      {decisionSaving ? <RefreshCw size={13} className="animate-spin" /> : <CheckCircle size={13} />}
                      {decisionSaving ? 'Saving…' : 'Save Decision'}
                    </button>
                    {decision.updatedAt && (
                      <span className="text-text-muted text-xs">Last saved: {timeAgo(decision.updatedAt)}</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Empty state */}
        {!symbol && (
          <div className="card flex flex-col items-center justify-center py-20 text-center gap-4">
            <Search size={36} className="text-text-muted" />
            <div>
              <h3 className="text-text-primary font-semibold mb-1">Search any stock</h3>
              <p className="text-text-secondary text-sm">Type a symbol or company name above to get started</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
