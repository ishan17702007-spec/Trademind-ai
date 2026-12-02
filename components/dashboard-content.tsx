'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { Trade, Account, DashboardStats, ChartDataPoint } from '@/lib/types/trading'
import { calculateStats, calculateEquityCurve, calculateDailyPnL, calculateWeeklyPnL, calculateMonthlyPnL } from '@/lib/analytics/calculations'
import { StatsCard } from '@/components/stats-card'
import { EquityChart } from '@/components/charts/equity-chart'
import { PnLChart } from '@/components/charts/pnl-chart'
import {
  TrendingUp,
  Target,
  Shield,
  BarChart3,
  DollarSign,
  Flame,
  Award,
  Brain,
  Lightbulb,
  AlertTriangle,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  TrendingDown,
  Clock,
  Zap,
} from 'lucide-react'

type PnLTab = 'daily' | 'weekly' | 'monthly'

export function DashboardContent() {
  const { user } = useAuth()
  const { selectedAccount, dateRange, refreshKey } = useFilters()
  const [trades, setTrades] = useState<Trade[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [equityData, setEquityData] = useState<ChartDataPoint[]>([])
  const [dailyPnL, setDailyPnL] = useState<ChartDataPoint[]>([])
  const [weeklyPnL, setWeeklyPnL] = useState<ChartDataPoint[]>([])
  const [monthlyPnL, setMonthlyPnL] = useState<ChartDataPoint[]>([])
  const [pnlTab, setPnlTab] = useState<PnLTab>('daily')

  useEffect(() => {
    if (user) {
      fetchData()
    }
  }, [user, refreshKey])

  useEffect(() => {
    if (trades.length > 0) {
      const filteredByAccount = selectedAccount === 'all'
        ? trades
        : trades.filter(t => t.account_id === selectedAccount)

      const start = dateRange.start
      const end = dateRange.end
      const filteredTrades = filteredByAccount.filter(t => {
        const openTime = new Date(t.open_time)
        return openTime >= start && openTime <= end
      })

      setStats(calculateStats(filteredTrades))
      setEquityData(calculateEquityCurve(filteredTrades))
      setDailyPnL(calculateDailyPnL(filteredTrades))
      setWeeklyPnL(calculateWeeklyPnL(filteredTrades))
      setMonthlyPnL(calculateMonthlyPnL(filteredTrades))
    }
  }, [trades, selectedAccount, dateRange])

  const fetchData = async () => {
    if (!user) return

    const { data: accountsData } = await supabase
      .from('accounts')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (accountsData) {
      setAccounts(accountsData)
    }

    const { data: tradesData } = await supabase
      .from('trades')
      .select(`
        *,
        account:accounts(*),
        notes:trade_notes(*)
      `)
      .eq('user_id', user.id)
      .order('open_time', { ascending: false })

    if (tradesData) {
      setTrades(tradesData as Trade[])
    }

    setLoading(false)
  }

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-screen">
        <div className="relative">
          <div className="animate-spin rounded-full h-16 w-16 border-2 border-[#273449] border-t-[#00E676]"></div>
          <div className="absolute inset-0 animate-ping rounded-full h-16 w-16 border border-[#00E676]/30"></div>
        </div>
      </div>
    )
  }

  if (accounts.length === 0) {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <div className="premium-card p-12 text-center">
          <div className="relative inline-flex items-center justify-center mb-8">
            <div className="absolute w-24 h-24 bg-[#00E676]/20 rounded-full animate-pulse"></div>
            <div className="relative w-20 h-20 bg-gradient-to-br from-[#00E676]/20 to-[#00E676]/5 rounded-full flex items-center justify-center border border-[#00E676]/30">
              <TrendingUp className="h-10 w-10 text-[#00E676]" />
            </div>
          </div>
          <h2 className="text-3xl font-bold text-white mb-3">Welcome to TradeMind AI</h2>
          <p className="text-slate-400 mb-8 max-w-md mx-auto text-base">
            Your AI-powered trading coach is ready. Upload your first trade history to unlock personalized insights and performance analytics.
          </p>
          <a
            href="/import"
            className="inline-flex items-center gap-2 bg-[#00E676] hover:bg-[#00E676]/90 text-[#0B0F19] px-8 py-3.5 rounded-xl font-semibold transition-all duration-200 shadow-lg shadow-[#00E676]/20 hover:shadow-[#00E676]/30 hover:scale-105"
          >
            Import Your Trades
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    )
  }

  const riskScore = stats ? Math.min(100, Math.max(0, 100 - (stats.profitFactor * 20) + ((100 - stats.winRate) * 0.3))) : 50

  const pnlData = pnlTab === 'daily' ? dailyPnL : pnlTab === 'weekly' ? weeklyPnL : monthlyPnL
  const pnlTitle = pnlTab === 'daily' ? 'Daily P&L' : pnlTab === 'weekly' ? 'Weekly P&L' : 'Monthly P&L'

  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Trading Dashboard</h1>
          <p className="text-slate-400 text-sm mt-1 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#273449] text-xs">
              <Flame className="h-3 w-3 text-[#F59E0B]" />
              {stats?.totalTrades || 0} trades
            </span>
            <span className="text-slate-600">•</span>
            {accounts.length} account{accounts.length > 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>Last updated</span>
          <span className="text-slate-400">{new Date().toLocaleTimeString()}</span>
        </div>
      </div>

      {stats && (
        <>
          {/* Top row: 4 key metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Net P&L */}
            <div className="premium-card p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-[#00E676]/10 border border-[#00E676]/30">
                    <DollarSign className="h-4 w-4 text-[#00E676]" />
                  </div>
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Net P&L</span>
                </div>
                <div className={cn(
                  'flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold',
                  stats.netProfit >= 0 ? 'bg-[#00E676]/10 text-[#00E676]' : 'bg-[#FF5252]/10 text-[#FF5252]'
                )}>
                  {stats.netProfit >= 0 ? (
                    <><ArrowUpRight className="h-2.5 w-2.5" /> Profit</>
                  ) : (
                    <><ArrowDownRight className="h-2.5 w-2.5" /> Loss</>
                  )}
                </div>
              </div>
              <p className={cn(
                'text-3xl font-bold tracking-tight',
                stats.netProfit >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'
              )}>
                {stats.netProfit >= 0 ? '+' : '-'}${Math.abs(stats.netProfit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Gross Profit: <span className="text-[#00E676] font-medium">+${stats.grossProfit.toLocaleString()}</span>
              </p>
            </div>

            {/* Total Loss — shown independently, not subtracted */}
            <div className="premium-card p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-[#FF5252]/10 border border-[#FF5252]/30">
                    <TrendingDown className="h-4 w-4 text-[#FF5252]" />
                  </div>
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Total Loss</span>
                </div>
              </div>
              <p className="text-3xl font-bold text-[#FF5252]">
                -${stats.grossLoss.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                From {Math.round(stats.totalTrades * (stats.lossRate / 100))} losing trades
              </p>
            </div>

            {/* Win Rate */}
            <StatsCard
              label="Win Rate"
              value={stats.winRate}
              type="percentage"
              icon={Target}
              variant={stats.winRate >= 50 ? 'success' : 'danger'}
              size="lg"
            />

            {/* Profit Factor */}
            <StatsCard
              label="Profit Factor"
              value={stats.profitFactor}
              type="ratio"
              icon={BarChart3}
              variant={stats.profitFactor >= 1 ? 'success' : 'danger'}
              size="lg"
            />
          </div>

          {/* Equity Curve — full width, proper */}
          <div className="premium-card p-5">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-[#3B82F6]/10 border border-[#3B82F6]/30">
                  <TrendingUp className="h-4 w-4 text-[#3B82F6]" />
                </div>
                <h2 className="text-sm font-semibold text-white">Equity Curve</h2>
              </div>
              {equityData.length > 0 && (
                <span className={cn(
                  'text-xs font-medium px-2 py-1 rounded-full',
                  stats.netProfit >= 0 ? 'bg-[#00E676]/10 text-[#00E676]' : 'bg-[#FF5252]/10 text-[#FF5252]'
                )}>
                  {equityData.length} data points
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Cumulative profit/loss over time, starting from zero
            </p>
            {equityData.length > 0 ? (
              <EquityChart data={equityData} />
            ) : (
              <div className="h-[340px] flex items-center justify-center">
                <p className="text-slate-600 text-sm">No equity data for this period</p>
              </div>
            )}
          </div>

          {/* P&L Charts — tabbed into one card */}
          <div className="premium-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30">
                  <BarChart3 className="h-4 w-4 text-[#F59E0B]" />
                </div>
                <h2 className="text-sm font-semibold text-white">P&L Breakdown</h2>
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-[#0B0F19] rounded-lg border border-[#273449]">
                {(['daily', 'weekly', 'monthly'] as PnLTab[]).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setPnlTab(tab)}
                    className={cn(
                      'px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-200',
                      pnlTab === tab
                        ? 'bg-[#00E676]/15 text-[#00E676]'
                        : 'text-slate-500 hover:text-slate-300'
                    )}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            {pnlData.length > 0 ? (
              <PnLChart data={pnlData} title={pnlTitle} />
            ) : (
              <div className="h-[300px] flex items-center justify-center">
                <p className="text-slate-600 text-sm">No {pnlTab} P&L data for this period</p>
              </div>
            )}
          </div>

          {/* Secondary stats row */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatsCard
              label="Total Trades"
              value={stats.totalTrades}
              type="number"
              icon={BarChart3}
              size="sm"
            />
            <StatsCard
              label="Winning"
              value={Math.round(stats.totalTrades * (stats.winRate / 100))}
              type="number"
              icon={TrendingUp}
              variant="success"
              size="sm"
            />
            <StatsCard
              label="Losing"
              value={Math.round(stats.totalTrades * (stats.lossRate / 100))}
              type="number"
              icon={TrendingDown}
              variant="danger"
              size="sm"
            />
            <StatsCard
              label="Largest Win"
              value={stats.largestWinner}
              type="currency"
              variant="success"
              size="sm"
            />
            <StatsCard
              label="Largest Loss"
              value={stats.largestLoser}
              type="currency"
              variant="danger"
              size="sm"
            />
            <StatsCard
              label="Avg Duration"
              value={stats.averageDuration}
              type="duration"
              icon={Clock}
              size="sm"
            />
          </div>

          {/* Bottom row: Risk Score, AI Coach, Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Risk Score */}
            <div className="premium-card p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30">
                    <Shield className="h-4 w-4 text-[#F59E0B]" />
                  </div>
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Risk Score</span>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <div className="h-2.5 bg-[#273449] rounded-full overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        riskScore >= 70 ? 'bg-gradient-to-r from-[#FF5252] to-[#F59E0B]' :
                        riskScore >= 40 ? 'bg-gradient-to-r from-[#F59E0B] to-[#00E676]' :
                        'bg-[#00E676]'
                      )}
                      style={{ width: `${riskScore}%` }}
                    />
                  </div>
                </div>
                <span className={cn(
                  'text-xl font-bold',
                  riskScore >= 70 ? 'text-[#FF5252]' :
                  riskScore >= 40 ? 'text-[#F59E0B]' :
                  'text-[#00E676]'
                )}>
                  {Math.round(riskScore)}
                </span>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                {riskScore >= 70 ? 'High risk profile — consider reducing position sizes' :
                 riskScore >= 40 ? 'Moderate risk — maintain discipline' :
                 'Low risk profile — good risk management'}
              </p>
            </div>

            {/* AI Coach Summary */}
            <div className="premium-card p-5 border-[#8B5CF6]/20">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-[#8B5CF6]/15 border border-[#8B5CF6]/30">
                    <Brain className="h-4 w-4 text-[#8B5CF6]" />
                  </div>
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">AI Coach</span>
                </div>
                <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6] animate-pulse" />
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                {stats.netProfit >= 0 && stats.winRate >= 50
                  ? "Strong performance this period. Your win rate is healthy and profitability is positive. Focus on maintaining consistency and scaling winning positions."
                  : stats.netProfit >= 0
                  ? "Profitable but win rate needs attention. Consider tightening entry criteria and review losing trades for common patterns."
                  : stats.winRate >= 50
                  ? "Positive win rate but overall losses. Your average loss exceeds average win. Focus on cutting losses earlier and letting winners run."
                  : "Challenging period. Both win rate and profitability need attention. Review your trading plan, reduce position sizes, and focus on process."}
              </p>
            </div>

            {/* Insights */}
            <div className="premium-card p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-[#3B82F6]/10 border border-[#3B82F6]/30">
                    <Lightbulb className="h-4 w-4 text-[#3B82F6]" />
                  </div>
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">Insights</span>
                </div>
                <a href="/patterns" className="text-[10px] text-[#3B82F6] hover:underline">View All</a>
              </div>
              <div className="space-y-2.5">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#00E676] mt-0.5 shrink-0" />
                  <p className="text-xs text-slate-400">
                    {stats.averageLoser > 0
                      ? `Avg winner exceeds avg loser by ${((stats.averageWinner / stats.averageLoser) * 100 - 100).toFixed(0)}%`
                      : 'No losing trades to compare'}
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B] mt-0.5 shrink-0" />
                  <p className="text-xs text-slate-400">
                    {stats.consecutiveLosses > 3
                      ? `${stats.consecutiveLosses} consecutive losses — review risk management`
                      : 'Consecutive loss management within limits'}
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <Award className="h-3.5 w-3.5 text-[#8B5CF6] mt-0.5 shrink-0" />
                  <p className="text-xs text-slate-400">Largest winner: ${stats.largestWinner.toLocaleString()}</p>
                </div>
                <div className="flex items-start gap-2">
                  <Zap className="h-3.5 w-3.5 text-[#F59E0B] mt-0.5 shrink-0" />
                  <p className="text-xs text-slate-400">
                    Commissions paid: ${Math.abs(stats.totalCommissions).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Final row: Avg Winner/Loser & Streaks */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatsCard
              label="Avg Winner"
              value={stats.averageWinner}
              type="currency"
              variant="success"
            />
            <StatsCard
              label="Avg Loser"
              value={stats.averageLoser}
              type="currency"
              variant="danger"
            />
            <StatsCard
              label="Max Win Streak"
              value={stats.consecutiveWins}
              type="number"
              icon={Flame}
              variant="success"
            />
            <StatsCard
              label="Max Loss Streak"
              value={stats.consecutiveLosses}
              type="number"
              icon={AlertTriangle}
              variant="danger"
            />
          </div>
        </>
      )}
    </div>
  )
}

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}
