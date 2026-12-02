'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { supabase } from '@/lib/supabase/client'
import { AppShell } from '@/components/app-shell'
import { Trade, DashboardStats } from '@/lib/types/trading'
import { StatsCard } from '@/components/stats-card'
import { EquityChart } from '@/components/charts/equity-chart'
import { PnLChart } from '@/components/charts/pnl-chart'
import {
  calculateStats, calculateEquityCurve, calculateDailyPnL,
  calculateMonthlyPnL, calculateSessionPerformance,
  calculateTimeAnalysis, calculateBehaviorAnalysis,
  getBestWorstPerformers,
} from '@/lib/analytics/calculations'
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ReferenceLine, Legend, RadarChart, PolarGrid, PolarAngleAxis,
  PolarRadiusAxis, Radar, LineChart, Line, ComposedChart,
} from 'recharts'
import {
  Target, TrendingUp, TrendingDown, Clock, AlertTriangle,
  CheckCircle, Lightbulb, Activity, Award, Zap, BarChart3,
  PieChart as PieIcon, Calendar, DollarSign, Percent,
  ArrowUpRight, ArrowDownRight, Scale, Flame, Trophy,
} from 'lucide-react'

const TOOLTIP_STYLE = {
  backgroundColor: '#0F172A',
  border: '1px solid #334155',
  borderRadius: '10px',
  color: '#F1F5F9',
  fontSize: '12px',
  boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
} as const

export default function AnalyticsPage() {
  const { user } = useAuth()
  const { selectedAccount, dateRange, refreshKey } = useFilters()
  const [trades, setTrades] = useState<Trade[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')

  useEffect(() => {
    if (user) fetchData()
  }, [user, selectedAccount, dateRange, refreshKey])

  const fetchData = async () => {
    if (!user) return
    let query = supabase
      .from('trades')
      .select('*')
      .eq('user_id', user.id)
      .gte('open_time', dateRange.start.toISOString())
      .lte('open_time', dateRange.end.toISOString())
      .order('open_time', { ascending: false })

    if (selectedAccount !== 'all') {
      query = query.eq('account_id', selectedAccount)
    }

    const { data: tradesData } = await query
    setTrades((tradesData || []) as Trade[])
    setLoading(false)
  }

  const stats = useMemo(() => calculateStats(trades), [trades])
  const equityData = useMemo(() => calculateEquityCurve(trades), [trades])
  const dailyPnL = useMemo(() => calculateDailyPnL(trades), [trades])
  const monthlyPnL = useMemo(() => calculateMonthlyPnL(trades), [trades])
  const sessionData = useMemo(() => calculateSessionPerformance(trades), [trades])
  const timeData = useMemo(() => calculateTimeAnalysis(trades), [trades])
  const behaviorData = useMemo(() => calculateBehaviorAnalysis(trades), [trades])
  const bestWorst = useMemo(() => getBestWorstPerformers(trades), [trades])

  const symbolData = useMemo(() => {
    const map = new Map<string, { pnl: number; count: number; wins: number; losses: number }>()
    for (const t of trades) {
      const sym = t.symbol
      const cur = map.get(sym) || { pnl: 0, count: 0, wins: 0, losses: 0 }
      cur.pnl += t.profit
      cur.count++
      if (t.profit > 0) cur.wins++
      else if (t.profit < 0) cur.losses++
      map.set(sym, cur)
    }
    return Array.from(map.entries())
      .map(([symbol, d]) => ({
        symbol,
        ...d,
        winRate: d.count > 0 ? (d.wins / d.count) * 100 : 0,
      }))
      .sort((a, b) => b.pnl - a.pnl)
  }, [trades])

  const winLossData = useMemo(() => {
    const winners = trades.filter(t => t.profit > 0).length
    const losers = trades.filter(t => t.profit < 0).length
    const breakeven = trades.filter(t => t.profit === 0).length
    return [
      { name: 'Wins', value: winners, color: '#00E676' },
      { name: 'Losses', value: losers, color: '#FF5252' },
      ...(breakeven > 0 ? [{ name: 'Breakeven', value: breakeven, color: '#64748B' }] : []),
    ].filter(d => d.value > 0)
  }, [trades])

  const drawdownData = useMemo(() => {
    if (trades.length === 0) return []
    const sorted = [...trades].sort((a, b) =>
      new Date(a.open_time).getTime() - new Date(b.open_time).getTime()
    )
    let equity = 0
    let peak = 0
    return sorted.map(t => {
      equity += t.profit
      if (equity > peak) peak = equity
      const dd = peak > 0 ? ((equity - peak) / peak) * 100 : 0
      return {
        date: new Date(t.open_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        equity,
        drawdown: dd,
      }
    })
  }, [trades])

  const maxDrawdown = useMemo(() => {
    if (drawdownData.length === 0) return 0
    return Math.min(...drawdownData.map(d => d.drawdown))
  }, [drawdownData])

  const hourData = useMemo(() => {
    const map = new Map<number, { pnl: number; count: number; wins: number }>()
    for (const t of trades) {
      const hour = new Date(t.open_time).getUTCHours()
      const cur = map.get(hour) || { pnl: 0, count: 0, wins: 0 }
      cur.pnl += t.profit
      cur.count++
      if (t.profit > 0) cur.wins++
      map.set(hour, cur)
    }
    return Array.from(map.entries())
      .map(([hour, d]) => ({
        hour: `${hour.toString().padStart(2, '0')}:00`,
        pnl: d.pnl,
        count: d.count,
        winRate: d.count > 0 ? (d.wins / d.count) * 100 : 0,
      }))
      .sort((a, b) => parseInt(a.hour) - parseInt(b.hour))
  }, [trades])

  const directionData = useMemo(() => {
    const buys = trades.filter(t => t.direction === 'BUY')
    const sells = trades.filter(t => t.direction === 'SELL')
    const buyPnl = buys.reduce((s, t) => s + t.profit, 0)
    const sellPnl = sells.reduce((s, t) => s + t.profit, 0)
    return [
      { name: 'Buy', value: buys.length, pnl: buyPnl, color: '#00E676' },
      { name: 'Sell', value: sells.length, pnl: sellPnl, color: '#3B82F6' },
    ].filter(d => d.value > 0)
  }, [trades])

  if (loading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-12 w-12 border-2 border-[#273449] border-t-[#00E676]" />
        </div>
      </AppShell>
    )
  }

  if (trades.length === 0) {
    return (
      <AppShell>
        <div className="p-4 md:p-6 max-w-[1200px] mx-auto">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-white">Analytics</h1>
            <p className="text-slate-400 text-sm mt-1">Deep dive into your trading performance</p>
          </div>
          <div className="premium-card p-16 text-center">
            <BarChart3 className="h-14 w-14 text-slate-700 mx-auto mb-4" />
            <p className="text-slate-400 font-medium">No trades in this period</p>
            <p className="text-slate-600 text-sm mt-1">Import trades or adjust your date range to see analytics</p>
          </div>
        </div>
      </AppShell>
    )
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'sessions', label: 'Sessions', icon: Clock },
    { id: 'time', label: 'Time Analysis', icon: Calendar },
    { id: 'symbols', label: 'Symbols', icon: Target },
    { id: 'behavior', label: 'Behavior', icon: Zap },
    { id: 'patterns', label: 'Best/Worst', icon: Trophy },
  ]

  return (
    <AppShell>
      <div className="p-4 md:p-6 max-w-[1200px] mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-white">Analytics</h1>
          <p className="text-slate-400 text-sm mt-1">Deep dive into your trading performance</p>
        </div>

        {/* Tab bar */}
        <div className="flex gap-1 p-1 rounded-xl bg-[#0F1624] border border-[#273449] overflow-x-auto scrollbar-thin">
          {tabs.map(tab => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#00E676]/10 text-[#00E676] border border-[#00E676]/30'
                    : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* Overview tab */}
        {activeTab === 'overview' && (
          <div className="space-y-4 fade-in">
            {/* Key stats row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <StatsCard
                label="Net P&L"
                value={stats.netProfit}
                type="currency"
                icon={DollarSign}
                variant={stats.netProfit >= 0 ? 'success' : 'danger'}
                size="md"
                showTrend
                trend={stats.netProfit >= 0 ? 'up' : 'down'}
              />
              <StatsCard
                label="Win Rate"
                value={stats.winRate}
                type="percentage"
                icon={Percent}
                variant={stats.winRate >= 50 ? 'success' : 'danger'}
                size="md"
              />
              <StatsCard
                label="Profit Factor"
                value={stats.profitFactor}
                type="ratio"
                icon={Scale}
                variant={stats.profitFactor >= 1 ? 'success' : 'danger'}
                size="md"
              />
              <StatsCard
                label="Total Trades"
                value={stats.totalTrades}
                type="number"
                icon={Activity}
                variant="info"
                size="md"
              />
            </div>

            {/* Secondary stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <StatsCard label="Avg Winner" value={stats.averageWinner} type="currency" icon={ArrowUpRight} variant="success" size="sm" />
              <StatsCard label="Avg Loser" value={stats.averageLoser} type="currency" icon={ArrowDownRight} variant="danger" size="sm" />
              <StatsCard label="Max Win Streak" value={stats.consecutiveWins} type="number" icon={Flame} variant="success" size="sm" />
              <StatsCard label="Max Loss Streak" value={stats.consecutiveLosses} type="number" icon={AlertTriangle} variant="danger" size="sm" />
            </div>

            {/* Equity curve */}
            <div className="premium-card p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-white font-semibold text-sm flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-[#00E676]" /> Equity Curve
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Cumulative P&L over {trades.length} trades</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Max Drawdown</p>
                  <p className="text-sm font-bold text-[#FF5252]">{maxDrawdown.toFixed(1)}%</p>
                </div>
              </div>
              <EquityChart data={equityData} />
            </div>

            {/* Daily P&L + Win/Loss donut */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 premium-card p-5">
                <h3 className="text-white font-semibold text-sm flex items-center gap-2 mb-4">
                  <BarChart3 className="h-4 w-4 text-[#3B82F6]" /> Daily P&L (Last 30 Days)
                </h3>
                <PnLChart data={dailyPnL} title="Daily P&L" />
              </div>

              <div className="premium-card p-5">
                <h3 className="text-white font-semibold text-sm flex items-center gap-2 mb-4">
                  <PieIcon className="h-4 w-4 text-[#8B5CF6]" /> Win / Loss
                </h3>
                <div className="h-[300px] flex items-center justify-center relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={winLossData}
                        cx="50%"
                        cy="50%"
                        innerRadius={70}
                        outerRadius={100}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {winLossData.map((entry, i) => (
                          <Cell key={`wl-${i}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(v: number, name: string) => [`${v} trades`, name]}
                      />
                      <Legend
                        verticalAlign="bottom"
                        iconType="circle"
                        formatter={(v: string) => <span style={{ color: '#94A3B8', fontSize: '11px' }}>{v}</span>}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none -mt-8">
                    <p className="text-3xl font-bold text-white">{stats.winRate.toFixed(0)}%</p>
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider">Win Rate</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Direction performance */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="premium-card p-5">
                <h3 className="text-white font-semibold text-sm flex items-center gap-2 mb-4">
                  <Activity className="h-4 w-4 text-[#F59E0B]" /> Buy vs Sell
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {directionData.map(d => (
                    <div key={d.name} className="bg-[#0B0F19] rounded-xl p-4 border border-[#273449]">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
                        <span className="text-sm text-slate-300 font-medium">{d.name}</span>
                      </div>
                      <p className={`text-2xl font-bold ${d.pnl >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>
                        {d.pnl >= 0 ? '+' : ''}${d.pnl.toFixed(2)}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">{d.value} trades</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Monthly P&L */}
              <div className="premium-card p-5">
                <h3 className="text-white font-semibold text-sm flex items-center gap-2 mb-4">
                  <Calendar className="h-4 w-4 text-[#8B5CF6]" /> Monthly P&L
                </h3>
                <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyPnL} margin={{ top: 5, right: 8, left: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis dataKey="date" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false}
                        tickFormatter={(v) => `$${v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0)}`}
                        width={50}
                      />
                      <ReferenceLine y={0} stroke="#475569" />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(v: number) => [`$${v.toFixed(2)}`, 'P&L']}
                        cursor={{ fill: '#1E293B40' }}
                      />
                      <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={50}>
                        {monthlyPnL.map((entry, i) => (
                          <Cell key={`mp-${i}`} fill={entry.value >= 0 ? '#00E676' : '#FF5252'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Sessions tab */}
        {activeTab === 'sessions' && (
          <div className="space-y-4 fade-in">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="premium-card p-5">
                <h3 className="text-white font-semibold text-sm flex items-center gap-2 mb-4">
                  <Clock className="h-4 w-4 text-[#00E676]" /> Session Performance
                </h3>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sessionData} margin={{ top: 10, right: 10, left: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis dataKey="session" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis yAxisId="left" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false}
                        tickFormatter={(v) => `$${v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0)}`} width={55} />
                      <YAxis yAxisId="right" orientation="right" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false}
                        tickFormatter={(v) => `${v}%`} width={40} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend verticalAlign="top" iconType="circle"
                        formatter={(v: string) => <span style={{ color: '#94A3B8', fontSize: '11px' }}>{v}</span>} />
                      <Bar yAxisId="left" dataKey="netPnL" name="P&L" radius={[4, 4, 0, 0]} maxBarSize={50}>
                        {sessionData.map((entry, i) => (
                          <Cell key={i} fill={entry.netPnL >= 0 ? '#00E676' : '#FF5252'} />
                        ))}
                      </Bar>
                      <Bar yAxisId="right" dataKey="winRate" name="Win Rate %" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={50} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 content-start">
                {sessionData.map(session => (
                  <div key={session.session} className="premium-card p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-white font-medium text-sm">{session.session}</h4>
                      <div className="flex items-center gap-1.5">
                        <div className={`w-2 h-2 rounded-full ${session.netPnL >= 0 ? 'bg-[#00E676]' : 'bg-[#FF5252]'}`} />
                        <span className="text-[10px] text-slate-500">{session.tradeCount} trades</span>
                      </div>
                    </div>
                    <p className={`text-2xl font-bold ${session.netPnL >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>
                      {session.netPnL >= 0 ? '+' : ''}${session.netPnL.toFixed(2)}
                    </p>
                    <div className="flex items-center gap-4 mt-3 pt-3 border-t border-[#273449]">
                      <div>
                        <p className="text-[10px] text-slate-600 uppercase">Win Rate</p>
                        <p className="text-sm font-bold text-white">{session.winRate.toFixed(1)}%</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-600 uppercase">PF</p>
                        <p className="text-sm font-bold text-white">{session.profitFactor === Infinity ? '∞' : session.profitFactor.toFixed(2)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Time Analysis tab */}
        {activeTab === 'time' && (
          <div className="space-y-4 fade-in">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="premium-card p-5">
                <h3 className="text-white font-semibold text-sm flex items-center gap-2 mb-4">
                  <Calendar className="h-4 w-4 text-[#3B82F6]" /> Day of Week Performance
                </h3>
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={timeData.filter(d => d.dayOfWeek)} margin={{ top: 10, right: 10, left: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis dataKey="dayOfWeek" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false}
                        tickFormatter={(v) => `$${v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0)}`} width={55} />
                      <ReferenceLine y={0} stroke="#475569" />
                      <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#1E293B40' }} />
                      <Bar dataKey="netPnL" name="P&L" radius={[4, 4, 0, 0]} maxBarSize={50}>
                        {timeData.filter(d => d.dayOfWeek).map((entry, i) => (
                          <Cell key={i} fill={entry.netPnL >= 0 ? '#00E676' : '#FF5252'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="premium-card p-5">
                <h3 className="text-white font-semibold text-sm flex items-center gap-2 mb-4">
                  <Clock className="h-4 w-4 text-[#F59E0B]" /> Hourly P&L (UTC)
                </h3>
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hourData} margin={{ top: 10, right: 10, left: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis dataKey="hour" tick={{ fill: '#64748B', fontSize: 9 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false}
                        tickFormatter={(v) => `$${v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0)}`} width={55} />
                      <ReferenceLine y={0} stroke="#475569" />
                      <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#1E293B40' }} />
                      <Bar dataKey="pnl" name="P&L" radius={[3, 3, 0, 0]} maxBarSize={30}>
                        {hourData.map((entry, i) => (
                          <Cell key={i} fill={entry.pnl >= 0 ? '#00E676' : '#FF5252'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Drawdown chart */}
            <div className="premium-card p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-white font-semibold text-sm flex items-center gap-2">
                  <TrendingDown className="h-4 w-4 text-[#FF5252]" /> Drawdown Analysis
                </h3>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Max Drawdown</p>
                  <p className="text-sm font-bold text-[#FF5252]">{maxDrawdown.toFixed(1)}%</p>
                </div>
              </div>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={drawdownData} margin={{ top: 5, right: 10, left: 4, bottom: 0 }}>
                    <defs>
                      <linearGradient id="ddGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF5252" stopOpacity={0} />
                        <stop offset="100%" stopColor="#FF5252" stopOpacity={0.3} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={40} />
                    <YAxis tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false}
                      tickFormatter={(v) => `${v.toFixed(0)}%`} width={45} />
                    <ReferenceLine y={0} stroke="#334155" strokeDasharray="2 2" />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(v: number) => [`${v.toFixed(2)}%`, 'Drawdown']}
                    />
                    <Area type="monotone" dataKey="drawdown" stroke="#FF5252" strokeWidth={2} fill="url(#ddGrad)" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Symbols tab */}
        {activeTab === 'symbols' && (
          <div className="space-y-4 fade-in">
            <div className="premium-card p-5">
              <h3 className="text-white font-semibold text-sm flex items-center gap-2 mb-4">
                <Target className="h-4 w-4 text-[#00E676]" /> Symbol Performance
              </h3>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={symbolData} layout="vertical" margin={{ top: 5, right: 10, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                    <XAxis type="number" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false}
                      tickFormatter={(v) => `$${v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0)}`} />
                    <YAxis type="category" dataKey="symbol" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false}
                      width={70} />
                    <ReferenceLine x={0} stroke="#475569" />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(v: number, name: string) => name === 'pnl' ? [`$${v.toFixed(2)}`, 'P&L'] : [v, name]}
                      cursor={{ fill: '#1E293B40' }}
                    />
                    <Bar dataKey="pnl" name="pnl" radius={[0, 4, 4, 0]} maxBarSize={28}>
                      {symbolData.map((entry, i) => (
                        <Cell key={i} fill={entry.pnl >= 0 ? '#00E676' : '#FF5252'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {symbolData.slice(0, 9).map(s => (
                <div key={s.symbol} className="premium-card p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-white font-bold text-sm">{s.symbol}</h4>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full ${s.pnl >= 0 ? 'bg-[#00E676]/10 text-[#00E676]' : 'bg-[#FF5252]/10 text-[#FF5252]'}`}>
                      {s.winRate.toFixed(0)}% win
                    </span>
                  </div>
                  <p className={`text-xl font-bold ${s.pnl >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>
                    {s.pnl >= 0 ? '+' : ''}${s.pnl.toFixed(2)}
                  </p>
                  <div className="flex items-center gap-3 mt-2 pt-2 border-t border-[#273449]">
                    <span className="text-[10px] text-slate-500">{s.count} trades</span>
                    <span className="text-[10px] text-slate-500">{s.wins}W / {s.losses}L</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Behavior tab */}
        {activeTab === 'behavior' && (
          <div className="space-y-4 fade-in">
            <div className="premium-card p-5">
              <h3 className="text-white font-semibold text-sm flex items-center gap-2 mb-4">
                <Zap className="h-4 w-4 text-[#8B5CF6]" /> Trading Behavior Radar
              </h3>
              <div className="h-[340px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={behaviorData.map(b => ({ category: b.category, score: b.score }))}>
                    <PolarGrid stroke="#273449" />
                    <PolarAngleAxis dataKey="category" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fill: '#64748B', fontSize: 9 }} />
                    <Radar name="Score" dataKey="score" stroke="#8B5CF6" fill="#8B5CF6" fillOpacity={0.25} strokeWidth={2} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {behaviorData.map(behavior => (
                <div key={behavior.category} className="premium-card p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-white font-semibold text-sm">{behavior.category}</h4>
                    <div className={`px-3 py-1 rounded-full text-xs font-bold ${
                      behavior.score >= 70 ? 'bg-[#00E676]/10 text-[#00E676]' :
                      behavior.score >= 40 ? 'bg-[#F59E0B]/10 text-[#F59E0B]' :
                      'bg-[#FF5252]/10 text-[#FF5252]'
                    }`}>
                      {behavior.score}
                    </div>
                  </div>
                  <div className="h-2 bg-[#0B0F19] rounded-full overflow-hidden mb-3">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        behavior.score >= 70 ? 'bg-[#00E676]' :
                        behavior.score >= 40 ? 'bg-[#F59E0B]' : 'bg-[#FF5252]'
                      }`}
                      style={{ width: `${behavior.score}%` }}
                    />
                  </div>
                  <p className="text-slate-300 text-sm mb-3">{behavior.description}</p>
                  <div className="flex items-start gap-2 p-3 bg-[#0B0F19] rounded-lg border border-[#273449]">
                    <Lightbulb className="h-4 w-4 text-[#F59E0B] mt-0.5 shrink-0" />
                    <p className="text-xs text-slate-400">{behavior.recommendation}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Best/Worst tab */}
        {activeTab === 'patterns' && (
          <div className="space-y-4 fade-in">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <BestWorstCard label="Best Day" value={bestWorst.bestDayOfWeek} icon={TrendingUp} variant="success" />
              <BestWorstCard label="Worst Day" value={bestWorst.worstDayOfWeek} icon={TrendingDown} variant="danger" />
              <BestWorstCard label="Best Symbol" value={bestWorst.bestSymbol} icon={Target} variant="success" />
              <BestWorstCard label="Worst Symbol" value={bestWorst.worstSymbol} icon={AlertTriangle} variant="danger" />
              <BestWorstCard label="Best Month" value={bestWorst.bestMonth} icon={CheckCircle} variant="success" />
              <BestWorstCard label="Worst Month" value={bestWorst.worstMonth} icon={Clock} variant="danger" />
            </div>

            {/* Top performing days */}
            <div className="premium-card p-5">
              <h3 className="text-white font-semibold text-sm flex items-center gap-2 mb-4">
                <Award className="h-4 w-4 text-[#F59E0B]" /> Day of Week Rankings
              </h3>
              <div className="space-y-2">
                {timeData.filter(d => d.dayOfWeek).sort((a, b) => b.netPnL - a.netPnL).map((day, i) => (
                  <div key={day.dayOfWeek} className="flex items-center gap-4 p-3 rounded-lg bg-[#0B0F19] border border-[#273449]">
                    <div className={`flex items-center justify-center w-8 h-8 rounded-lg shrink-0 ${
                      i === 0 ? 'bg-[#F59E0B]/20 text-[#F59E0B]' : 'bg-[#273449] text-slate-400'
                    }`}>
                      {i === 0 ? <Trophy className="h-4 w-4" /> : <span className="text-xs font-bold">{i + 1}</span>}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-white">{day.dayOfWeek}</p>
                      <p className="text-xs text-slate-500">{day.tradeCount} trades · {day.winRate.toFixed(1)}% win rate</p>
                    </div>
                    <p className={`text-sm font-bold ${day.netPnL >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>
                      {day.netPnL >= 0 ? '+' : ''}${day.netPnL.toFixed(2)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}

function BestWorstCard({
  label,
  value,
  icon: Icon,
  variant,
}: {
  label: string
  value: string
  icon: typeof TrendingUp
  variant: 'success' | 'danger'
}) {
  return (
    <div className="premium-card p-4">
      <div className="flex items-center gap-2 mb-2">
        <div className={`p-1.5 rounded-lg border ${variant === 'success' ? 'bg-[#00E676]/10 border-[#00E676]/30' : 'bg-[#FF5252]/10 border-[#FF5252]/30'}`}>
          <Icon className={`h-3.5 w-3.5 ${variant === 'success' ? 'text-[#00E676]' : 'text-[#FF5252]'}`} />
        </div>
        <span className="text-[10px] text-slate-500 uppercase tracking-wider font-medium">{label}</span>
      </div>
      <p className={`text-base font-bold ${variant === 'success' ? 'text-[#00E676]' : 'text-[#FF5252]'} truncate`}>
        {value}
      </p>
    </div>
  )
}
