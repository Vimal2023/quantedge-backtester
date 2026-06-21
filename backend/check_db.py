import asyncio
from sqlalchemy import select, func
from database import AsyncSessionLocal
from models import StockData, FundamentalData

async def check_database():
    async with AsyncSessionLocal() as session:
        # Count rows in both tables
        price_count = await session.scalar(select(func.count()).select_from(StockData))
        fund_count = await session.scalar(select(func.count()).select_from(FundamentalData))
        
        print("--------------------------------------------------")
        print(f"Total Stock Price Rows: {price_count}")
        print(f"Total Fundamental Rows: {fund_count}")
        print("--------------------------------------------------")
        
        if price_count == 0 or fund_count == 0:
            print("🚨 Warning: Database is empty! You need to run ingestion.py again.")
        else:
            print("✅ Data exists! The issue is likely in the engine.py filtering logic.")

if __name__ == "__main__":
    asyncio.run(check_database())