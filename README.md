# QuantEdge: Equity Backtesting Platform

## 1. Project Overview & Objective

**QuantEdge** is an end-to-end Equity Backtesting Platform designed to simulate, analyze, and visualize quantitative trading strategies. The platform fetches 3 years of historical market data for 100 top Nifty/Next50 stocks, stores it robustly in a PostgreSQL database, processes custom fundamental trading strategies via a highly optimized Pandas-based FastAPI engine, and visualizes the backtest results on a sleek, edge-to-edge Next.js dashboard. 

The objective of this project is to provide a production-grade environment where quantitative analysts and traders can rigorously test parameter-driven equity allocation strategies, avoiding look-ahead bias and gaining actionable insights into portfolio growth, drawdowns, and turnover.

---

## 2. System Workflow & Architecture

The system is separated into a robust data pipeline, a high-performance backend processing engine, and an interactive frontend interface.

### Data Collection & Ingestion Pipeline
1. **Historical Price Data:** We leverage `yfinance` to automatically fetch 3 years of daily OHLCV (Open, High, Low, Close, Volume) data for our 100-stock universe.
2. **Fundamental Metrics:** Realistic mock fundamental data (Market Cap, ROE, ROCE, PAT, P/E) is procedurally generated on a quarterly basis.
3. **Robust Storage:** The ingested data (often exceeding 75,000+ rows) is seamlessly inserted in chunks into a Neon PostgreSQL database using asynchronous SQLAlchemy queries (`asyncpg`), ensuring we never drop connections or hit memory limits.

### Backend Engine & Processing
The core backend relies on FastAPI for RESTful routing and Pandas for vectorized data manipulation.
1. **Dynamic Filtering:** The `BacktestEngine` queries the requested date ranges and immediately applies exclusionary filters (e.g., `PAT > 0`, strict Minimum Market Cap, and Minimum ROCE constraints).
2. **Dynamic Ranking:** Surviving stocks are ranked cross-sectionally on each rebalance date. Ranking options include absolute Highest ROE, absolute Lowest P/E, or a Composite Rank.
3. **Position Sizing:** After the Top N stocks are selected, capital is dynamically allocated based on user preference: Equal-weighted (1/N), Market-Cap proportional, or Metric-weighted (proportional to ROCE).
4. **Daily Compounding (Mark-to-Market):** The portfolio is forward-filled and marked to market daily against the closing prices. No look-ahead bias is permitted; trades only execute using data known as of the rebalance date.

### Frontend Delivery
The Next.js React frontend communicates with the FastAPI layer to submit the user's custom backtest parameters. Upon completion, the API returns a comprehensive JSON payload containing timeline vectors and metrics. Next.js dynamically renders Equity Curves and Drawdown Charts using `recharts`, along with perfectly styled edge-to-edge data tables leveraging Tailwind CSS.

---

## 3. Core Features Supported

QuantEdge offers extensive parameterization to test various market hypotheses:

- **Configurable Backtest Parameters:** Timeframe selection (`Start Date` & `End Date`), `Initial Capital`, and target `Portfolio Size` (Top N Stocks).
- **Position Sizing Models:** 
  - `Equal-weighted`: Capital distributed equally.
  - `Market-cap weighted`: Capital distributed proportionally to company size.
  - `Metric-weighted`: Capital distributed proportionally to ROCE performance.
- **Dynamic Filtering Engine:** Exclude companies based on absolute metrics:
  - Minimum Market Cap constraints.
  - Minimum ROCE (%) constraints.
  - Automatic filtering of loss-making companies (`PAT > 0`).
- **Custom Ranking Systems:** 
  - `Highest ROE`: Quality investing.
  - `Lowest PE`: Value investing.
  - `Composite`: A blended ranking of Quality and Value.
- **Comprehensive Outputs:** 
  - **Metrics Dashboard:** CAGR, Sharpe Ratio, Max Drawdown, Final Portfolio Value.
  - **Visualizations:** Interactive Equity Curve and Drawdown Chart.
  - **Analytics Tables:** Top Winners & Losers (point-to-point return), and detailed Portfolio Logs per rebalance event.
  - **Data Portability:** One-click CSV Export functionality for both Equity Curves and Portfolio Logs.

---

## 4. Comprehensive Directory Structure

```text
equity-backtest-platform/
├── backend/
│   ├── main.py           # FastAPI application entry point; defines API routes and Pydantic models.
│   ├── engine.py         # The core Pandas-based BacktestEngine; handles logic, ranking, and sizing.
│   ├── ingestion.py      # Data pipeline script; fetches yfinance prices, generates fundamentals, seeds DB.
│   ├── database.py       # SQLAlchemy asynchronous database connection and session management.
│   ├── models.py         # SQLAlchemy ORM models (StockData, FundamentalData).
│   └── requirements.txt  # Python dependencies.
│
├── frontend/
│   ├── src/app/
│   │   ├── layout.tsx    # Next.js global layout wrapper.
│   │   ├── page.tsx      # Main dashboard view containing charts, forms, and tables.
│   │   └── globals.css   # Global Tailwind CSS definitions.
│   ├── src/lib/
│   │   └── api.ts        # Axios API client definition and TypeScript interfaces.
│   ├── package.json      # Node.js dependencies and run scripts.
│   └── tailwind.config.ts# Tailwind CSS configuration.
│
└── README.md             # Project documentation.
```

---

## 5. Step-by-Step Setup Instructions

### Backend Setup

1. **Create and Activate a Virtual Environment:**
   ```bash
   cd backend
   python -m venv venv
   
   # Windows:
   .\venv\Scripts\activate
   # macOS/Linux:
   source venv/bin/activate
   ```

2. **Install Python Dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Configure the Database:**
   Create a `.env` file in the `backend` directory and insert your PostgreSQL connection string:
   ```env
   DATABASE_URL="postgresql+asyncpg://<username>:<password>@<host>/<dbname>?sslmode=require"
   ```

4. **Seed the Database:**
   Fetch historical OHLCV data for 100 stocks and generate fundamentals.
   ```bash
   python ingestion.py
   ```

5. **Start the FastAPI Server:**
   ```bash
   uvicorn main:app --reload
   ```
   *The backend will be available at `http://localhost:8000`.*

### Frontend Setup

1. **Install Node Dependencies:**
   Open a new terminal session.
   ```bash
   cd frontend
   npm install
   ```

2. **Start the Next.js Development Server:**
   ```bash
   npm run dev
   ```
   *The frontend will be available at `http://localhost:3000`.*

---

## 6. Database Schema Design

The platform relies on a normalized relational PostgreSQL schema utilizing highly efficient data types.

- **`StockData` Table:**
  - `id` (Integer, Primary Key)
  - `ticker` (String, Indexed)
  - `date` (Date, Indexed)
  - `open`, `high`, `low`, `close` (Float)
  - `volume` (BigInteger)

- **`FundamentalData` Table:**
  - `id` (Integer, Primary Key)
  - `ticker` (String, Indexed)
  - `date` (Date, Indexed)
  - `market_cap`, `pat`, `roe`, `roce`, `pe_ratio` (Float)

**Indexing Strategy:** Composite querying requires heavy cross-referencing between `ticker` and `date`. Both columns on both tables are indexed to ensure our complex SQLAlchemy `select` boundaries execute rapidly.

---

## 7. Assumptions & Trade-offs

- **Mock Fundamental Data:** The implementation relies on procedurally generated quarterly fundamental data. This ensures the API logic can be thoroughly tested for edge-case ranking without hitting rate limits or suffering connection issues inherent to free fundamental web scrapers.
- **Survivorship Bias:** The data universe comprises the *current* constituents of the Nifty 100 index. Simulating history on today's winners introduces a slight survivorship bias as companies that were delisted over the last 3 years are not tracked.
- **Slippage and Execution:** The engine assumes that portfolio rebalancing can be executed precisely at the closing price of the rebalance date with zero slippage or transaction costs.
