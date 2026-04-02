import axios from 'axios'
import type { AICacheEntry, CompanyProfile, Decision, FundamentalData, HistoricalPrice, NewsItem, NewsSentiment, RecommendationTrend, StockQuote, TimeRange, WatchlistItem } from '../types'

function n(val: unknown): number {
  if (val == null) return 0
  if (typeof val === 'number') return isNaN(val) ? 0 : val
  if (typeof val === 'object' && val !== null && 'raw' in val) return Number((val as { raw: unknown }).raw) || 0
  return Number(val) || 0
}

function s(val: unknown): string {
  return val == null ? '' : String(val)
}

function pct(val: unknown): number {
  return n(val) * 100
}

const RANGE_MAP: Record<TimeRange, string> = {
  '1M': '1mo',
  '3M': '3mo',
  '6M': '6mo',
  '1Y': '1y',
  '2Y': '2y',
  '5Y': '5y',
}

export async function fetchQuoteSummary(symbol: string): Promise<{
  fundamentals: FundamentalData
  recommendations: RecommendationTrend[]
  quote: StockQuote
}> {
  const { data } = await axios.get(`/api/quote-summary/${encodeURIComponent(symbol)}`, { timeout: 20000 })

  const profile = data.summaryProfile ?? {}
  const financial = data.financialData ?? {}
  const stats = data.defaultKeyStatistics ?? {}
  const price = data.price ?? {}
  const summary = data.summaryDetail ?? {}

  const fundamentals: FundamentalData = {
    longBusinessSummary: s(profile.longBusinessSummary),
    sector: s(profile.sector),
    industry: s(profile.industry),
    fullTimeEmployees: n(profile.fullTimeEmployees),
    website: s(profile.website),
    country: s(profile.country),
    city: s(profile.city),

    marketCap: n(price.marketCap),
    enterpriseValue: n(stats.enterpriseValue),
    trailingPE: n(summary.trailingPE),
    forwardPE: n(summary.forwardPE),
    pegRatio: n(stats.pegRatio),
    priceToBook: n(stats.priceToBook),
    priceToSales: n(stats.priceToSalesTrailing12Months),
    beta: n(summary.beta),
    earningsQuarterlyGrowth: n(stats.earningsQuarterlyGrowth),
    trailingEps: n(stats.trailingEps),
    forwardEps: n(stats.forwardEps),
    bookValue: n(stats.bookValue),
    sharesOutstanding: n(stats.sharesOutstanding),
    floatShares: n(stats.floatShares),
    heldPercentInsiders: n(stats.heldPercentInsiders),
    heldPercentInstitutions: n(stats.heldPercentInstitutions),
    shortRatio: n(stats.shortRatio),
    fiftyTwoWeekHigh: n(summary.fiftyTwoWeekHigh),
    fiftyTwoWeekLow: n(summary.fiftyTwoWeekLow),
    fiftyDayAverage: n(summary.fiftyDayAverage),
    twoHundredDayAverage: n(summary.twoHundredDayAverage),
    dividendYield: pct(summary.dividendYield),
    dividendRate: n(summary.dividendRate),
    payoutRatio: n(summary.payoutRatio),
    exDividendDate: summary.exDividendDate
      ? new Date(summary.exDividendDate).toLocaleDateString()
      : 'N/A',
    fiftyTwoWeekChange: pct(stats['52WeekChange']),

    totalRevenue: n(financial.totalRevenue),
    revenueGrowth: pct(financial.revenueGrowth),
    grossProfits: n(financial.grossProfits),
    grossMargins: pct(financial.grossMargins),
    ebitdaMargins: pct(financial.ebitdaMargins),
    operatingMargins: pct(financial.operatingMargins),
    profitMargins: pct(financial.profitMargins),
    freeCashflow: n(financial.freeCashflow),
    operatingCashflow: n(financial.operatingCashflow),
    returnOnAssets: pct(financial.returnOnAssets),
    returnOnEquity: pct(financial.returnOnEquity),
    totalDebt: n(financial.totalDebt),
    totalCash: n(financial.totalCash),
    debtToEquity: n(financial.debtToEquity),
    currentRatio: n(financial.currentRatio),
    quickRatio: n(financial.quickRatio),
    revenuePerShare: n(financial.revenuePerShare),
    targetHighPrice: n(financial.targetHighPrice),
    targetLowPrice: n(financial.targetLowPrice),
    targetMeanPrice: n(financial.targetMeanPrice),
    targetMedianPrice: n(financial.targetMedianPrice),
    recommendationMean: n(financial.recommendationMean),
    recommendationKey: s(financial.recommendationKey),
    numberOfAnalystOpinions: n(financial.numberOfAnalystOpinions),
    earningsGrowth: pct(financial.earningsGrowth),
  }

  const recTrend: RecommendationTrend[] = (data.recommendationTrend?.trend ?? []).map(
    (t: Record<string, unknown>) => ({
      period: s(t.period),
      strongBuy: n(t.strongBuy),
      buy: n(t.buy),
      hold: n(t.hold),
      sell: n(t.sell),
      strongSell: n(t.strongSell),
    })
  )

  const quote: StockQuote = {
    symbol,
    shortName: s(price.shortName),
    longName: s(price.longName),
    regularMarketPrice: n(price.regularMarketPrice),
    regularMarketChange: n(price.regularMarketChange),
    regularMarketChangePercent: pct(price.regularMarketChangePercent),
    regularMarketDayHigh: n(price.regularMarketDayHigh),
    regularMarketDayLow: n(price.regularMarketDayLow),
    regularMarketVolume: n(price.regularMarketVolume),
    regularMarketOpen: n(price.regularMarketOpen),
    regularMarketPreviousClose: n(price.regularMarketPreviousClose),
    fiftyTwoWeekHigh: fundamentals.fiftyTwoWeekHigh,
    fiftyTwoWeekLow: fundamentals.fiftyTwoWeekLow,
    marketCap: fundamentals.marketCap,
    currency: s(price.currency) || 'USD',
  }

  return { fundamentals, recommendations: recTrend, quote }
}

export async function fetchHistoricalPrices(symbol: string, range: TimeRange): Promise<HistoricalPrice[]> {
  const r = RANGE_MAP[range]
  const { data } = await axios.get(`/api/chart/${encodeURIComponent(symbol)}?range=${r}`, { timeout: 20000 })
  return Array.isArray(data) ? data : []
}

export function formatMarketCap(value: number): string {
  if (!value) return 'N/A'
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`
  return `$${value.toFixed(0)}`
}

export function formatNumber(value: number, decimals = 2): string {
  if (value == null || isNaN(value)) return 'N/A'
  if (value >= 1e12) return `${(value / 1e12).toFixed(decimals)}T`
  if (value >= 1e9) return `${(value / 1e9).toFixed(decimals)}B`
  if (value >= 1e6) return `${(value / 1e6).toFixed(decimals)}M`
  if (value >= 1e3) return `${(value / 1e3).toFixed(decimals)}K`
  return value.toFixed(decimals)
}

export const fetchCompanyProfile = (symbol: string) =>
  axios.get<CompanyProfile>(`/api/company-profile/${encodeURIComponent(symbol)}`).then(r => r.data)

export const fetchNews = (symbol: string) =>
  axios.get<NewsItem[]>(`/api/news/${encodeURIComponent(symbol)}`).then(r => r.data)

export async function fetchNewsSentiment(
  symbol: string,
  headlines: string[],
  onChunk?: (text: string) => void
): Promise<NewsSentiment> {
  const response = await fetch('/api/news-sentiment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ symbol, headlines }),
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
      if (msg.done) break
      if (msg.chunk) { full += msg.chunk; onChunk?.(full) }
    }
  }
  const jsonMatch = full.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('Invalid response from AI')
  return JSON.parse(jsonMatch[0])
}

export const getDecision = (symbol: string) =>
  axios.get<Decision>(`/api/decision/${encodeURIComponent(symbol)}`).then(r => r.data)

export const saveDecision = (symbol: string, data: Partial<Decision>) =>
  axios.post<Decision>(`/api/decision/${encodeURIComponent(symbol)}`, data).then(r => r.data)

// ─── Portfolio persistence ────────────────────────────────────────────────────
export const getSavedPortfolio = () =>
  axios.get<{ portfolio: import('../types').PortfolioSummary | null; savedAt: string | null }>('/api/portfolio').then(r => r.data)

export const savePortfolio = (portfolio: import('../types').PortfolioSummary) =>
  axios.post<{ ok: boolean; savedAt: string }>('/api/portfolio', { portfolio }).then(r => r.data)

export const clearPortfolio = () =>
  axios.delete('/api/portfolio').then(r => r.data)

// ─── Watchlist ────────────────────────────────────────────────────────────────
export const getWatchlist = () =>
  axios.get<WatchlistItem[]>('/api/watchlist').then(r => r.data)

export const addToWatchlist = (symbol: string, name: string) =>
  axios.post<WatchlistItem>('/api/watchlist', { symbol, name }).then(r => r.data)

export const removeFromWatchlist = (symbol: string) =>
  axios.delete(`/api/watchlist/${encodeURIComponent(symbol)}`).then(r => r.data)

// ─── AI Cache ─────────────────────────────────────────────────────────────────
export const getAICache = (symbol: string) =>
  axios.get<AICacheEntry>(`/api/ai-cache/${encodeURIComponent(symbol)}`).then(r => r.data)

export const getNewsSentimentCache = (symbol: string) =>
  axios.get<{ sentiment: NewsSentiment | null; fetchedAt: string | null }>(`/api/news-sentiment-cache/${encodeURIComponent(symbol)}`).then(r => r.data)
