export interface Holding {
  symbol: string
  description: string
  quantity: number
  lastPrice: number
  lastPriceChange: number
  currentValue: number
  todaysGainLoss: number
  todaysGainLossPct: number
  totalGainLoss: number
  totalGainLossPct: number
  percentOfAccount: number
  costBasis: number
  avgCostBasis: number
  type: string
}

export interface PortfolioSummary {
  totalValue: number
  totalCostBasis: number
  totalGainLoss: number
  totalGainLossPct: number
  todaysGainLoss: number
  accountName: string
  accountNumber: string
  holdings: Holding[]
}

export interface StockQuote {
  symbol: string
  shortName: string
  longName: string
  regularMarketPrice: number
  regularMarketChange: number
  regularMarketChangePercent: number
  regularMarketDayHigh: number
  regularMarketDayLow: number
  regularMarketVolume: number
  regularMarketOpen: number
  regularMarketPreviousClose: number
  fiftyTwoWeekHigh: number
  fiftyTwoWeekLow: number
  marketCap: number
  currency: string
}

export interface FundamentalData {
  // Summary Profile
  longBusinessSummary: string
  sector: string
  industry: string
  fullTimeEmployees: number
  website: string
  country: string
  city: string

  // Key Statistics
  marketCap: number
  enterpriseValue: number
  trailingPE: number
  forwardPE: number
  pegRatio: number
  priceToBook: number
  priceToSales: number
  beta: number
  earningsQuarterlyGrowth: number
  trailingEps: number
  forwardEps: number
  bookValue: number
  sharesOutstanding: number
  floatShares: number
  heldPercentInsiders: number
  heldPercentInstitutions: number
  shortRatio: number
  fiftyTwoWeekHigh: number
  fiftyTwoWeekLow: number
  fiftyDayAverage: number
  twoHundredDayAverage: number
  dividendYield: number
  dividendRate: number
  payoutRatio: number
  exDividendDate: string
  fiftyTwoWeekChange: number

  // Financial Data
  totalRevenue: number
  revenueGrowth: number
  grossProfits: number
  grossMargins: number
  ebitdaMargins: number
  operatingMargins: number
  profitMargins: number
  freeCashflow: number
  operatingCashflow: number
  returnOnAssets: number
  returnOnEquity: number
  totalDebt: number
  totalCash: number
  debtToEquity: number
  currentRatio: number
  quickRatio: number
  revenuePerShare: number
  targetHighPrice: number
  targetLowPrice: number
  targetMeanPrice: number
  targetMedianPrice: number
  recommendationMean: number
  recommendationKey: string
  numberOfAnalystOpinions: number

  // Earnings
  earningsGrowth: number
}

export interface RecommendationTrend {
  period: string
  strongBuy: number
  buy: number
  hold: number
  sell: number
  strongSell: number
}

export interface HistoricalPrice {
  date: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface ResearchData {
  quote: StockQuote | null
  fundamentals: FundamentalData | null
  recommendations: RecommendationTrend[]
  historicalPrices: HistoricalPrice[]
  loading: boolean
  error: string | null
}

export type TimeRange = '1M' | '3M' | '6M' | '1Y' | '2Y' | '5Y'
export type SortField = 'symbol' | 'currentValue' | 'todaysGainLossPct' | 'totalGainLossPct' | 'percentOfAccount'
export type SortDirection = 'asc' | 'desc'

export interface WatchlistItem {
  symbol: string
  name: string
  added_at: string
}

export interface AICacheEntry {
  summary: AISummary | null
  fetchedAt: string | null
}

export interface AISummary {
  verdict: 'BUY_MORE' | 'INITIATE' | 'HOLD' | 'TRIM' | 'SELL'
  verdictLabel: string
  futureScore: number
  confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW'
  headline: string
  executiveSummary: string
  bullCase: { title: string; detail: string }[]
  bearCase: { title: string; detail: string }[]
  actionPlan: string
  keyMetrics: { metric: string; value: string; interpretation: string; signal: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' }[]
  catalysts: { event: string; impact: 'HIGH' | 'MEDIUM' | 'LOW'; timeframe: string }[]
  riskFactors: { risk: string; severity: 'HIGH' | 'MEDIUM' | 'LOW'; mitigation: string }[]
  valuationTake: string
  timeHorizon: 'SHORT_TERM' | 'MEDIUM_TERM' | 'LONG_TERM'
  priceTargets: { bear: number; base: number; bull: number; note: string }
  bottomLine: string
}

export interface CompanyProfile {
  officers: Array<{
    name: string
    title: string
    age?: number
    totalPay?: number
  }>
  auditRisk: number
  boardRisk: number
  compensationRisk: number
  shareHolderRightsRisk: number
  overallRisk: number
}

export interface NewsItem {
  uuid: string
  title: string
  publisher: string
  link: string
  publishedAt: string
  thumbnail?: string
  relatedTickers: string[]
}

export interface NewsSentiment {
  overallSentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'MIXED'
  sentimentScore: number
  confidence: 'HIGH' | 'MEDIUM' | 'LOW'
  summary: string
  keyThemes: string[]
  articleSentiments: Array<{
    title: string
    sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL'
    reasoning: string
  }>
}

export interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  content: string
  created_at: string
  streaming?: boolean
}

export interface DecisionChecklist {
  understandBusiness: boolean
  balanceSheetAcceptable: boolean
  valuationReasonable: boolean
  downsideUnderstood: boolean
  positionSizeAppropriate: boolean
}

export interface Decision {
  verdict: 'BUY' | 'HOLD' | 'WATCH' | 'SELL' | null
  targetPrice: number | null
  notes: string
  thesis: string
  whyNow: string
  keyTriggers: string
  disconfirmingEvidence: string
  targetAllocationPct: number | null
  addPrice: number | null
  trimPrice: number | null
  thesisBreakPrice: number | null
  reviewDate: string
  checklist: DecisionChecklist
  updatedAt: string
}
