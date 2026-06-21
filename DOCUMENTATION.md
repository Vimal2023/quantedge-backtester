# QuantEdge Technical Documentation

This document outlines the technical architecture, module descriptions, and design decisions for the QuantEdge backtesting platform.

## 1. Module Descriptions

### Backend Modules (Python / FastAPI)

- **`main.py`**: The entry point for the FastAPI application. It defines the API routes (`/api/backtest`), handles CORS middleware, and validates incoming JSON payloads using Pydantic models (e.g., `BacktestRequest`).
- **`engine.py`**: The core Pandas-based backtesting engine. It is responsible for:
  - Fetching historical price and fundamental data from PostgreSQL.
  - Applying dynamic filters (e.g., Min/Max Market Cap, ROCE, PAT > 0).
  - Executing ranking logic (Highest ROE, Lowest PE, or Composite).
  - Applying position sizing rules (Equal, Market-Cap, or Metric-weighted).
  - Calculating daily compounded portfolio returns and drawdowns to prevent look-ahead bias.
- **`ingestion.py`**: The automated ETL pipeline. It fetches OHLCV data using `yfinance`, generates synchronized mock fundamental data, and utilizes SQLAlchemy chunking to seamlessly insert 70,000+ rows into the remote database.
- **`database.py` & `models.py`**: Handles the SQLAlchemy async engine, connection pooling to Neon DB, and defines the ORM schemas (`StockPrices`, `FundamentalData`).

### Frontend Modules (Next.js)

- **`app/page.tsx`**: The primary dashboard layout featuring a fixed sidebar for configuration and a scrollable main content area. Manages React state for form inputs and API responses.
- **Data Visualizations**: Utilizes Recharts to render the `ResponsiveContainer` for the Equity Curve and Drawdown line charts.
- **Export Utility**: Contains the client-side `Blob` logic to convert portfolio JSON logs into downloadable CSV files.

## 2. Detailed File Structure

\`\`\`text
quantedge/
├── backend/
│ ├── main.py # API Routing & Validation
│ ├── engine.py # Pandas Backtest Logic
│ ├── ingestion.py # DB Seeding Script
│ ├── database.py # SQLAlchemy Config
│ ├── models.py # DB Schema Definitions
│ ├── requirements.txt # Python Dependencies
│ └── .gitignore # Excludes venv & .env
├── frontend/
│ ├── src/app/
│ │ ├── page.tsx # Dashboard UI & State
│ │ ├── globals.css # Tailwind Directives
│ │ └── layout.tsx # Root HTML Layout
│ ├── package.json # Node Dependencies
│ ├── tailwind.config.js # Custom UI Theming
│ └── tsconfig.json # TypeScript Config
├── README.md # Quickstart & Setup Guide
└── DOCUMENTATION.md # Technical Deep Dive (This file)
\`\`\`

## 3. Core Assumptions & Trade-offs

- **Mock Fundamental Data**: Relying on free web-scraping for 100 stocks' fundamental data is highly unstable and prone to IP blocks. To ensure the backtest engine can be reliably evaluated, realistic mock fundamental data is generated and mapped to real stock symbols.
- **Survivorship Bias**: The stock universe consists of current Nifty 100 constituents. Delisted companies over the past 3 years are not included, which may introduce mild survivorship bias.
- **Execution & Slippage**: The engine assumes execution at the exact daily closing price with 100% liquidity, zero slippage, and zero brokerage fees.
- **Rebalancing Timing**: Rebalancing occurs on the first available trading day of the specified frequency period.

## 4. Optional Features Implemented (Bonus)

- **Standalone API via FastAPI**: The entire backtesting logic is decoupled from the UI and exposed as a robust RESTful POST endpoint (`/api/backtest`). This allows external integrations, programmatic backtesting, or even attaching a different frontend in the future.
- **Advanced Position Sizing**: Beyond standard equal-weighting, the engine successfully implements dynamic capital allocation based on changing market caps and fundamental metrics (ROCE).
