from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from datetime import datetime, date
import uvicorn

from engine import BacktestEngine

app = FastAPI(title="Equity Backtesting Platform API")

# Configure CORS to allow Next.js frontend requests
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class BacktestRequest(BaseModel):
    start_date: str
    end_date: str
    initial_capital: float = Field(default=100000.0, gt=0)
    portfolio_size: int = Field(default=10, gt=0)
    rebalance_frequency: str = Field(default="monthly", pattern="^(monthly|quarterly)$")
    position_sizing: str = Field(default="equal")
    min_market_cap: float = Field(default=0.0)
    max_market_cap: float = Field(default=10000000.0)
    min_roce: float = Field(default=0.0)
    ranking_logic: str = Field(default="composite")

@app.post("/api/backtest")
async def run_backtest(payload: BacktestRequest):
    try:
        # Convert strings to datetime.date objects
        start_date_obj = datetime.strptime(payload.start_date, "%Y-%m-%d").date()
        end_date_obj = datetime.strptime(payload.end_date, "%Y-%m-%d").date()

        if start_date_obj >= end_date_obj:
            raise HTTPException(status_code=400, detail="start_date must be before end_date")

        # Instantiate engine and execute
        engine = BacktestEngine(
            start_date=start_date_obj,
            end_date=end_date_obj,
            initial_capital=payload.initial_capital,
            portfolio_size=payload.portfolio_size,
            rebalance_frequency=payload.rebalance_frequency,
            position_sizing=payload.position_sizing,
            min_market_cap=payload.min_market_cap,
            max_market_cap=payload.max_market_cap,
            min_roce=payload.min_roce,
            ranking_logic=payload.ranking_logic
        )
        
        result = await engine.run()
        
        # Engine might return a soft error (e.g., insufficient data)
        if "error" in result:
            raise HTTPException(status_code=400, detail=result["error"])
            
        return result
        
    except HTTPException as http_exc:
        raise http_exc
    except Exception as e:
        # Catch unexpected pandas/numpy or logic errors
        raise HTTPException(status_code=500, detail=f"An unexpected error occurred: {str(e)}")

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
