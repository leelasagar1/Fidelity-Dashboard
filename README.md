# Fidelity Portfolio Dashboard

A full-stack personal investment dashboard for Fidelity portfolios — built with React, TypeScript, Express, and SQLite. Upload your Fidelity CSV export once and get deep fundamental research, AI-powered analysis, news sentiment, and a persistent watchlist for every holding.

![Tech Stack](https://img.shields.io/badge/React-18-blue) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue) ![Express](https://img.shields.io/badge/Express-5-green) ![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-orange)

---

## Features

### Portfolio
- Upload your Fidelity CSV export (drag & drop or click to browse)
- Portfolio persists in SQLite — no re-upload needed on page refresh
- Summary stats: total value, today's gain/loss, total return, cost basis
- Allocation donut chart and total return bar chart
- Sortable, searchable holdings table
- "Update CSV" button to refresh data without losing other saved state

### Research Page
Seven tabs for every stock — searchable by name or symbol, or click any holding to open it directly.

| Tab | What's inside |
|-----|---------------|
| **Overview** | Business summary, market data, analyst consensus, health scorecard (pass/warn/fail across 10 metrics), strengths & concerns, key executives + governance risk scores |
| **Financials** | Income statement, cash flow, balance sheet, returns & efficiency, EPS |
| **Valuation** | Valuation multiples, 52-week price range slider, recommendation trend chart |
| **Long-Term Outlook** | Rule-based scoring across Valuation, Growth, Profitability, Financial Health, Analyst Sentiment with catalysts and risks |
| **News** | Yahoo Finance articles with AI sentiment analysis (cached) |
| **AI Analysis** | GPT-4o-mini streaming analysis — verdict, future score, bull/bear case, key metrics, catalysts, risk factors, price targets. Results cached in SQLite; refresh on demand |
| **Decision** | Save your personal verdict (BUY / HOLD / WATCH / SELL), target price, and investment thesis notes |

### Watchlist
- Star any stock from the Research page to add it to your watchlist
- Dedicated Watchlist page with live prices and daily change for all watched stocks
- Add stocks directly from the Watchlist page search bar

### AI Chat Assistant
- Floating "Ask AI" button accessible from every page
- Expert financial analyst persona (equity research, valuation, portfolio strategy)
- Automatically aware of your portfolio holdings and the stock you're currently viewing
- Streaming responses with markdown rendering
- Conversation history persisted in SQLite

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Recharts |
| Backend | Node.js, Express 5 |
| Database | SQLite via `better-sqlite3` |
| AI | OpenRouter API → `openai/gpt-4o-mini` |
| Market Data | Yahoo Finance (`yahoo-finance2`) |
| Icons | Lucide React |

---

## Getting Started

### Prerequisites
- Node.js 18+
- An [OpenRouter](https://openrouter.ai) API key (free tier available)

### Installation

```bash
git clone https://github.com/leelasagar1/Fidelity-Dashboard.git
cd Fidelity-Dashboard
npm install
```

### Environment Setup

Create a `.env` file in the project root:

```env
OPENROUTER_API_KEY=sk-or-v1-your-key-here
```

### Run

```bash
npm run dev
```

This starts both the API server (port **3002**) and the Vite dev server (port **5173**) concurrently.

Open **http://localhost:5173** in your browser.

---

## How to Export Your Fidelity CSV

1. Log in to Fidelity → **Accounts & Trade → Portfolio**
2. Click the **Download** button near the top of your positions
3. Select **Positions** and download as CSV
4. Upload the file on the dashboard home page

---

## Project Structure

```
├── server.js              # Express API server
├── data/
│   └── portfolio.db       # SQLite database (auto-created, gitignored)
├── src/
│   ├── App.tsx            # Root component + portfolio persistence
│   ├── components/
│   │   ├── ChatAssistant.tsx   # Floating AI chat panel
│   │   ├── Header.tsx
│   │   ├── UploadCSV.tsx
│   │   ├── PortfolioSummary.tsx
│   │   ├── AllocationChart.tsx
│   │   └── HoldingsTable.tsx
│   ├── pages/
│   │   ├── Dashboard.tsx  # Portfolio overview
│   │   ├── Research.tsx   # Stock research (7 tabs)
│   │   └── Watchlist.tsx  # Watchlist page
│   ├── utils/
│   │   ├── financeApi.ts  # API client helpers
│   │   └── csvParser.ts   # Fidelity CSV parser
│   └── types.ts           # Shared TypeScript interfaces
└── .env.example           # Environment variable template
```

---

## Database Schema

| Table | Purpose |
|-------|---------|
| `portfolio` | Single-row portfolio JSON snapshot |
| `ai_cache` | Cached AI analysis per symbol |
| `news_sentiment_cache` | Cached news sentiment per symbol |
| `decisions` | User investment decisions per symbol |
| `watchlist` | Watchlisted symbols |
| `chat_messages` | AI chat conversation history |

---

## Disclaimer

This dashboard is for **personal research and informational purposes only**. Nothing here constitutes financial advice. Always do your own due diligence before making investment decisions.
