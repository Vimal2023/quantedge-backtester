import numpy as np
import pandas as pd
import yfinance as yf
from datetime import datetime
from sqlalchemy import select

from database import AsyncSessionLocal
from models import StockData, FundamentalData

class BacktestEngine:
    def __init__(self, start_date, end_date, initial_capital: float, portfolio_size: int, rebalance_frequency: str, position_sizing: str = 'equal', min_market_cap: float = 0.0, max_market_cap: float = 10000000.0, min_roce: float = 0.0, ranking_logic: str = 'composite'):
        """
        Initializes the backtesting engine.
        """
        self.start_date = start_date
        self.end_date = end_date
        self.initial_capital = float(initial_capital)
        self.portfolio_size = int(portfolio_size)
        self.rebalance_frequency = rebalance_frequency.lower()
        self.position_sizing = position_sizing.lower()
        self.min_market_cap = float(min_market_cap)
        self.max_market_cap = float(max_market_cap)
        self.min_roce = float(min_roce)
        self.ranking_logic = ranking_logic.lower()

    async def run(self):
        """
        Executes the backtest.
        """
        async with AsyncSessionLocal() as session:
            # Fetch price data
            price_query = select(StockData).where(
                StockData.date >= self.start_date,
                StockData.date <= self.end_date
            )
            price_result = await session.execute(price_query)
            prices = price_result.scalars().all()
            
            # Fetch fundamental data
            fund_query = select(FundamentalData).where(
                FundamentalData.date >= self.start_date,
                FundamentalData.date <= self.end_date
            )
            fund_result = await session.execute(fund_query)
            fundamentals = fund_result.scalars().all()

        if not prices or not fundamentals:
            return {"error": "Insufficient data to run backtest for the selected dates."}

        # Convert to DataFrames for vectorized processing
        df_prices = pd.DataFrame([{
            'ticker': p.ticker,
            'date': pd.to_datetime(p.date),
            'close': p.close
        } for p in prices])

        df_fund = pd.DataFrame([{
            'ticker': f.ticker,
            'date': pd.to_datetime(f.date),
            'market_cap': float(f.market_cap) if f.market_cap else 0.0,
            'pat': float(f.pat) if f.pat else 0.0,
            'roe': float(f.roe) if f.roe else 0.0,
            'roce': float(f.roce) if f.roce else 0.0,
            'pe_ratio': float(f.pe_ratio) if f.pe_ratio else float('inf')
        } for f in fundamentals])

        # 1. Apply Filtering: PAT > 0, Market Cap within range, ROCE >= min_roce
        df_fund = df_fund[(df_fund['pat'] > 0) & (df_fund['market_cap'] >= self.min_market_cap) & (df_fund['market_cap'] <= self.max_market_cap) & (df_fund['roce'] >= self.min_roce)].copy()

        # 2. Dynamic Ranking
        if self.ranking_logic == 'highest_roe':
            df_fund['combined_rank'] = df_fund.groupby('date')['roe'].rank(ascending=False, method='min')
        elif self.ranking_logic == 'lowest_pe':
            df_fund['combined_rank'] = df_fund.groupby('date')['pe_ratio'].rank(ascending=True, method='min')
        else: # composite
            df_fund['roe_rank'] = df_fund.groupby('date')['roe'].rank(ascending=False, method='min')
            df_fund['pe_rank'] = df_fund.groupby('date')['pe_ratio'].rank(ascending=True, method='min')
            df_fund['combined_rank'] = df_fund['roe_rank'] + df_fund['pe_rank']

        # Pivot prices for O(1) daily lookups: index=date, columns=ticker
        prices_pivot = df_prices.pivot(index='date', columns='ticker', values='close').ffill()
        all_trading_dates = sorted(df_prices['date'].unique())
        
        if not all_trading_dates:
            return {"error": "No trading dates found in the selected range."}

        # Sort fundamentals chronologically
        df_fund = df_fund.sort_values('date')

        # Backtest state variables
        cash = self.initial_capital
        current_holdings = {}  # Format: {ticker: shares}
        equity_curve = []
        portfolio_logs = []
        
        # Trigger first rebalance on the first trading day
        next_rebalance_date = all_trading_dates[0]

        # 3. Simulate timeline
        for current_date in all_trading_dates:
            
            # Rebalance Logic
            if current_date >= next_rebalance_date:
                # Get the most recent fundamental data available on or before today
                available_funds = df_fund[df_fund['date'] <= current_date]
                
                if not available_funds.empty:
                    latest_fund_date = available_funds['date'].max()
                    current_funds = available_funds[available_funds['date'] == latest_fund_date]
                    
                    # Sort by combined rank and select top `portfolio_size`
                    current_funds = current_funds.sort_values('combined_rank')
                    top_stocks = current_funds.head(self.portfolio_size)['ticker'].tolist()
                    
                    day_prices = prices_pivot.loc[current_date]
                    valid_stocks = [t for t in top_stocks if t in day_prices.index and pd.notna(day_prices[t])]
                    
                    if valid_stocks:
                        # Liquidate current portfolio to calculate total capital
                        total_value = cash
                        for ticker, shares in current_holdings.items():
                            if ticker in day_prices.index and pd.notna(day_prices[ticker]):
                                total_value += shares * day_prices[ticker]
                            else:
                                # Fallback to last known price
                                prev_price = prices_pivot.loc[:current_date, ticker].iloc[-1] if not prices_pivot.loc[:current_date, ticker].empty else 0.0
                                total_value += shares * prev_price
                        
                        cash = total_value
                        current_holdings = {}
                        
                        # Fetch the funds data for the valid stocks to calculate weights
                        valid_funds = current_funds[current_funds['ticker'].isin(valid_stocks)]
                        
                        if self.position_sizing == 'market_cap':
                            total_mc = valid_funds['market_cap'].sum()
                            weights = {row['ticker']: (row['market_cap'] / total_mc if total_mc > 0 else 1.0 / len(valid_stocks)) for _, row in valid_funds.iterrows()}
                        elif self.position_sizing in ['metric', 'metric_weighted']:
                            roce_clipped = valid_funds['roce'].clip(lower=0)
                            total_roce = roce_clipped.sum()
                            if total_roce > 0:
                                weights = {t: r / total_roce for t, r in zip(valid_funds['ticker'], roce_clipped)}
                            else:
                                weights = {t: 1.0 / len(valid_stocks) for t in valid_stocks}
                        else:
                            weights = {t: 1.0 / len(valid_stocks) for t in valid_stocks}
                        
                        cash_to_invest = cash
                        cash = 0.0
                        log_holdings = []
                        
                        for ticker in valid_stocks:
                            weight = weights.get(ticker, 1.0 / len(valid_stocks))
                            allocation = cash_to_invest * weight
                            price = day_prices[ticker]
                            shares = allocation / price
                            current_holdings[ticker] = shares
                            log_holdings.append({"ticker": ticker, "weight": round(weight, 4)})
                        
                        portfolio_logs.append({
                            "date": current_date.date().isoformat(),
                            "holdings": log_holdings
                        })
                            
                # Schedule next rebalance
                if self.rebalance_frequency == 'monthly':
                    next_rebalance_date = current_date + pd.offsets.MonthEnd(1)
                elif self.rebalance_frequency == 'quarterly':
                    next_rebalance_date = current_date + pd.offsets.QuarterEnd(1)
                else:
                    # Default: end of dataset if unknown frequency
                    next_rebalance_date = pd.Timestamp.max

            # Daily Mark-to-Market Evaluation
            day_prices = prices_pivot.loc[current_date]
            daily_portfolio_value = cash
            for ticker, shares in current_holdings.items():
                if ticker in day_prices.index and pd.notna(day_prices[ticker]):
                    daily_portfolio_value += shares * day_prices[ticker]
                else:
                    # Fallback to last known price if missing on this specific day
                    prev_price = prices_pivot.loc[:current_date, ticker].iloc[-1] if not prices_pivot.loc[:current_date, ticker].empty else 0.0
                    daily_portfolio_value += shares * prev_price
                    
            equity_curve.append({
                "date": current_date.date().isoformat(),
                "value": round(daily_portfolio_value, 2)
            })

        # 4. Calculate Performance Metrics
        df_equity = pd.DataFrame(equity_curve)
        if df_equity.empty:
            return {"error": "Failed to generate equity curve."}

        df_equity.set_index('date', inplace=True)
        df_equity['return'] = df_equity['value'].pct_change().fillna(0)
        
        total_days = (all_trading_dates[-1] - all_trading_dates[0]).days
        final_value = float(df_equity['value'].iloc[-1])
        
        # CAGR calculation
        cagr = 0.0
        if total_days > 0:
            cagr = ((final_value / self.initial_capital) ** (365.25 / total_days)) - 1
            
        # Sharpe Ratio (Assuming 5% annual risk-free rate)
        risk_free_rate = 0.05
        daily_rf = (1 + risk_free_rate) ** (1/252) - 1
        excess_returns = df_equity['return'] - daily_rf
        
        sharpe_ratio = 0.0
        if excess_returns.std() > 0:
            sharpe_ratio = np.sqrt(252) * (excess_returns.mean() / excess_returns.std())

        # Maximum Drawdown calculation
        roll_max = df_equity['value'].cummax()
        drawdown = df_equity['value'] / roll_max - 1.0
        max_drawdown = float(drawdown.min())
        
        drawdown_curve = [{"date": pd.to_datetime(idx).date().isoformat(), "value": round(val * 100, 2)} for idx, val in drawdown.items()]

        # Point to point return calculation for all valid traded stocks over backtest period
        valid_tickers = [c for c in prices_pivot.columns if not prices_pivot[c].isna().all()]
        stock_returns = []
        for ticker in valid_tickers:
            series = prices_pivot[ticker].dropna()
            if len(series) > 0:
                ret = (series.iloc[-1] / series.iloc[0] - 1) * 100
                stock_returns.append({"ticker": ticker, "return": ret})
        
        stock_returns.sort(key=lambda x: x["return"], reverse=True)
        top_winners_raw = stock_returns[:3]
        top_losers_raw = stock_returns[-3:] if len(stock_returns) >= 3 else stock_returns[::-1]
        
        top_winners = [{"ticker": item["ticker"], "return": round(item["return"], 2), "return_pct": round(item["return"], 2)} for item in top_winners_raw]
        top_losers = [{"ticker": item["ticker"], "return": round(item["return"], 2), "return_pct": round(item["return"], 2)} for item in top_losers_raw[::-1]]

        # Benchmark calculation
        benchmark_curve = []
        benchmark_cagr = 0.0
        try:
            # Add a small buffer to start_date to ensure we get the first day
            bench_start = pd.to_datetime(self.start_date) - pd.Timedelta(days=5)
            benchmark_df = yf.download('^NSEI', start=bench_start, end=pd.to_datetime(self.end_date) + pd.Timedelta(days=1), progress=False)
            if not benchmark_df.empty:
                if isinstance(benchmark_df.columns, pd.MultiIndex):
                    benchmark_df.columns = benchmark_df.columns.get_level_values(0)
                
                # Forward fill missing days
                benchmark_df = benchmark_df['Close'].ffill().dropna()
                benchmark_df.index = benchmark_df.index.strftime('%Y-%m-%d')
                
                aligned_benchmark = benchmark_df.reindex(df_equity.index, method='ffill').dropna()
                
                if len(aligned_benchmark) > 0:
                    start_price = float(aligned_benchmark.iloc[0])
                    for idx, val in aligned_benchmark.items():
                        scaled_val = self.initial_capital * (float(val) / start_price)
                        benchmark_curve.append({
                            "date": idx,
                            "value": round(scaled_val, 2)
                        })
                    
                    bench_final = benchmark_curve[-1]['value']
                    if total_days > 0:
                        benchmark_cagr = ((bench_final / self.initial_capital) ** (365.25 / total_days)) - 1
        except Exception as e:
            print(f"Failed to fetch benchmark: {e}")

        return {
            "equity_curve": equity_curve,
            "benchmark_curve": benchmark_curve,
            "drawdown_curve": drawdown_curve,
            "top_winners": top_winners,
            "top_losers": top_losers,
            "top_winners_losers": top_winners + top_losers,
            "portfolio_logs": portfolio_logs,
            "metrics": {
                "cagr": round(cagr * 100, 2),  # Percentage
                "benchmark_cagr": round(benchmark_cagr * 100, 2), # Percentage
                "sharpe_ratio": round(sharpe_ratio, 2),
                "max_drawdown": round(max_drawdown * 100, 2), # Percentage
                "final_value": round(final_value, 2)
            }
        }
