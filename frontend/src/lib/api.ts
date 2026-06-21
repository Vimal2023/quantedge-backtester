import axios from "axios";

// Setup base Axios instance
const apiClient = axios.create({
  baseURL: "http://localhost:8000",
  headers: {
    "Content-Type": "application/json",
  },
});

export interface BacktestParams {
  start_date: string;
  end_date: string;
  initial_capital: number;
  portfolio_size: number;
  rebalance_frequency: string;
  position_sizing: string;
  min_market_cap: number;
  max_market_cap: number;
  min_roce: number;
  ranking_logic: string;
}

export interface BacktestResponse {
  equity_curve: {
    date: string;
    value: number;
  }[];
  benchmark_curve?: {
    date: string;
    value: number;
  }[];
  metrics: {
    cagr: number;
    benchmark_cagr?: number;
    sharpe_ratio: number;
    max_drawdown: number;
    final_value: number;
  };
  top_winners_losers?: {
    ticker: string;
    return_pct: number;
  }[];
  portfolio_logs?: {
    date: string;
    action: string;
    ticker: string;
    shares: number;
    price: number;
  }[];
}

export const runBacktest = async (params: BacktestParams): Promise<BacktestResponse> => {
  const response = await apiClient.post<BacktestResponse>("/api/backtest", params);
  return response.data;
};
