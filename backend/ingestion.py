import asyncio
import random
from datetime import datetime, timedelta

import pandas as pd
import yfinance as yf
from sqlalchemy import insert

from database import AsyncSessionLocal, Base, engine
from models import FundamentalData, StockData

# 100 Popular Indian Stocks (Nifty/Next50 constituents)
TICKERS = ['RELIANCE.NS', 'TCS.NS', 'HDFCBANK.NS', 'INFY.NS', 'ICICIBANK.NS', 'HINDUNILVR.NS', 'ITC.NS', 'SBIN.NS', 'BHARTIARTL.NS', 'KOTAKBANK.NS', 'LT.NS', 'BAJFINANCE.NS', 'ASIANPAINT.NS', 'AXISBANK.NS', 'HCLTECH.NS', 'MARUTI.NS', 'TITAN.NS', 'SUNPHARMA.NS', 'WIPRO.NS', 'ULTRACEMCO.NS', 'TATAMOTORS.NS', 'NTPC.NS', 'NESTLEIND.NS', 'POWERGRID.NS', 'M&M.NS', 'ADANIENT.NS', 'TATASTEEL.NS', 'JSWSTEEL.NS', 'COALINDIA.NS', 'HDFCLIFE.NS', 'ONGC.NS', 'HINDALCO.NS', 'TATACONSUM.NS', 'GRASIM.NS', 'BAJAJFINSV.NS', 'BRITANNIA.NS', 'EICHERMOT.NS', 'INDUSINDBK.NS', 'DRREDDY.NS', 'DIVISLAB.NS', 'APOLLOHOSP.NS', 'CIPLA.NS', 'TECHM.NS', 'LTIM.NS', 'HEROMOTOCO.NS', 'BAJAJ-AUTO.NS', 'SBILIFE.NS', 'UPL.NS', 'TATAELXSI.NS', 'TATAPOWER.NS', 'HAVELLS.NS', 'PIDILITIND.NS', 'SIEMENS.NS', 'BEL.NS', 'SRF.NS', 'DABUR.NS', 'GODREJCP.NS', 'ICICIPRULI.NS', 'CHOLAFIN.NS', 'TORNTPHARM.NS', 'INDIGO.NS', 'MARICO.NS', 'AMBUJACEM.NS', 'SHREECEM.NS', 'BANKBARODA.NS', 'BOSCHLTD.NS', 'TRENT.NS', 'ZOMATO.NS', 'VEDL.NS', 'HAL.NS', 'ABB.NS', 'PNB.NS', 'GAIL.NS', 'BPCL.NS', 'IOB.NS', 'CANBK.NS', 'IDFCFIRSTB.NS', 'BANDHANBNK.NS', 'DLF.NS', 'LODHA.NS', 'GODREJPROP.NS', 'OBEROIRLTY.NS', 'TVSMOTOR.NS', 'MOTHERSON.NS', 'CUMMINSIND.NS', 'PIIND.NS', 'PAGEIND.NS', 'COLPAL.NS', 'AUBANK.NS', 'MUTHOOTFIN.NS', 'MCDOWELL-N.NS', 'COROMANDEL.NS', 'PETRONET.NS', 'BIOCON.NS', 'AUROPHARMA.NS', 'ALKEM.NS', 'LUPIN.NS', 'ZYDUSLIFE.NS', 'PEL.NS', 'PFC.NS']

async def init_db():
    """Create all tables in the database."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

async def fetch_stock_data(start_date: datetime, end_date: datetime):
    """Fetch daily OHLCV data using yfinance."""
    all_data = []
    
    for ticker in TICKERS:
        print(f"Fetching price data for {ticker}...")
        try:
            # Download data from Yahoo Finance
            df = yf.download(ticker, start=start_date, end=end_date, progress=False)
            
            if df.empty:
                print(f"No data found for {ticker}")
                continue
                
            df.reset_index(inplace=True)
            
            # Handle potential multi-index columns from yfinance
            if isinstance(df.columns, pd.MultiIndex):
                df.columns = df.columns.get_level_values(0)
                
            df = df[['Date', 'Open', 'High', 'Low', 'Close', 'Volume']].dropna()
            
            for _, row in df.iterrows():
                # Convert Timestamp to date
                date_val = row['Date'].to_pydatetime().date() if hasattr(row['Date'], 'to_pydatetime') else row['Date'].date()
                
                # Safely extract scalar values
                open_val = float(row['Open'].iloc[0]) if isinstance(row['Open'], pd.Series) else float(row['Open'])
                high_val = float(row['High'].iloc[0]) if isinstance(row['High'], pd.Series) else float(row['High'])
                low_val = float(row['Low'].iloc[0]) if isinstance(row['Low'], pd.Series) else float(row['Low'])
                close_val = float(row['Close'].iloc[0]) if isinstance(row['Close'], pd.Series) else float(row['Close'])
                vol_val = int(row['Volume'].iloc[0]) if isinstance(row['Volume'], pd.Series) else int(row['Volume'])

                all_data.append({
                    "ticker": ticker,
                    "date": date_val,
                    "open": open_val,
                    "high": high_val,
                    "low": low_val,
                    "close": close_val,
                    "volume": vol_val
                })
        except Exception as e:
            print(f"Error fetching {ticker}: {e}")
            
    return all_data

def generate_fundamental_data(start_date: datetime, end_date: datetime):
    """Generate realistic mock quarterly fundamental data."""
    print("Generating mock fundamental data...")
    # Generate dates for end of quarters
    quarters = pd.date_range(start=start_date, end=end_date, freq='QE')
    all_fundamentals = []
    
    for ticker in TICKERS:
        # Define some base realistic numbers for large cap stocks
        base_market_cap = random.uniform(1e11, 2e12)  # Market Cap in INR
        base_roe = random.uniform(10.0, 30.0)         # Return on Equity %
        base_roce = random.uniform(12.0, 35.0)        # Return on Capital Employed %
        base_pat = base_market_cap / random.uniform(15.0, 40.0) # Profit After Tax
        
        for q_date in quarters:
            # Add quarter-over-quarter variation (noise)
            mc_variation = base_market_cap * random.uniform(0.85, 1.15)
            pat_variation = base_pat * random.uniform(0.8, 1.2)
            # PE Ratio = Market Cap / PAT
            pe_variation = mc_variation / pat_variation
            
            all_fundamentals.append({
                "ticker": ticker,
                "date": q_date.date(),
                "market_cap": round(mc_variation, 2),
                "roe": round(base_roe * random.uniform(0.95, 1.05), 2),
                "roce": round(base_roce * random.uniform(0.95, 1.05), 2),
                "pat": round(pat_variation, 2),
                "pe_ratio": round(pe_variation, 2)
            })
            
    return all_fundamentals

async def main():
    print("Initializing Database tables...")
    await init_db()
    
    end_date = datetime.now()
    start_date = end_date - timedelta(days=3 * 365) # 3 years back
    
    # 1. Fetch OHLCV Stock Data
    stock_records = await fetch_stock_data(start_date, end_date)
    
    # 2. Generate Fundamental Data
    fundamental_records = generate_fundamental_data(start_date, end_date)
    
    print("Bulk inserting data into PostgreSQL...")
    async with AsyncSessionLocal() as session:
        try:
            # Bulk insert stock data in chunks to prevent memory overload
            chunk_size = 1000
            for i in range(0, len(stock_records), chunk_size):
                chunk = stock_records[i:i + chunk_size]
                if chunk:
                    await session.execute(insert(StockData).values(chunk))
                    
            # Bulk insert fundamental data
            for i in range(0, len(fundamental_records), chunk_size):
                chunk = fundamental_records[i:i + chunk_size]
                if chunk:
                    await session.execute(insert(FundamentalData).values(chunk))
            
            # Commit the transaction
            await session.commit()
            print(f"Successfully inserted {len(stock_records)} stock records and {len(fundamental_records)} fundamental records.")
        except Exception as e:
            await session.rollback()
            print(f"Database insertion failed: {e}")

if __name__ == "__main__":
    asyncio.run(main())
