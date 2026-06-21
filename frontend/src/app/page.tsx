"use client";

import { useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  Activity,
  DollarSign,
  Percent,
  TrendingDown,
  Download,
} from "lucide-react";
import { runBacktest, BacktestParams, BacktestResponse } from "@/lib/api";

export default function Dashboard() {
  const [mergedChartData, setMergedChartData] = useState<any[]>([]);
  const [formData, setFormData] = useState<BacktestParams>({
    start_date: "2024-01-01",
    end_date: "2025-01-01",
    initial_capital: 100000,
    portfolio_size: 10,
    rebalance_frequency: "monthly",
    position_sizing: "equal",
    min_market_cap: 1000,
    max_market_cap: 10000000,
    min_roce: 0,
    ranking_logic: "composite",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<BacktestResponse | null>(null);
  const [drawdownCurve, setDrawdownCurve] = useState<
    { date: string; value: number }[]
  >([]);
  const [activeChartTab, setActiveChartTab] = useState<"equity" | "drawdown">(
    "equity",
  );
  const [activeTableTab, setActiveTableTab] = useState<
    "winners_losers" | "logs"
  >("winners_losers");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const payload: BacktestParams = {
        ...formData,
        start_date: formData.start_date,
        end_date: formData.end_date,
        initial_capital: Number(formData.initial_capital),
        portfolio_size: Number(formData.portfolio_size),
        min_market_cap: Number(formData.min_market_cap),
        max_market_cap: Number(formData.max_market_cap),
        min_roce: Number(formData.min_roce),
      };
      const data = await runBacktest(payload);
      setResults(data);

      const merged = data.equity_curve.map((eq) => {
        const bench = data.benchmark_curve?.find((b) => b.date === eq.date);
        return {
          date: eq.date,
          portfolio_value: eq.value,
          benchmark_value: bench ? bench.value : null,
        };
      });
      setMergedChartData(merged);

      let maxVal = -Infinity;
      const ddCurve = data.equity_curve.map((point) => {
        if (point.value > maxVal) maxVal = point.value;
        const dd = maxVal > 0 ? (point.value / maxVal - 1) * 100 : 0;
        return { date: point.date, value: dd };
      });
      setDrawdownCurve(ddCurve);
    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
          err.message ||
          "Failed to fetch backtest results.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleDownloadCSV = () => {
    if (!results) return;
    const csvHeader = "Date,Portfolio Value\n";
    const csvRows = results.equity_curve
      .map((row) => `${row.date},${row.value}`)
      .join("\n");
    const csvContent = "data:text/csv;charset=utf-8," + csvHeader + csvRows;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "backtest_results.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportCSV = () => {
    if (!results || !results.portfolio_logs) return;
    const csvHeader = "Date,Ticker,Weight\n";
    const csvRows = results.portfolio_logs
      .flatMap((log) =>
        log.holdings.map((h) => `${log.date},${h.ticker},${h.weight}`),
      )
      .join("\n");
    const blob = new Blob([csvHeader + csvRows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "portfolio_logs.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-screen w-full bg-zinc-950 text-zinc-50 overflow-hidden font-sans">
      {/* Sidebar Form */}
      <aside className="bg-zinc-900 border-r border-zinc-800 flex flex-col h-full w-[320px] shrink-0">
        <div className="p-6 border-b border-zinc-800 flex items-center justify-center shrink-0">
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-500" />
            QuantEdge
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] p-6 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Start Date
              </label>
              <input
                type="date"
                name="start_date"
                value={formData.start_date}
                onChange={handleChange}
                className="bg-zinc-950 border border-zinc-800 text-sm rounded-lg px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                End Date
              </label>
              <input
                type="date"
                name="end_date"
                value={formData.end_date}
                onChange={handleChange}
                className="bg-zinc-950 border border-zinc-800 text-sm rounded-lg px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Initial Capital ($)
              </label>
              <input
                type="number"
                name="initial_capital"
                value={formData.initial_capital}
                onChange={handleChange}
                className="bg-zinc-950 border border-zinc-800 text-sm rounded-lg px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                min="1000"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Top N Stocks
              </label>
              <input
                type="number"
                name="portfolio_size"
                value={formData.portfolio_size}
                onChange={handleChange}
                className="bg-zinc-950 border border-zinc-800 text-sm rounded-lg px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                min="1"
                max="50"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Rebalance Freq
              </label>
              <select
                name="rebalance_frequency"
                value={formData.rebalance_frequency}
                onChange={handleChange}
                className="bg-zinc-950 border border-zinc-800 text-sm rounded-lg px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all appearance-none"
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Position Sizing
              </label>
              <select
                name="position_sizing"
                value={formData.position_sizing}
                onChange={handleChange}
                className="bg-zinc-950 border border-zinc-800 text-sm rounded-lg px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all appearance-none"
              >
                <option value="equal">Equal</option>
                <option value="market_cap">Market Cap</option>
                <option value="metric_weighted">Metric-weighted</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Min Market Cap
              </label>
              <input
                type="number"
                name="min_market_cap"
                value={formData.min_market_cap}
                onChange={handleChange}
                className="bg-zinc-950 border border-zinc-800 text-sm rounded-lg px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                min="0"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Max Market Cap
              </label>
              <input
                type="number"
                name="max_market_cap"
                value={formData.max_market_cap}
                onChange={handleChange}
                className="bg-zinc-950 border border-zinc-800 text-sm rounded-lg px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                min="0"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Min ROCE (%)
              </label>
              <input
                type="number"
                name="min_roce"
                value={formData.min_roce}
                onChange={handleChange}
                className="bg-zinc-950 border border-zinc-800 text-sm rounded-lg px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                Ranking Logic
              </label>
              <select
                name="ranking_logic"
                value={formData.ranking_logic}
                onChange={handleChange}
                className="bg-zinc-950 border border-zinc-800 text-sm rounded-lg px-4 py-2.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all appearance-none"
              >
                <option value="highest_roe">Highest ROE</option>
                <option value="lowest_pe">Lowest PE</option>
                <option value="composite">Composite</option>
              </select>
            </div>
          </div>
          <div className="p-6 pt-0 shrink-0 flex flex-col gap-4">
            <button
              type="submit"
              disabled={loading}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-3 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center shadow-[0_0_15px_rgba(79,70,229,0.3)] hover:shadow-[0_0_25px_rgba(79,70,229,0.5)] w-full"
            >
              {loading ? "Simulating..." : "Run Backtest"}
            </button>

            {error && (
              <div className="bg-rose-500/10 text-rose-400 text-sm p-3 rounded-lg border border-rose-500/20 text-center">
                {error}
              </div>
            )}
          </div>
        </form>
      </aside>

      {/* Main Content Area */}
      <main className="flex flex-col flex-1 min-w-0 h-full overflow-hidden">
        {results ? (
          <div className="flex flex-col h-full w-full">
            {/* Metric Cards - Strict CSS Grid edge-to-edge */}
            <div className="grid grid-cols-5 border-b border-zinc-800 bg-zinc-900/50 divide-x divide-zinc-800 shrink-0 relative group">
              <div className="absolute top-4 right-4 z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                <button
                  type="button"
                  onClick={handleDownloadCSV}
                  className="flex items-center gap-2 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors border border-zinc-700 backdrop-blur-sm shadow-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download CSV
                </button>
              </div>
              <MetricCard
                title="Final Value"
                value={`$${results.metrics.final_value.toLocaleString()}`}
                icon={<DollarSign className="w-5 h-5 text-emerald-400" />}
              />
              <MetricCard
                title="CAGR"
                value={`${results.metrics.cagr}%`}
                icon={<Percent className="w-5 h-5 text-indigo-400" />}
              />
              <MetricCard
                title="Benchmark CAGR"
                value={`${results.metrics.benchmark_cagr ?? 0}%`}
                icon={<Percent className="w-5 h-5 text-emerald-500" />}
              />
              <MetricCard
                title="Sharpe Ratio"
                value={results.metrics.sharpe_ratio}
                icon={<Activity className="w-5 h-5 text-amber-400" />}
              />
              <MetricCard
                title="Max Drawdown"
                value={`${results.metrics.max_drawdown}%`}
                icon={<TrendingDown className="w-5 h-5 text-rose-400" />}
                isNegative
              />
            </div>

            {/* Main Data Area (Charts & Tables) */}
            <div className="flex flex-col flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] p-6 gap-6 bg-zinc-950">
              {/* Top Half: Charts */}
              <div className="min-h-[60vh] w-full bg-zinc-900/80 border border-zinc-800/80 rounded-2xl overflow-hidden flex flex-col shrink-0 shadow-xl">
                <div className="px-6 py-4 border-b border-zinc-800/80 flex items-center justify-between shrink-0">
                  <div className="flex gap-6">
                    <button
                      type="button"
                      onClick={() => setActiveChartTab("equity")}
                      className={`text-sm font-semibold transition-colors ${activeChartTab === "equity" ? "text-zinc-200" : "text-zinc-500 hover:text-zinc-400"}`}
                    >
                      Equity Curve
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveChartTab("drawdown")}
                      className={`text-sm font-semibold transition-colors ${activeChartTab === "drawdown" ? "text-zinc-200" : "text-zinc-500 hover:text-zinc-400"}`}
                    >
                      Drawdown
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shadow-[0_0_8px_rgba(99,102,241,0.8)] ${activeChartTab === "equity" ? "bg-indigo-500" : "bg-rose-500"}`}
                    ></span>
                    <span className="text-xs text-zinc-400 font-medium">
                      Live Simulation
                    </span>
                  </div>
                </div>
                <div className="flex-1 min-h-0 w-full pt-4 pr-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={
                        activeChartTab === "equity"
                          ? mergedChartData
                          : drawdownCurve
                      }
                      margin={{ top: 10, right: 10, left: 20, bottom: 20 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#27272a"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="date"
                        stroke="#71717a"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(val) => {
                          const d = new Date(val);
                          return `${d.getMonth() + 1}/${d.getFullYear().toString().substr(-2)}`;
                        }}
                        tickMargin={12}
                      />
                      <YAxis
                        domain={
                          activeChartTab === "equity"
                            ? ["auto", "auto"]
                            : ["auto", 0]
                        }
                        stroke="#71717a"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={
                          activeChartTab === "equity"
                            ? (val) => `$${val / 1000}k`
                            : (val) => `${Number(val).toFixed(0)}%`
                        }
                        tickMargin={12}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#09090b",
                          borderColor: "#27272a",
                          borderRadius: "12px",
                          color: "#f4f4f5",
                          boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.5)",
                        }}
                        itemStyle={{
                          fontWeight: 600,
                        }}
                        labelStyle={{ color: "#a1a1aa", marginBottom: "4px" }}
                        formatter={
                          activeChartTab === "equity"
                            ? (val: number, name: string) => [
                                `$${val ? val.toLocaleString() : "0"}`,
                                name,
                              ]
                            : (val: number) => [
                                `${val ? val.toFixed(2) : "0.00"}%`,
                                "Drawdown",
                              ]
                        }
                      />

                      {activeChartTab === "equity" && (
                        <Legend
                          verticalAlign="top"
                          height={36}
                          iconType="circle"
                          wrapperStyle={{ fontSize: "12px", color: "#a1a1aa" }}
                        />
                      )}
                      <Line
                        type="monotone"
                        dataKey={
                          activeChartTab === "equity"
                            ? "portfolio_value"
                            : "value"
                        }
                        name={
                          activeChartTab === "equity" ? "Strategy" : "Drawdown"
                        }
                        stroke={
                          activeChartTab === "equity" ? "#818cf8" : "#fb7185"
                        }
                        strokeWidth={2.5}
                        dot={false}
                        activeDot={{
                          r: 6,
                          fill:
                            activeChartTab === "equity" ? "#6366f1" : "#f43f5e",
                          stroke:
                            activeChartTab === "equity" ? "#312e81" : "#881337",
                          strokeWidth: 2,
                        }}
                        animationDuration={1500}
                      />
                      {activeChartTab === "equity" && (
                        <Line
                          type="monotone"
                          dataKey="benchmark_value"
                          name="Nifty 50 Benchmark"
                          stroke="#10b981"
                          strokeWidth={2.5}
                          dot={false}
                          activeDot={{
                            r: 6,
                            fill: "#059669",
                            stroke: "#064e3b",
                            strokeWidth: 2,
                          }}
                          animationDuration={1500}
                        />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Bottom Half: Tables */}
              <div className="w-full bg-zinc-900/80 border border-zinc-800/80 rounded-2xl overflow-hidden flex flex-col shrink-0 shadow-xl overflow-x-hidden">
                <div className="px-6 py-4 border-b border-zinc-800/80 flex items-center justify-between shrink-0">
                  <div className="flex gap-6">
                    <button
                      type="button"
                      onClick={() => setActiveTableTab("winners_losers")}
                      className={`text-sm font-semibold transition-colors ${activeTableTab === "winners_losers" ? "text-zinc-200" : "text-zinc-500 hover:text-zinc-400"}`}
                    >
                      Top Winners & Losers
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTableTab("logs")}
                      className={`text-sm font-semibold transition-colors ${activeTableTab === "logs" ? "text-zinc-200" : "text-zinc-500 hover:text-zinc-400"}`}
                    >
                      Portfolio Logs
                    </button>
                  </div>
                  <button
                    onClick={handleExportCSV}
                    disabled={!results}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-1.5 rounded-md text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    Export Logs (CSV)
                  </button>
                </div>
                <div className="flex-1">
                  {activeTableTab === "winners_losers" && (
                    <div className="p-6 text-zinc-400 text-sm h-full flex flex-col items-center justify-center">
                      {results.top_winners_losers &&
                      results.top_winners_losers.length > 0 ? (
                        <div className="w-full overflow-x-hidden">
                          <table className="w-full table-fixed text-left text-sm text-zinc-400 relative">
                            <thead className="text-xs uppercase bg-zinc-900 text-zinc-300 sticky top-0 z-10">
                              <tr>
                                <th className="px-6 py-3 font-semibold">
                                  Ticker
                                </th>
                                <th className="px-6 py-3 font-semibold text-right">
                                  Return (%)
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-800/50">
                              {results.top_winners_losers.map((item, idx) => (
                                <tr
                                  key={idx}
                                  className="hover:bg-zinc-800/30 transition-colors"
                                >
                                  <td className="px-6 py-3 font-medium text-zinc-200">
                                    {item.ticker}
                                  </td>
                                  <td
                                    className={`px-6 py-3 text-right font-medium ${item.return_pct >= 0 ? "text-emerald-400" : "text-rose-400"}`}
                                  >
                                    {item.return_pct > 0 ? "+" : ""}
                                    {item.return_pct.toFixed(2)}%
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center opacity-60">
                          <Activity className="w-8 h-8 mb-3 text-zinc-500" />
                          <p>
                            Winners/Losers data not yet provided by the backend.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                  {activeTableTab === "logs" && (
                    <div className="p-6 text-zinc-400 text-sm h-full flex flex-col items-center justify-center">
                      {results.portfolio_logs &&
                      results.portfolio_logs.length > 0 ? (
                        <div className="w-full overflow-x-hidden">
                          <table className="w-full table-fixed text-left text-sm text-zinc-400 relative">
                            <thead className="text-xs uppercase bg-zinc-900 text-zinc-300 sticky top-0 z-10">
                              <tr>
                                <th className="px-6 py-3 font-semibold">
                                  Date
                                </th>
                                <th className="px-6 py-3 font-semibold">
                                  Holdings
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-800/50">
                              {results.portfolio_logs.map((log, idx) => (
                                <tr
                                  key={idx}
                                  className="hover:bg-zinc-800/30 transition-colors align-top"
                                >
                                  <td className="px-6 py-3 font-medium text-zinc-200 whitespace-nowrap">
                                    {log.date}
                                  </td>
                                  <td className="px-6 py-3">
                                    <div className="flex flex-wrap gap-2">
                                      {log.holdings.map((h, i) => (
                                        <span
                                          key={i}
                                          className="bg-zinc-800 text-zinc-300 px-2.5 py-1 rounded-md text-xs font-medium border border-zinc-700/50"
                                        >
                                          {h.ticker}{" "}
                                          <span className="text-zinc-500 ml-1">
                                            {(h.weight * 100).toFixed(1)}%
                                          </span>
                                        </span>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center opacity-60">
                          <Activity className="w-8 h-8 mb-3 text-zinc-500" />
                          <p>Portfolio logs not yet provided by the backend.</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 space-y-5 bg-zinc-950">
            <div className="relative">
              <div className="absolute -inset-4 bg-indigo-500/20 blur-xl rounded-full"></div>
              <Activity className="w-16 h-16 opacity-80 text-indigo-500 relative" />
            </div>
            <p className="text-xl font-medium tracking-tight text-zinc-400">
              Configure parameters and run a simulation
            </p>
          </div>
        )}
      </main>
    </div>
  );
}

// True centering using flex items-center justify-center. Zero artificial margin.
function MetricCard({
  title,
  value,
  icon,
  isNegative = false,
}: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  isNegative?: boolean;
}) {
  return (
    <div className="flex flex-col items-center justify-center w-full gap-2 transition-colors hover:bg-zinc-800/30 py-8">
      <div className="flex items-center justify-center gap-2 text-zinc-400 font-semibold text-xs uppercase tracking-[0.2em]">
        {icon}
        {title}
      </div>
      <div
        className={`text-4xl font-bold tracking-tighter flex items-center justify-center ${isNegative ? "text-rose-400 drop-shadow-[0_0_10px_rgba(251,113,133,0.3)]" : "text-zinc-50 drop-shadow-[0_0_10px_rgba(255,255,255,0.1)]"}`}
      >
        {value}
      </div>
    </div>
  );
}
