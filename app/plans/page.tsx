'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { supabase } from '@/lib/supabase/client'
import { Trade } from '@/lib/types/trading'
import { AppShell } from '@/components/app-shell'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  subWeeks,
  subMonths,
  isWithinInterval,
  addDays,
  addWeeks
} from 'date-fns'
import {
  Target,
  Calendar,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  ArrowUpRight,
  ListChecks,
  Goal,
  Flag,
  Zap,
  Clock
} from 'lucide-react'

// Simple progress bar component
function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={`h-2 w-full bg-slate-700 rounded-full overflow-hidden ${className || ''}`}>
      <div
        className="h-full bg-emerald-500 transition-all duration-300"
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

export default function PlansPage() {
  const { user } = useAuth()
  const { selectedAccount, dateRange, refreshKey } = useFilters()
  const [trades, setTrades] = useState<Trade[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (user) {
      fetchTrades()
    }
  }, [user, selectedAccount, dateRange])

  const fetchTrades = async () => {
    try {
      let query = supabase
        .from('trades')
        .select('*, account:accounts(*)')
        .eq('user_id', user!.id)
        .gte('open_time', dateRange.start.toISOString())
        .lte('open_time', dateRange.end.toISOString())
        .order('open_time', { ascending: false })

      if (selectedAccount !== 'all') {
        query = query.eq('account_id', selectedAccount)
      }

      const { data, error } = await query

      if (error) throw error
      setTrades(data || [])
    } catch (error) {
      console.error('Error fetching trades:', error)
    } finally {
      setLoading(false)
    }
  }

  const { weeklyPlan, monthlyPlan, recoveryPlan, improvementRoadmap } = useMemo(() => {
    if (trades.length < 5) return { weeklyPlan: null, monthlyPlan: null, recoveryPlan: null, improvementRoadmap: [] }

    // Analysis helpers
    const sortedTrades = [...trades].sort((a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime())

    // Weekly performance
    const lastWeekStart = startOfWeek(subWeeks(new Date(), 1))
    const lastWeekEnd = endOfWeek(subWeeks(new Date(), 1))
    const lastWeekTrades = trades.filter(t =>
      isWithinInterval(new Date(t.open_time), { start: lastWeekStart, end: lastWeekEnd })
    )

    // Monthly performance
    const lastMonthStart = startOfMonth(subMonths(new Date(), 1))
    const lastMonthEnd = endOfMonth(subMonths(new Date(), 1))
    const lastMonthTrades = trades.filter(t =>
      isWithinInterval(new Date(t.open_time), { start: lastMonthStart, end: lastMonthEnd })
    )

    // Drawdown calculation
    let peak = 0
    let currentEquity = 0
    let currentDrawdown = 0
    let maxDrawdown = 0

    for (const trade of sortedTrades) {
      currentEquity += trade.profit
      if (currentEquity > peak) peak = currentEquity
      if (peak > 0) {
        const dd = ((peak - currentEquity) / peak) * 100
        currentDrawdown = dd
        if (dd > maxDrawdown) maxDrawdown = dd
      }
    }

    // Win rate
    const winners = trades.filter(t => t.profit > 0)
    const winRate = (winners.length / trades.length) * 100

    // Best/worst patterns
    const dayPerformance = new Map<string, { count: number, pnl: number }>()
    const symbolPerformance = new Map<string, { count: number, pnl: number }>()
    const sessionPerformance = new Map<string, { count: number, pnl: number }>()

    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

    trades.forEach(trade => {
      // Days
      const day = dayNames[new Date(trade.open_time).getDay()]
      const dayData = dayPerformance.get(day) || { count: 0, pnl: 0 }
      dayPerformance.set(day, { count: dayData.count + 1, pnl: dayData.pnl + trade.profit })

      // Symbols
      const symData = symbolPerformance.get(trade.symbol) || { count: 0, pnl: 0 }
      symbolPerformance.set(trade.symbol, { count: symData.count + 1, pnl: symData.pnl + trade.profit })

      // Sessions
      const hour = new Date(trade.open_time).getUTCHours()
      let session = 'Off-Hours'
      if (hour >= 7 && hour < 16) session = 'London'
      else if (hour >= 13 && hour < 22) session = 'New York'
      else if (hour >= 0 && hour < 9) session = 'Asian'

      const sessData = sessionPerformance.get(session) || { count: 0, pnl: 0 }
      sessionPerformance.set(session, { count: sessData.count + 1, pnl: sessData.pnl + trade.profit })
    })

    const bestDay = Array.from(dayPerformance.entries())
      .filter(([_, d]) => d.count >= 3)
      .sort((a, b) => b[1].pnl - a[1].pnl)[0]

    const worstDay = Array.from(dayPerformance.entries())
      .filter(([_, d]) => d.count >= 3)
      .sort((a, b) => a[1].pnl - b[1].pnl)[0]

    const bestSymbol = Array.from(symbolPerformance.entries())
      .filter(([_, d]) => d.count >= 3)
      .sort((a, b) => b[1].pnl - a[1].pnl)[0]

    const worstSymbol = Array.from(symbolPerformance.entries())
      .filter(([_, d]) => d.count >= 3)
      .sort((a, b) => a[1].pnl - b[1].pnl)[0]

    const bestSession = Array.from(sessionPerformance.entries())
      .filter(([_, d]) => d.count >= 3)
      .sort((a, b) => b[1].pnl - a[1].pnl)[0]

    // Behavior analysis
    const lotSizes = trades.map(t => t.lot_size)
    const avgLot = lotSizes.reduce((a, b) => a + b, 0) / lotSizes.length
    const lotVariance = Math.sqrt(lotSizes.reduce((s, l) => s + Math.pow(l - avgLot, 2), 0) / lotSizes.length)

    const tradingDays = new Set(trades.map(t => format(new Date(t.open_time), 'yyyy-MM-dd'))).size
    const avgTradesPerDay = trades.length / tradingDays

    // ===== WEEKLY PLAN =====
    const weeklyStrengths: string[] = []
    const weeklyWeaknesses: string[] = []
    const weeklyFocusAreas: string[] = []
    const weeklyRules: string[] = []

    if (winRate >= 55) weeklyStrengths.push('Solid trade selection with above-average win rate')
    else weeklyWeaknesses.push('Win rate below 55% indicates entry timing issues')

    if (bestSession) {
      weeklyStrengths.push(`${bestSession[0]} session is your strongest`)
      weeklyFocusAreas.push(`Maximize trades during ${bestSession[0]} session`)
      weeklyRules.push(`Prioritize ${bestSession[0]} session setups`)
    }

    if (worstDay && worstDay[1].pnl < 0) {
      weeklyWeaknesses.push(`${worstDay[0]}s show negative expectancy`)
      weeklyRules.push(`Reduce activity on ${worstDay[0]}s`)
    }

    if (avgTradesPerDay > 5) {
      weeklyWeaknesses.push(`Trading ${avgTradesPerDay.toFixed(1)} times per day - potential overtrading`)
      weeklyRules.push(`Maximum 5 trades per day`)
    }

    if (lotVariance > avgLot * 0.5) {
      weeklyWeaknesses.push('Inconsistent position sizing')
      weeklyRules.push('Use fixed lot size: ' + avgLot.toFixed(2))
    }

    if (currentDrawdown > 5) {
      weeklyFocusAreas.push('Capital preservation mode - reduce risk')
      weeklyRules.push('Stop after 3 consecutive losses')
    }

    if (bestSymbol) {
      weeklyFocusAreas.push(`Focus on ${bestSymbol[0]} - your best performer`)
      weeklyRules.push(`Include ${bestSymbol[0]} in daily watchlist`)
    }

    if (worstSymbol && worstSymbol[1].pnl < 0) {
      weeklyRules.push(`Review or avoid ${worstSymbol[0]}`)
    }

    if (weeklyRules.length === 0) {
      weeklyRules.push('Continue current approach')
      weeklyRules.push('Document your setups')
    }

    const weeklyPlan = {
      strengths: weeklyStrengths,
      weaknesses: weeklyWeaknesses,
      focusAreas: weeklyFocusAreas,
      rules: weeklyRules,
      currentSituation: currentDrawdown > 10 ? 'In drawdown - capital preservation mode' : 'Building capital - focus on consistency'
    }

    // ===== MONTHLY PLAN =====
    const monthlyNetPnL = lastMonthTrades.reduce((sum, t) => sum + t.profit, 0)
    const monthlyWinRate = lastMonthTrades.length > 0
      ? (lastMonthTrades.filter(t => t.profit > 0).length / lastMonthTrades.length) * 100
      : 0

    const profitGoal = Math.max(100, Math.abs(monthlyNetPnL) * 1.5)
    const riskGoal = 'Limit drawdown to under 10%'
    const disciplineGoal = 'Complete all trading journal entries'
    const habitGoal = 'Trade only during profitable sessions'

    const monthlyGoals = {
      profitGoal: `Target: +${profitGoal.toFixed(0)} this month`,
      riskGoal,
      disciplineGoal,
      habitGoal
    }

    // Progress tracking
    const monthStart = startOfMonth(new Date())
    const monthEnd = endOfMonth(new Date())
    const thisMonthTrades = trades.filter(t =>
      isWithinInterval(new Date(t.open_time), { start: monthStart, end: monthEnd })
    )
    const thisMonthPnL = thisMonthTrades.reduce((sum, t) => sum + t.profit, 0)
    const profitProgress = Math.min(100, (thisMonthPnL / profitGoal) * 100)

    const monthlyPlan = {
      goals: monthlyGoals,
      progress: {
        profitCurrent: thisMonthPnL,
        profitTarget: profitGoal,
        profitProgress,
        tradesThisMonth: thisMonthTrades.length
      },
      trackProgress: [
        { metric: 'P&L Progress', value: profitProgress, status: profitProgress >= 50 ? 'on-track' : 'behind' },
        { metric: 'Trades Taken', value: thisMonthTrades.length, status: thisMonthTrades.length > 0 ? 'on-track' : 'pending' }
      ]
    }

    // ===== RECOVERY PLAN =====
    let recoveryPlan = null

    if (currentDrawdown > 5) {
      const recoveryPhases = []
      const weeksNeeded = Math.ceil(Math.abs(currentDrawdown) / 5)

      recoveryPhases.push({
        week: 1,
        focus: 'Capital Preservation',
        steps: [
          'Reduce position size by 50%',
          'Only take A+ setups',
          'Maximum 3 trades per day',
          'Stop trading after 2 losses'
        ]
      })

      recoveryPhases.push({
        week: 2,
        focus: 'Rebuild Confidence',
        steps: [
          'Resume normal position sizing',
          'Focus only on profitable symbols',
          'Maximum 4 trades per day',
          'Complete journal for every trade'
        ]
      })

      if (currentDrawdown > 10) {
        recoveryPhases.push({
          week: 3,
          focus: 'Return to Normal',
          steps: [
            'Review all trades from recovery period',
            'Identify what changed',
            'Consider position size increase if profitable',
            'Lock in lessons learned'
          ]
        })
      }

      // Identify main cause
      let mainCause = 'Market conditions'
      if (avgTradesPerDay > 6) mainCause = 'Overtrading'
      else if (lotVariance > avgLot * 0.5) mainCause = 'Inconsistent risk management'
      else if (worstDay && worstDay[1].pnl < 0) mainCause = `${worstDay[0]} underperformance`
      else if (worstSymbol && worstSymbol[1].pnl < 0) mainCause = `${worstSymbol[0]} losses`

      recoveryPlan = {
        currentDrawdown,
        mainCause,
        recoveryPhases,
        estimatedRecovery: `${weeksNeeded}-${weeksNeeded + 2} weeks`
      }
    }

    // ===== IMPROVEMENT ROADMAP =====
    const roadmapItems: { priority: number; action: string; expectedImprovement: string; effort: string }[] = []

    if (worstDay && worstDay[1].pnl < 0) {
      roadmapItems.push({
        priority: 1,
        action: `Stop trading on ${worstDay[0]}s`,
        expectedImprovement: '+12% monthly P&L',
        effort: 'Low'
      })
    }

    if (lotVariance > avgLot * 0.3) {
      roadmapItems.push({
        priority: 2,
        action: 'Standardize position sizing',
        expectedImprovement: '+8% consistency',
        effort: 'Medium'
      })
    }

    if (avgTradesPerDay > 5) {
      roadmapItems.push({
        priority: 3,
        action: 'Limit to 5 trades per day',
        expectedImprovement: '+15% win rate',
        effort: 'Low'
      })
    }

    if (worstSymbol && worstSymbol[1].pnl < 0) {
      roadmapItems.push({
        priority: 4,
        action: `Eliminate or reduce ${worstSymbol[0]} trades`,
        expectedImprovement: '+10% P&L',
        effort: 'Low'
      })
    }

    if (!bestSession) {
      roadmapItems.push({
        priority: 5,
        action: 'Trade only during overlap sessions',
        expectedImprovement: '+5% win rate',
        effort: 'Medium'
      })
    }

    if (roadmapItems.length === 0) {
      roadmapItems.push({
        priority: 1,
        action: 'Document your winning strategy',
        expectedImprovement: 'Long-term consistency',
        effort: 'Low'
      })
    }

    return {
      weeklyPlan,
      monthlyPlan,
      recoveryPlan,
      improvementRoadmap: roadmapItems.sort((a, b) => a.priority - b.priority)
    }
  }, [trades])

  if (loading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
        </div>
      </AppShell>
    )
  }

  if (trades.length < 5) {
    return (
      <AppShell>
        <div className="p-8">
          <div className="max-w-7xl mx-auto">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-12 text-center">
                <Target className="h-16 w-16 text-slate-600 mx-auto mb-4" />
                <h2 className="text-xl font-bold text-white mb-2">Need More Data</h2>
                <p className="text-slate-400">Import at least 5 trades to generate plans</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className="p-4 md:p-8">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-3">
              <Target className="h-7 w-7 text-emerald-500" />
              Plan Center
            </h1>
            <p className="text-slate-400 mt-1">AI-generated plans for your trading future</p>
          </div>
        </div>

        {/* Plans Tabs */}
        <Tabs defaultValue="weekly" className="space-y-4">
          <TabsList className="bg-slate-800/50 border-slate-700">
            <TabsTrigger value="weekly" className="text-white data-[state=active]:bg-emerald-500/20">
              <Calendar className="h-4 w-4 mr-2" />
              Weekly Plan
            </TabsTrigger>
            <TabsTrigger value="monthly" className="text-white data-[state=active]:bg-emerald-500/20">
              <Goal className="h-4 w-4 mr-2" />
              Monthly Plan
            </TabsTrigger>
            {recoveryPlan && (
              <TabsTrigger value="recovery" className="text-white data-[state=active]:bg-emerald-500/20">
                <TrendingUp className="h-4 w-4 mr-2" />
                Recovery Plan
              </TabsTrigger>
            )}
            <TabsTrigger value="roadmap" className="text-white data-[state=active]:bg-emerald-500/20">
              <Flag className="h-4 w-4 mr-2" />
              Improvement Roadmap
            </TabsTrigger>
          </TabsList>

          {/* Weekly Plan */}
          <TabsContent value="weekly" className="space-y-4">
            {weeklyPlan && (
              <>
                {/* Current Situation */}
                <Card className="bg-slate-800/50 border-slate-700">
                  <CardHeader>
                    <CardTitle className="text-lg text-white flex items-center gap-2">
                      <Zap className="h-5 w-5 text-yellow-500" />
                      Current Situation
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-slate-300">{weeklyPlan.currentSituation}</p>
                  </CardContent>
                </Card>

                {/* Strengths & Weaknesses */}
                <div className="grid md:grid-cols-2 gap-4">
                  <Card className="bg-emerald-500/5 border-emerald-500/30">
                    <CardHeader>
                      <CardTitle className="text-lg text-emerald-400 flex items-center gap-2">
                        <CheckCircle className="h-5 w-5" />
                        Strengths
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {weeklyPlan.strengths.length > 0 ? weeklyPlan.strengths.map((s, i) => (
                          <li key={i} className="flex items-start gap-2 text-slate-300">
                            <ArrowUpRight className="h-4 w-4 text-emerald-400 mt-1 flex-shrink-0" />
                            {s}
                          </li>
                        )) : (
                          <li className="text-slate-500">Upload more trades to identify strengths</li>
                        )}
                      </ul>
                    </CardContent>
                  </Card>

                  <Card className="bg-red-500/5 border-red-500/30">
                    <CardHeader>
                      <CardTitle className="text-lg text-red-400 flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5" />
                        Weaknesses
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {weeklyPlan.weaknesses.length > 0 ? weeklyPlan.weaknesses.map((w, i) => (
                          <li key={i} className="flex items-start gap-2 text-slate-300">
                            <TrendingDown className="h-4 w-4 text-red-400 mt-1 flex-shrink-0" />
                            {w}
                          </li>
                        )) : (
                          <li className="text-slate-500">No significant weaknesses detected</li>
                        )}
                      </ul>
                    </CardContent>
                  </Card>
                </div>

                {/* Focus Areas */}
                <Card className="bg-slate-800/50 border-slate-700">
                  <CardHeader>
                    <CardTitle className="text-lg text-white flex items-center gap-2">
                      <Target className="h-5 w-5 text-blue-500" />
                      Focus Areas for Next Week
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {weeklyPlan.focusAreas.length > 0 ? weeklyPlan.focusAreas.map((f, i) => (
                        <li key={i} className="flex items-center gap-2 text-slate-300 p-2 bg-slate-700/30 rounded">
                          <Target className="h-4 w-4 text-blue-400" />
                          {f}
                        </li>
                      )) : (
                        <li className="text-slate-500 p-2 bg-slate-700/30 rounded">Focus on consistent execution</li>
                      )}
                    </ul>
                  </CardContent>
                </Card>

                {/* Rules for Next Week */}
                <Card className="bg-emerald-500/10 border-emerald-500/30">
                  <CardHeader>
                    <CardTitle className="text-lg text-white flex items-center gap-2">
                      <ListChecks className="h-5 w-5 text-emerald-500" />
                      Rules For Next Week
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid md:grid-cols-2 gap-3">
                      {weeklyPlan.rules.map((rule, i) => (
                        <div key={i} className="flex items-center gap-3 p-3 bg-slate-800/50 rounded-lg">
                          <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-sm">
                            {i + 1}
                          </div>
                          <span className="text-white">{rule}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          {/* Monthly Plan */}
          <TabsContent value="monthly" className="space-y-4">
            {monthlyPlan && (
              <>
                {/* Monthly Goals */}
                <Card className="bg-slate-800/50 border-slate-700">
                  <CardHeader>
                    <CardTitle className="text-lg text-white flex items-center gap-2">
                      <Goal className="h-5 w-5 text-emerald-500" />
                      Monthly Goals
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="p-4 bg-emerald-500/5 border border-emerald-500/30 rounded-lg">
                        <p className="text-slate-400 text-sm">Profit Goal</p>
                        <p className="text-emerald-400 font-bold text-lg">{monthlyPlan.goals.profitGoal}</p>
                      </div>
                      <div className="p-4 bg-red-500/5 border border-red-500/30 rounded-lg">
                        <p className="text-slate-400 text-sm">Risk Goal</p>
                        <p className="text-red-400 font-bold text-lg">{monthlyPlan.goals.riskGoal}</p>
                      </div>
                      <div className="p-4 bg-blue-500/5 border border-blue-500/30 rounded-lg">
                        <p className="text-slate-400 text-sm">Discipline Goal</p>
                        <p className="text-blue-400 font-bold text-lg">{monthlyPlan.goals.disciplineGoal}</p>
                      </div>
                      <div className="p-4 bg-yellow-500/5 border border-yellow-500/30 rounded-lg">
                        <p className="text-slate-400 text-sm">Habit Goal</p>
                        <p className="text-yellow-400 font-bold text-lg">{monthlyPlan.goals.habitGoal}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Progress Tracking */}
                <Card className="bg-slate-800/50 border-slate-700">
                  <CardHeader>
                    <CardTitle className="text-lg text-white flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-slate-400" />
                      Progress Tracking
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-slate-400">Profit Progress</span>
                        <span className={`font-bold ${
                          monthlyPlan.progress.profitProgress >= 50 ? 'text-emerald-400' : 'text-yellow-400'
                        }`}>
                          {monthlyPlan.progress.profitProgress >= 0 ? '+' : ''}{monthlyPlan.progress.profitCurrent.toFixed(2)}
                          {' / '}+{monthlyPlan.progress.profitTarget.toFixed(0)}
                        </span>
                      </div>
                      <ProgressBar
                        value={Math.max(0, monthlyPlan.progress.profitProgress)}
                        className="h-3"
                      />
                      <p className="text-xs text-slate-500 mt-1">
                        {monthlyPlan.progress.profitProgress.toFixed(0)}% of monthly target
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-slate-700/30 rounded-lg p-4">
                        <p className="text-slate-400 text-sm">Trades This Month</p>
                        <p className="text-2xl font-bold text-white">{monthlyPlan.progress.tradesThisMonth}</p>
                      </div>
                      <div className="bg-slate-700/30 rounded-lg p-4">
                        <p className="text-slate-400 text-sm">Status</p>
                        <Badge className={
                          monthlyPlan.progress.profitProgress >= 50 ? 'bg-emerald-500/20 text-emerald-400' : 'bg-yellow-500/20 text-yellow-400'
                        }>
                          {monthlyPlan.progress.profitProgress >= 50 ? 'On Track' : 'Behind Target'}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          {/* Recovery Plan */}
          {recoveryPlan && (
            <TabsContent value="recovery" className="space-y-4">
              {/* Drawdown Alert */}
              <Card className="bg-red-500/10 border-red-500/50">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-red-400 font-medium">Current Drawdown</p>
                      <p className="text-3xl font-bold text-white">{recoveryPlan.currentDrawdown.toFixed(1)}%</p>
                    </div>
                    <div className="text-right">
                      <p className="text-slate-400">Estimated Recovery</p>
                      <p className="text-xl font-bold text-yellow-400">{recoveryPlan.estimatedRecovery}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Main Cause */}
              <Card className="bg-slate-800/50 border-slate-700">
                <CardHeader>
                  <CardTitle className="text-lg text-white flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-yellow-500" />
                    Main Cause of Drawdown
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl text-yellow-400">{recoveryPlan.mainCause}</p>
                </CardContent>
              </Card>

              {/* Recovery Phases */}
              <div className="space-y-4">
                {recoveryPlan.recoveryPhases.map((phase, idx) => (
                  <Card key={idx} className="bg-slate-800/50 border-slate-700">
                    <CardHeader>
                      <CardTitle className="text-lg text-white flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
                          {phase.week}
                        </div>
                        <span>{phase.focus}</span>
                        <Badge className="ml-auto bg-slate-700 text-slate-300">Week {phase.week}</Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {phase.steps.map((step, i) => (
                          <li key={i} className="flex items-center gap-3 p-2 bg-slate-700/30 rounded">
                            <CheckCircle className="h-4 w-4 text-emerald-400" />
                            <span className="text-slate-300">{step}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>
          )}

          {/* Improvement Roadmap */}
          <TabsContent value="roadmap" className="space-y-4">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardHeader>
                <CardTitle className="text-lg text-white flex items-center gap-2">
                  <Flag className="h-5 w-5 text-blue-500" />
                  Improvement Roadmap
                </CardTitle>
                <p className="text-sm text-slate-400">Ranked by expected impact on performance</p>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {improvementRoadmap.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-4 p-4 bg-slate-700/30 rounded-lg hover:bg-slate-700/50 transition-colors">
                      <div className="w-12 h-12 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-xl flex-shrink-0">
                        {item.priority}
                      </div>
                      <div className="flex-1">
                        <p className="text-white font-medium">{item.action}</p>
                        <p className="text-emerald-400 text-sm mt-1">
                          Expected Improvement: {item.expectedImprovement}
                        </p>
                      </div>
                      <Badge className={
                        item.effort === 'Low' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-yellow-500/20 text-yellow-400'
                      }>
                        {item.effort} Effort
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
        </div>
      </div>
    </AppShell>
  )
}
