import Papa from 'papaparse'
import type { Holding, PortfolioSummary } from '../types'

function cleanNumber(val: string | undefined | null): number {
  if (val == null || val === '' || val === '--' || val === 'N/A') return 0
  // Remove $, +, commas, spaces, and % signs
  const cleaned = String(val).replace(/[$,+%\s]/g, '').trim()
  const num = parseFloat(cleaned)
  return isNaN(num) ? 0 : num
}

function cleanSymbol(val: string): string {
  return val.replace(/"/g, '').trim()
}

export function parseFidelityCSV(csvText: string): PortfolioSummary {
  const lines = csvText.split('\n').map(l => l.trim()).filter(Boolean)

  let accountName = 'My Portfolio'
  let accountNumber = ''

  // Try to extract account info from the header lines
  for (let i = 0; i < Math.min(10, lines.length); i++) {
    const line = lines[i]
    if (line.includes('Account Name') || line.includes('Account Number')) {
      const parts = line.split(',').map(p => p.replace(/"/g, '').trim())
      if (parts.length >= 2 && parts[1]) accountName = parts[1]
      if (parts.length >= 3 && parts[2]) accountNumber = parts[2]
    }
  }

  // Find the header row (contains "Symbol")
  let headerIndex = -1
  for (let i = 0; i < lines.length; i++) {
    const upper = lines[i].toUpperCase()
    if (upper.includes('"SYMBOL"') || upper.startsWith('SYMBOL,') || upper.startsWith('"SYMBOL",')) {
      headerIndex = i
      break
    }
  }

  if (headerIndex === -1) {
    // Try a more lenient search
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes('symbol') && lines[i].toLowerCase().includes('description')) {
        headerIndex = i
        break
      }
    }
  }

  if (headerIndex === -1) {
    throw new Error('Could not find the data header row. Make sure this is a valid Fidelity portfolio export.')
  }

  // Parse the CSV from the header row onwards
  const relevantCsv = lines.slice(headerIndex).join('\n')

  const result = Papa.parse<string[]>(relevantCsv, {
    skipEmptyLines: true,
  })

  if (!result.data || result.data.length < 2) {
    throw new Error('No holdings data found in the CSV file.')
  }

  const headers = result.data[0].map((h: string) => h.replace(/"/g, '').trim().toLowerCase())

  // Map column names to indices (handle slight variations in Fidelity export format)
  const col = (names: string[]): number => {
    for (const name of names) {
      const idx = headers.findIndex(h => h.includes(name.toLowerCase()))
      if (idx !== -1) return idx
    }
    return -1
  }

  const colSymbol = col(['symbol'])
  const colDesc = col(['description', 'name'])
  const colQty = col(['quantity', 'shares'])
  const colLastPrice = col(['last price'])
  const colLastChange = col(['last price change', 'price change'])
  const colCurrentValue = col(['current value', 'market value'])
  const colTodayDollar = col(["today's gain/loss dollar", 'daily gain'])
  const colTodayPct = col(["today's gain/loss percent", 'daily gain %'])
  const colTotalDollar = col(['total gain/loss dollar', 'total gain'])
  const colTotalPct = col(['total gain/loss percent', 'total gain %'])
  const colPctAccount = col(['percent of account', '% of account'])
  const colCostBasis = col(['cost basis total', 'cost basis'])
  const colAvgCost = col(['average cost basis', 'avg cost'])
  const colType = col(['type'])

  const holdings: Holding[] = []

  for (let i = 1; i < result.data.length; i++) {
    const row = result.data[i].map((v: string) => v.replace(/"/g, '').trim())

    // Skip footer rows and empty rows
    const firstCol = row[0]?.toLowerCase() || ''
    if (
      firstCol === '' ||
      firstCol.includes('total') ||
      firstCol.includes('pending') ||
      firstCol.includes('cash') ||
      firstCol.includes('core') ||
      firstCol.includes('fidelity government') ||
      firstCol === '--' ||
      row.every(v => v === '' || v === '--')
    ) {
      continue
    }

    const symbol = colSymbol !== -1 ? cleanSymbol(row[colSymbol] || '') : ''
    if (!symbol || symbol === '--' || symbol.length === 0) continue

    // Skip money market / cash equivalent rows (optional: user can see these)
    // We keep them since they are real positions

    const holding: Holding = {
      symbol,
      description: colDesc !== -1 ? (row[colDesc] || symbol) : symbol,
      quantity: cleanNumber(colQty !== -1 ? row[colQty] : undefined),
      lastPrice: cleanNumber(colLastPrice !== -1 ? row[colLastPrice] : undefined),
      lastPriceChange: cleanNumber(colLastChange !== -1 ? row[colLastChange] : undefined),
      currentValue: cleanNumber(colCurrentValue !== -1 ? row[colCurrentValue] : undefined),
      todaysGainLoss: cleanNumber(colTodayDollar !== -1 ? row[colTodayDollar] : undefined),
      todaysGainLossPct: cleanNumber(colTodayPct !== -1 ? row[colTodayPct] : undefined),
      totalGainLoss: cleanNumber(colTotalDollar !== -1 ? row[colTotalDollar] : undefined),
      totalGainLossPct: cleanNumber(colTotalPct !== -1 ? row[colTotalPct] : undefined),
      percentOfAccount: cleanNumber(colPctAccount !== -1 ? row[colPctAccount] : undefined),
      costBasis: cleanNumber(colCostBasis !== -1 ? row[colCostBasis] : undefined),
      avgCostBasis: cleanNumber(colAvgCost !== -1 ? row[colAvgCost] : undefined),
      type: colType !== -1 ? (row[colType] || 'Cash') : 'Cash',
    }

    holdings.push(holding)
  }

  if (holdings.length === 0) {
    throw new Error('No valid holdings found. Please check the CSV format.')
  }

  const totalValue = holdings.reduce((s, h) => s + h.currentValue, 0)
  const totalCostBasis = holdings.reduce((s, h) => s + h.costBasis, 0)
  const totalGainLoss = holdings.reduce((s, h) => s + h.totalGainLoss, 0)
  const totalGainLossPct = totalCostBasis > 0 ? (totalGainLoss / totalCostBasis) * 100 : 0
  const todaysGainLoss = holdings.reduce((s, h) => s + h.todaysGainLoss, 0)

  return {
    totalValue,
    totalCostBasis,
    totalGainLoss,
    totalGainLossPct,
    todaysGainLoss,
    accountName,
    accountNumber,
    holdings,
  }
}
