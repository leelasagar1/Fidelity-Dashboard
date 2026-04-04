import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import YahooFinance from 'yahoo-finance2'
import OpenAI from 'openai'
import Database from 'better-sqlite3'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// ─── Database Setup ───────────────────────────────────────────────────────────
const db = new Database(path.join(__dirname, 'data', 'portfolio.db'))
db.pragma('journal_mode = WAL')

db.exec(`
  CREATE TABLE IF NOT EXISTS watchlist (
    symbol     TEXT PRIMARY KEY,
    name       TEXT DEFAULT '',
    added_at   TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS ai_cache (
    symbol     TEXT PRIMARY KEY,
    data       TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS news_sentiment_cache (
    symbol     TEXT PRIMARY KEY,
    data       TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS decisions (
    symbol       TEXT PRIMARY KEY,
    verdict      TEXT,
    target_price REAL,
    notes        TEXT DEFAULT '',
    details      TEXT DEFAULT '{}',
    updated_at   TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS portfolio (
    id       INTEGER PRIMARY KEY CHECK (id = 1),
    data     TEXT NOT NULL,
    saved_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    role       TEXT NOT NULL,
    content    TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );
`)

function ensureColumn(table, column, ddl) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all()
  if (!columns.some(col => col.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`)
  }
}

ensureColumn('decisions', 'details', `details TEXT DEFAULT '{}'`)

// Migrate existing JSON decisions into SQLite (one-time)
import fs from 'fs'
const legacyDecisionsFile = path.join(__dirname, 'data', 'decisions.json')
if (fs.existsSync(legacyDecisionsFile)) {
  try {
    const legacy = JSON.parse(fs.readFileSync(legacyDecisionsFile, 'utf8'))
    const insert = db.prepare(`INSERT OR IGNORE INTO decisions (symbol, verdict, target_price, notes, updated_at) VALUES (?, ?, ?, ?, ?)`)
    const migrate = db.transaction(() => {
      for (const [symbol, d] of Object.entries(legacy)) {
        insert.run(symbol, d.verdict ?? null, d.targetPrice ?? null, d.notes ?? '', d.updatedAt ?? new Date().toISOString())
      }
    })
    migrate()
    fs.renameSync(legacyDecisionsFile, legacyDecisionsFile + '.migrated')
    console.log('  ✓  Migrated decisions from JSON to SQLite')
  } catch (e) {
    console.warn('  ⚠  Decision migration failed:', e.message)
  }
}

const app = express()
const PORT = 3002

app.use(cors())
app.use(express.json())

const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey'] })

// ─── Quote Summary ────────────────────────────────────────────────────────────
app.get('/api/quote-summary/:symbol', async (req, res) => {
  const { symbol } = req.params
  try {
    const [quoteSummary, recData] = await Promise.all([
      yahooFinance.quoteSummary(symbol, {
        modules: ['summaryProfile', 'financialData', 'defaultKeyStatistics', 'price', 'summaryDetail'],
      }),
      yahooFinance.quoteSummary(symbol, {
        modules: ['recommendationTrend'],
      }).catch(() => ({ recommendationTrend: null })),
    ])
    res.json({ ...quoteSummary, recommendationTrend: recData.recommendationTrend })
  } catch (err) {
    console.error(`[quote-summary] ${symbol}:`, err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── Historical Chart ─────────────────────────────────────────────────────────
app.get('/api/chart/:symbol', async (req, res) => {
  const { symbol } = req.params
  const range = req.query.range || '1y'
  const intervalMap = { '1mo': '1d', '3mo': '1d', '6mo': '1d', '1y': '1d', '2y': '1wk', '5y': '1wk' }
  const interval = intervalMap[range] || '1d'
  try {
    const result = await yahooFinance.chart(symbol, { period1: rangeToDate(range), interval })
    const prices = (result.quotes || [])
      .filter(q => q.close != null)
      .map(q => ({
        date: new Date(q.date).toISOString().split('T')[0],
        open: q.open ?? 0, high: q.high ?? 0, low: q.low ?? 0, close: q.close ?? 0, volume: q.volume ?? 0,
      }))
    res.json(prices)
  } catch (err) {
    console.error(`[chart] ${symbol}:`, err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── Stock Search ─────────────────────────────────────────────────────────────
app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim()
  if (!q) return res.json([])
  try {
    const result = await yahooFinance.search(q)
    const equities = (result.quotes || [])
      .filter(r => r.isYahooFinance && ['EQUITY', 'ETF', 'MUTUALFUND'].includes(r.quoteType))
      .slice(0, 8)
      .map(r => ({ symbol: r.symbol, name: r.longname || r.shortname || r.symbol, exchange: r.exchDisp || r.exchange, type: r.quoteType, sector: r.sector || '' }))
    res.json(equities)
  } catch {
    res.json([])
  }
})

// ─── Company Profile ──────────────────────────────────────────────────────────
app.get('/api/company-profile/:symbol', async (req, res) => {
  const { symbol } = req.params
  try {
    const data = await yahooFinance.quoteSummary(symbol, { modules: ['assetProfile'] })
    const profile = data.assetProfile ?? {}
    res.json({
      officers: (profile.companyOfficers ?? []).slice(0, 8).map(o => ({
        name: o.name ?? '', title: o.title ?? '', age: o.age ?? null,
        totalPay: o.totalPay?.raw ?? o.totalPay ?? null,
      })),
      auditRisk: profile.auditRisk ?? 0,
      boardRisk: profile.boardRisk ?? 0,
      compensationRisk: profile.compensationRisk ?? 0,
      shareHolderRightsRisk: profile.shareHolderRightsRisk ?? 0,
      overallRisk: profile.overallRisk ?? 0,
    })
  } catch (err) {
    console.error(`[company-profile] ${symbol}:`, err.message)
    res.status(500).json({ error: err.message })
  }
})

// ─── News ─────────────────────────────────────────────────────────────────────
app.get('/api/news/:symbol', async (req, res) => {
  const { symbol } = req.params
  try {
    const result = await yahooFinance.search(symbol, { newsCount: 20, quotesCount: 0 })
    const items = (result.news ?? []).map(n => ({
      uuid: n.uuid, title: n.title, publisher: n.publisher, link: n.link,
      publishedAt: new Date(n.providerPublishTime * 1000).toISOString(),
      thumbnail: n.thumbnail?.resolutions?.[0]?.url ?? null,
      relatedTickers: n.relatedTickers ?? [],
    }))
    res.json(items)
  } catch (err) {
    console.error(`[news] ${symbol}:`, err.message)
    res.json([])
  }
})

// ─── Portfolio persistence ────────────────────────────────────────────────────
app.get('/api/portfolio', (req, res) => {
  const row = db.prepare('SELECT data, saved_at FROM portfolio WHERE id = 1').get()
  if (!row) return res.json({ portfolio: null, savedAt: null })
  res.json({ portfolio: JSON.parse(row.data), savedAt: row.saved_at })
})

app.post('/api/portfolio', (req, res) => {
  const { portfolio } = req.body
  if (!portfolio) return res.status(400).json({ error: 'portfolio required' })
  const savedAt = new Date().toISOString()
  db.prepare('INSERT OR REPLACE INTO portfolio (id, data, saved_at) VALUES (1, ?, ?)').run(JSON.stringify(portfolio), savedAt)
  res.json({ ok: true, savedAt })
})

app.delete('/api/portfolio', (req, res) => {
  db.prepare('DELETE FROM portfolio WHERE id = 1').run()
  res.json({ ok: true })
})

// ─── Watchlist ────────────────────────────────────────────────────────────────
app.get('/api/watchlist', (req, res) => {
  const rows = db.prepare('SELECT symbol, name, added_at FROM watchlist ORDER BY added_at DESC').all()
  res.json(rows)
})

app.post('/api/watchlist', (req, res) => {
  const { symbol, name = '' } = req.body
  if (!symbol) return res.status(400).json({ error: 'symbol required' })
  db.prepare('INSERT OR REPLACE INTO watchlist (symbol, name) VALUES (?, ?)').run(symbol.toUpperCase(), name)
  res.json({ symbol: symbol.toUpperCase(), name, added_at: new Date().toISOString() })
})

app.delete('/api/watchlist/:symbol', (req, res) => {
  db.prepare('DELETE FROM watchlist WHERE symbol = ?').run(req.params.symbol.toUpperCase())
  res.json({ ok: true })
})

// ─── AI Cache ─────────────────────────────────────────────────────────────────
app.get('/api/ai-cache/:symbol', (req, res) => {
  const row = db.prepare('SELECT data, fetched_at FROM ai_cache WHERE symbol = ?').get(req.params.symbol.toUpperCase())
  if (!row) return res.json({ summary: null, fetchedAt: null })
  res.json({ summary: JSON.parse(row.data), fetchedAt: row.fetched_at })
})

// ─── AI Summary (streaming SSE + cache) ──────────────────────────────────────
app.post('/api/ai-summary', async (req, res) => {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) return res.status(400).json({ error: 'OPENROUTER_API_KEY not set in .env file.' })

  const { symbol, fundamentals, quote, holding } = req.body
  if (!symbol) return res.status(400).json({ error: 'symbol required' })

  const client = new OpenAI({
    apiKey,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: { 'HTTP-Referer': 'http://localhost:5173', 'X-Title': 'Portfolio Dashboard' },
  })

  const dataSnippet = {
    symbol, name: quote?.longName || quote?.shortName || symbol,
    price: quote?.regularMarketPrice, marketCap: fundamentals?.marketCap,
    sector: fundamentals?.sector, industry: fundamentals?.industry,
    trailingPE: fundamentals?.trailingPE, forwardPE: fundamentals?.forwardPE,
    pegRatio: fundamentals?.pegRatio, priceToBook: fundamentals?.priceToBook,
    priceToSales: fundamentals?.priceToSales, beta: fundamentals?.beta,
    revenueGrowth: fundamentals?.revenueGrowth, earningsGrowth: fundamentals?.earningsGrowth,
    profitMargins: fundamentals?.profitMargins, grossMargins: fundamentals?.grossMargins,
    operatingMargins: fundamentals?.operatingMargins, returnOnEquity: fundamentals?.returnOnEquity,
    returnOnAssets: fundamentals?.returnOnAssets, debtToEquity: fundamentals?.debtToEquity,
    currentRatio: fundamentals?.currentRatio, freeCashflow: fundamentals?.freeCashflow,
    totalRevenue: fundamentals?.totalRevenue, totalDebt: fundamentals?.totalDebt,
    totalCash: fundamentals?.totalCash, trailingEps: fundamentals?.trailingEps,
    forwardEps: fundamentals?.forwardEps, fiftyTwoWeekChange: fundamentals?.fiftyTwoWeekChange,
    dividendYield: fundamentals?.dividendYield, recommendationKey: fundamentals?.recommendationKey,
    recommendationMean: fundamentals?.recommendationMean, targetMeanPrice: fundamentals?.targetMeanPrice,
    targetHighPrice: fundamentals?.targetHighPrice, targetLowPrice: fundamentals?.targetLowPrice,
    numberOfAnalystOpinions: fundamentals?.numberOfAnalystOpinions,
    fiftyTwoWeekHigh: fundamentals?.fiftyTwoWeekHigh, fiftyTwoWeekLow: fundamentals?.fiftyTwoWeekLow,
    heldPercentInsiders: fundamentals?.heldPercentInsiders, heldPercentInstitutions: fundamentals?.heldPercentInstitutions,
    ...(holding ? { myPosition: { shares: holding.quantity, avgCost: holding.avgCostBasis, currentValue: holding.currentValue, totalReturn: holding.totalGainLossPct, percentOfPortfolio: holding.percentOfAccount } } : {}),
  }

  const prompt = `You are a senior equity research analyst at a top investment firm. A retail investor has asked for a comprehensive analysis of ${symbol}.

Here is the current fundamental and market data:
${JSON.stringify(dataSnippet, null, 2)}

${holding ? `The investor currently HOLDS this stock: ${holding.quantity} shares at avg cost $${holding.avgCostBasis.toFixed(2)}, current total return of ${holding.totalGainLossPct.toFixed(1)}%, representing ${holding.percentOfAccount.toFixed(1)}% of their portfolio.` : 'The investor does NOT currently hold this stock and is considering initiating a position.'}

Provide a thorough, honest, and actionable analysis. Return ONLY valid JSON with this exact structure (no markdown, no preamble, just the JSON object):

{
  "verdict": "BUY_MORE" | "INITIATE" | "HOLD" | "TRIM" | "SELL",
  "verdictLabel": string,
  "futureScore": number (1.0 to 10.0),
  "confidenceLevel": "HIGH" | "MEDIUM" | "LOW",
  "headline": string,
  "executiveSummary": string,
  "bullCase": [{ "title": string, "detail": string }],
  "bearCase": [{ "title": string, "detail": string }],
  "actionPlan": string,
  "keyMetrics": [{ "metric": string, "value": string, "interpretation": string, "signal": "POSITIVE" | "NEUTRAL" | "NEGATIVE" }],
  "catalysts": [{ "event": string, "impact": "HIGH" | "MEDIUM" | "LOW", "timeframe": string }],
  "riskFactors": [{ "risk": string, "severity": "HIGH" | "MEDIUM" | "LOW", "mitigation": string }],
  "valuationTake": string,
  "timeHorizon": "SHORT_TERM" | "MEDIUM_TERM" | "LONG_TERM",
  "priceTargets": { "bear": number, "base": number, "bull": number, "note": string },
  "bottomLine": string
}`

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()

  function send(payload) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`)
    if (typeof res.flush === 'function') res.flush()
  }

  try {
    const completion = await client.chat.completions.create({
      model: 'openai/gpt-4o-mini', max_tokens: 2500, stream: true,
      messages: [{ role: 'user', content: prompt }],
    })

    let full = ''
    for await (const chunk of completion) {
      const text = chunk.choices?.[0]?.delta?.content
      if (text) { full += text; send({ chunk: text }) }
    }

    // Save completed analysis to cache
    const jsonMatch = full.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const fetchedAt = new Date().toISOString()
      db.prepare('INSERT OR REPLACE INTO ai_cache (symbol, data, fetched_at) VALUES (?, ?, ?)')
        .run(symbol.toUpperCase(), jsonMatch[0], fetchedAt)
      send({ done: true, fetchedAt })
    } else {
      send({ done: true })
    }
    res.end()
  } catch (err) {
    console.error('[ai-summary]', err.message)
    send({ error: err.message })
    res.end()
  }
})

// ─── News Sentiment Cache ─────────────────────────────────────────────────────
app.get('/api/news-sentiment-cache/:symbol', (req, res) => {
  const row = db.prepare('SELECT data, fetched_at FROM news_sentiment_cache WHERE symbol = ?').get(req.params.symbol.toUpperCase())
  if (!row) return res.json({ sentiment: null, fetchedAt: null })
  res.json({ sentiment: JSON.parse(row.data), fetchedAt: row.fetched_at })
})

// ─── News Sentiment (SSE + cache) ─────────────────────────────────────────────
app.post('/api/news-sentiment', async (req, res) => {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) return res.status(400).json({ error: 'OPENROUTER_API_KEY not set.' })

  const { symbol, headlines } = req.body
  if (!symbol || !Array.isArray(headlines)) return res.status(400).json({ error: 'symbol and headlines required' })

  const client = new OpenAI({
    apiKey,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: { 'HTTP-Referer': 'http://localhost:5173', 'X-Title': 'Portfolio Dashboard' },
  })

  const prompt = `Analyze the sentiment of these news headlines for ${symbol}. Return ONLY valid JSON (no markdown):

Headlines:
${headlines.slice(0, 15).map((h, i) => `${i + 1}. ${h}`).join('\n')}

{
  "overallSentiment": "BULLISH" | "BEARISH" | "NEUTRAL" | "MIXED",
  "sentimentScore": number (-1.0 to 1.0),
  "confidence": "HIGH" | "MEDIUM" | "LOW",
  "summary": string,
  "keyThemes": [string],
  "articleSentiments": [{ "title": string, "sentiment": "POSITIVE" | "NEGATIVE" | "NEUTRAL", "reasoning": string }]
}`

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()

  function send(payload) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`)
    if (typeof res.flush === 'function') res.flush()
  }

  try {
    const completion = await client.chat.completions.create({
      model: 'openai/gpt-4o-mini', max_tokens: 1500, stream: true,
      messages: [{ role: 'user', content: prompt }],
    })
    let full = ''
    for await (const chunk of completion) {
      const text = chunk.choices?.[0]?.delta?.content
      if (text) { full += text; send({ chunk: text }) }
    }
    const jsonMatch = full.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const fetchedAt = new Date().toISOString()
      db.prepare('INSERT OR REPLACE INTO news_sentiment_cache (symbol, data, fetched_at) VALUES (?, ?, ?)')
        .run(symbol.toUpperCase(), jsonMatch[0], fetchedAt)
      send({ done: true, fetchedAt })
    } else {
      send({ done: true })
    }
    res.end()
  } catch (err) {
    console.error('[news-sentiment]', err.message)
    send({ error: err.message })
    res.end()
  }
})

// ─── Decisions ────────────────────────────────────────────────────────────────
app.get('/api/decision/:symbol', (req, res) => {
  const row = db.prepare('SELECT verdict, target_price, notes, updated_at FROM decisions WHERE symbol = ?').get(req.params.symbol.toUpperCase())
  if (!row) {
    return res.json({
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
    })
  }

  let details = {}
  try {
    const detailsRow = db.prepare('SELECT details FROM decisions WHERE symbol = ?').get(req.params.symbol.toUpperCase())
    details = detailsRow?.details ? JSON.parse(detailsRow.details) : {}
  } catch {
    details = {}
  }

  res.json({
    verdict: row.verdict,
    targetPrice: row.target_price,
    notes: row.notes,
    thesis: details.thesis ?? '',
    whyNow: details.whyNow ?? '',
    keyTriggers: details.keyTriggers ?? '',
    disconfirmingEvidence: details.disconfirmingEvidence ?? '',
    targetAllocationPct: details.targetAllocationPct ?? null,
    addPrice: details.addPrice ?? null,
    trimPrice: details.trimPrice ?? null,
    thesisBreakPrice: details.thesisBreakPrice ?? null,
    reviewDate: details.reviewDate ?? '',
    checklist: {
      understandBusiness: Boolean(details.checklist?.understandBusiness),
      balanceSheetAcceptable: Boolean(details.checklist?.balanceSheetAcceptable),
      valuationReasonable: Boolean(details.checklist?.valuationReasonable),
      downsideUnderstood: Boolean(details.checklist?.downsideUnderstood),
      positionSizeAppropriate: Boolean(details.checklist?.positionSizeAppropriate),
    },
    updatedAt: row.updated_at,
  })
})

app.post('/api/decision/:symbol', (req, res) => {
  const sym = req.params.symbol.toUpperCase()
  const {
    verdict,
    targetPrice,
    notes,
    thesis,
    whyNow,
    keyTriggers,
    disconfirmingEvidence,
    targetAllocationPct,
    addPrice,
    trimPrice,
    thesisBreakPrice,
    reviewDate,
    checklist,
  } = req.body
  const updatedAt = new Date().toISOString()
  const details = JSON.stringify({
    thesis: thesis ?? '',
    whyNow: whyNow ?? '',
    keyTriggers: keyTriggers ?? '',
    disconfirmingEvidence: disconfirmingEvidence ?? '',
    targetAllocationPct: targetAllocationPct ?? null,
    addPrice: addPrice ?? null,
    trimPrice: trimPrice ?? null,
    thesisBreakPrice: thesisBreakPrice ?? null,
    reviewDate: reviewDate ?? '',
    checklist: {
      understandBusiness: Boolean(checklist?.understandBusiness),
      balanceSheetAcceptable: Boolean(checklist?.balanceSheetAcceptable),
      valuationReasonable: Boolean(checklist?.valuationReasonable),
      downsideUnderstood: Boolean(checklist?.downsideUnderstood),
      positionSizeAppropriate: Boolean(checklist?.positionSizeAppropriate),
    },
  })

  db.prepare(`
    INSERT INTO decisions (symbol, verdict, target_price, notes, details, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(symbol) DO UPDATE SET
      verdict = excluded.verdict,
      target_price = excluded.target_price,
      notes = excluded.notes,
      details = excluded.details,
      updated_at = excluded.updated_at
  `).run(sym, verdict ?? null, targetPrice ?? null, notes ?? '', details, updatedAt)

  res.json({
    verdict: verdict ?? null,
    targetPrice: targetPrice ?? null,
    notes: notes ?? '',
    thesis: thesis ?? '',
    whyNow: whyNow ?? '',
    keyTriggers: keyTriggers ?? '',
    disconfirmingEvidence: disconfirmingEvidence ?? '',
    targetAllocationPct: targetAllocationPct ?? null,
    addPrice: addPrice ?? null,
    trimPrice: trimPrice ?? null,
    thesisBreakPrice: thesisBreakPrice ?? null,
    reviewDate: reviewDate ?? '',
    checklist: {
      understandBusiness: Boolean(checklist?.understandBusiness),
      balanceSheetAcceptable: Boolean(checklist?.balanceSheetAcceptable),
      valuationReasonable: Boolean(checklist?.valuationReasonable),
      downsideUnderstood: Boolean(checklist?.downsideUnderstood),
      positionSizeAppropriate: Boolean(checklist?.positionSizeAppropriate),
    },
    updatedAt,
  })
})

// ─── Chat Assistant ───────────────────────────────────────────────────────────
app.get('/api/chat/history', (req, res) => {
  const rows = db.prepare('SELECT id, role, content, created_at FROM chat_messages ORDER BY id ASC').all()
  res.json(rows)
})

app.delete('/api/chat/history', (req, res) => {
  db.prepare('DELETE FROM chat_messages').run()
  res.json({ ok: true })
})

app.post('/api/chat', async (req, res) => {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) return res.status(400).json({ error: 'OPENROUTER_API_KEY not set.' })

  const { message, portfolio, currentSymbol } = req.body
  if (!message?.trim()) return res.status(400).json({ error: 'message required' })

  // Build portfolio context snippet
  let portfolioContext = ''
  if (portfolio) {
    const topHoldings = (portfolio.holdings || [])
      .sort((a, b) => b.percentOfAccount - a.percentOfAccount)
      .slice(0, 10)
      .map(h => `  - ${h.symbol} (${h.percentOfAccount.toFixed(1)}% of portfolio, total return: ${h.totalGainLossPct >= 0 ? '+' : ''}${h.totalGainLossPct.toFixed(1)}%)`)
      .join('\n')
    portfolioContext = `
The investor's current portfolio (${portfolio.accountName || 'Fidelity'}):
- Total value: $${portfolio.totalValue?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
- Total return: ${portfolio.totalGainLoss >= 0 ? '+' : ''}$${Math.abs(portfolio.totalGainLoss || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} (${portfolio.totalGainLossPct >= 0 ? '+' : ''}${(portfolio.totalGainLossPct || 0).toFixed(2)}%)
- Top holdings by weight:\n${topHoldings}`
  }

  const currentStockContext = currentSymbol
    ? `\nThe investor is currently viewing: ${currentSymbol}`
    : ''

  const systemPrompt = `You are FinanceGPT, an expert financial analyst and investment advisor with 20+ years of experience at top investment banks and hedge funds. You have deep expertise in:

- Equity research and fundamental analysis (P/E, PEG, DCF, comparables, EV/EBITDA)
- Portfolio construction, diversification, and risk management
- Technical analysis and market microstructure
- Financial statement analysis (income statement, balance sheet, cash flow)
- Macroeconomics, monetary policy, and sector rotation
- Fixed income, ETFs, options, and alternative investments
- Tax-efficient investing (tax-loss harvesting, asset location, wash sales)
- Earnings analysis and guidance interpretation
- Valuation frameworks: growth vs. value, quality vs. momentum

Your communication style:
- Be direct, specific, and analytical — cite actual metrics and numbers
- Give honest assessments including risks and downsides
- Back every opinion with reasoning, not platitudes
- When discussing a stock, cover: valuation, growth trajectory, competitive moat, financial health, and risk
- Use structured formatting (headers, bullets) when it aids clarity
- Acknowledge what you don't know; suggest what to look for
- Tailor advice to this investor's specific situation when context is available
${portfolioContext}${currentStockContext}

Today's date: ${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`

  // Save user message
  const userRow = db.prepare('INSERT INTO chat_messages (role, content) VALUES (?, ?)').run('user', message.trim())

  // Fetch last 20 messages for conversational context (excluding the one just saved)
  const history = db.prepare('SELECT role, content FROM chat_messages WHERE id < ? ORDER BY id DESC LIMIT 20').all(userRow.lastInsertRowid)
  history.reverse()

  const messages = [
    ...history.map(m => ({ role: m.role, content: m.content })),
    { role: 'user', content: message.trim() },
  ]

  const client = new OpenAI({
    apiKey,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: { 'HTTP-Referer': 'http://localhost:5173', 'X-Title': 'Portfolio Dashboard' },
  })

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()

  function send(payload) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`)
    if (typeof res.flush === 'function') res.flush()
  }

  try {
    const completion = await client.chat.completions.create({
      model: 'openai/gpt-4o-mini',
      max_tokens: 1500,
      stream: true,
      messages: [{ role: 'system', content: systemPrompt }, ...messages],
    })

    let full = ''
    for await (const chunk of completion) {
      const text = chunk.choices?.[0]?.delta?.content
      if (text) { full += text; send({ chunk: text }) }
    }

    // Save assistant reply
    const assistantRow = db.prepare('INSERT INTO chat_messages (role, content) VALUES (?, ?)').run('assistant', full)
    send({ done: true, id: assistantRow.lastInsertRowid, userMsgId: userRow.lastInsertRowid })
    res.end()
  } catch (err) {
    console.error('[chat]', err.message)
    send({ error: err.message })
    res.end()
  }
})

// ─── Helpers ──────────────────────────────────────────────────────────────────
function rangeToDate(range) {
  const now = new Date()
  const map = { '1mo': 30, '3mo': 90, '6mo': 180, '1y': 365, '2y': 730, '5y': 1825 }
  const days = map[range] || 365
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
}

app.listen(PORT, () => {
  console.log(`  Finance API server → http://localhost:${PORT}`)
  if (!process.env.OPENROUTER_API_KEY) {
    console.log(`  ⚠  OPENROUTER_API_KEY not set — AI analysis will be disabled`)
  } else {
    console.log(`  ✓  OpenRouter AI analysis ready`)
  }
  console.log(`  ✓  SQLite DB initialized`)
})
