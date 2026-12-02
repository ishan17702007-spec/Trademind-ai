'use client'

import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ReferenceLine, Legend, LineChart, Line,
} from 'recharts'
import { calculateEquityCurve, calculateMonthlyPnL, calculateDailyPnL } from '@/lib/analytics/calculations'
import { Trade, ChartDataPoint } from '@/lib/types/trading'
import { BacktestRun } from '@/app/strategy/page'

interface StrategyBacktestChartsProps {
  trades: Trade[]
  runs: BacktestRun[]
  winRateTarget: number
  strategyColor: string
}

export function StrategyBacktestCharts({ trades, runs, winRateTarget, strategyColor }: StrategyBacktestChartsProps) {
  const equityData = calculateEquityCurve(trades)
  const monthlyData = calculateMonthlyPnL(trades)
  const dailyData = calculateDailyPnL(trades)

  const winners = trades.filter(t => t.profit > 0).length
  const losers = trades.filter(t => t.profit < 0).length
  const breakeven = trades.filter(t => t.profit === 0).length
  const winLossData = [
    { name: 'Wins', value: winners, color: '#00E676' },
    { name: 'Losses', value: losers, color: '#FF5252' },
    ...(breakeven > 0 ? [{ name: 'Breakeven', value: breakeven, color: '#64748B' }] : []),
  ].filter(d => d.value > 0)

  const runChartData = runs.map(r => ({
    period: r.period,
    winRate: r.win_rate,
    netProfit: r.net_profit,
    profitFactor: r.profit_factor,
    maxDrawdown: r.max_drawdown,
  }))

  const hasTrades = trades.length > 0
  const hasRuns = runs.length > 0

  if (!hasTrades && !hasRuns) {
    return (
      <div className="rounded-xl bg-[#0B0F19] border border-[#273449] p-8 text-center">
        <p className="text-slate-500 text-sm">
          No live trade data or backtest runs yet. Import trades matching this strategy's symbols or log a backtest run to see charts.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Live trade data charts */}
      {hasTrades && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Equity curve */}
            <div className="lg:col-span-2 rounded-xl bg-[#0B0F19] border border-[#273449] p-4">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Strategy Equity Curve</p>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={equityData} margin={{ top: 5, right: 8, left: 4, bottom: 0 }}>
                    <defs>
                      <linearGradient id="strategyEquityGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={strategyColor} stopOpacity={0.3} />
                        <stop offset="100%" stopColor={strategyColor} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: '#64748B', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={30}
                    />
                    <YAxis
                      tick={{ fill: '#64748B', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0)}`}
                      width={50}
                    />
                    <ReferenceLine y={0} stroke="#334155" strokeDasharray="2 2" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        color: '#F1F5F9',
                        fontSize: '12px',
                      }}
                      formatter={(v: number) => [`$${v.toFixed(2)}`, 'Equity']}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke={strategyColor}
                      strokeWidth={2}
                      fill="url(#strategyEquityGrad)"
                      dot={false}
                      activeDot={{ r: 4, strokeWidth: 0 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Win/Loss donut */}
            <div className="rounded-xl bg-[#0B0F19] border border-[#273449] p-4">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Win / Loss Distribution</p>
              <div className="h-[220px] flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={winLossData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {winLossData.map((entry, i) => (
                        <Cell key={`wl-${i}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        color: '#F1F5F9',
                        fontSize: '12px',
                      }}
                    />
                    <Legend
                      verticalAlign="bottom"
                      iconType="circle"
                      formatter={(value: string) => <span style={{ color: '#94A3B8', fontSize: '11px' }}>{value}</span>}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="text-center -mt-12 pointer-events-none">
                <p className="text-2xl font-bold text-white">{trades.length}</p>
                <p className="text-[10px] text-slate-500 uppercase">Total Trades</p>
              </div>
            </div>
          </div>

          {/* Monthly P&L */}
          {monthlyData.length > 0 && (
            <div className="rounded-xl bg-[#0B0F19] border border-[#273449] p-4">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Monthly P&L</p>
              <div className="h-[180px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData} margin={{ top: 5, right: 8, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: '#64748B', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748B', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0)}`}
                      width={50}
                    />
                    <ReferenceLine y={0} stroke="#475569" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        color: '#F1F5F9',
                        fontSize: '12px',
                      }}
                      formatter={(v: number) => [`$${v.toFixed(2)}`, 'P&L']}
                      cursor={{ fill: '#1E293B40' }}
                    />
                    <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={50}>
                      {monthlyData.map((entry, i) => (
                        <Cell key={`mp-${i}`} fill={entry.value >= 0 ? '#00E676' : '#FF5252'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </>
      )}

      {/* Backtest runs comparison chart */}
      {hasRuns && runChartData.length > 0 && (
        <div className="rounded-xl bg-[#0B0F19] border border-[#273449] p-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Backtest Runs — Win Rate & Net P&L Over Time</p>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={runChartData} margin={{ top: 5, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                  width={45}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0)}`}
                  width={50}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  verticalAlign="top"
                  iconType="line"
                  formatter={(v: string) => <span style={{ color: '#94A3B8', fontSize: '11px' }}>{v}</span>}
                />
                {winRateTarget > 0 && (
                  <ReferenceLine y={winRateTarget} yAxisId="left" stroke="#00E676" strokeDasharray="4 4" label={{ value: 'Target', fill: '#00E676', fontSize: 10, position: 'right' }} />
                )}
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="winRate"
                  name="Win Rate %"
                  stroke="#00E676"
                  strokeWidth={2}
                  dot={{ r: 4, fill: '#00E676', strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="netProfit"
                  name="Net P&L"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  dot={{ r: 4, fill: '#3B82F6', strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Backtest runs — profit factor & drawdown */}
      {hasRuns && runChartData.length > 0 && (
        <div className="rounded-xl bg-[#0B0F19] border border-[#273449] p-4">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Backtest Runs — Profit Factor & Max Drawdown</p>
          <div className="h-[160px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={runChartData} margin={{ top: 5, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={40}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                  cursor={{ fill: '#1E293B40' }}
                />
                <Legend
                  verticalAlign="top"
                  iconType="square"
                  formatter={(v: string) => <span style={{ color: '#94A3B8', fontSize: '11px' }}>{v}</span>}
                />
                <Bar dataKey="profitFactor" name="Profit Factor" fill="#8B5CF6" radius={[3, 3, 0, 0]} maxBarSize={40} />
                <Bar dataKey="maxDrawdown" name="Max Drawdown %" fill="#FF5252" radius={[3, 3, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}
