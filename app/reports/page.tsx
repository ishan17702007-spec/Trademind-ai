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
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  subDays,
  subWeeks,
  subMonths,
  isWithinInterval,
  eachDayOfInterval,
  eachWeekOfInterval,
  parseISO
} from 'date-fns'
import {
  FileText,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  Target,
  Award,
  Calendar,
  Clock,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react'

interface DailyReport {
  date: Date
  trades: Trade[]
  netPnL: number
  winRate: number
  tradeCount: number
  bestTrade: Trade | null
  worstTrade: Trade | null
  grade: string
  strengths: string[]
  weaknesses: string[]
  mistakes: string[]
  actionPlan: string[]
}

interface WeeklyReport {
  weekStart: Date
  trades: Trade[]
  netPnL: number
  winRate: number
  tradeCount: number
  bestDay: { date: string; pnl: number } | null
  worstDay: { date: string; pnl: number } | null
  bestSymbol: string
  worstSymbol: string
  topStrength: string
  topWeakness: string
  behaviorAnalysis: string[]
  actionPlan: string[]
}

interface MonthlyReport {
  month: Date
  trades: Trade[]
  netPnL: number
  winRate: number
  tradeCount: number
  overallGrade: string
  strongestHabit: string
  weakestHabit: string
  bestSetup: string
  worstSetup: string
  riskReview: string[]
  disciplineReview: string[]
  actionPlan: string[]
}

export default function ReportsPage() {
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

  const dailyReports = useMemo(() => {
    if (trades.length === 0) return []

    const reports: DailyReport[] = []
    const last7Days = Array.from({ length: 7 }, (_, i) => subDays(new Date(), i))

    for (const day of last7Days) {
      const dayStart = startOfDay(day)
      const dayEnd = endOfDay(day)

      const dayTrades = trades.filter(t =>
        isWithinInterval(new Date(t.open_time), { start: dayStart, end: dayEnd })
      )

      if (dayTrades.length === 0) continue

      const winners = dayTrades.filter(t => t.profit > 0)
      const netPnL = dayTrades.reduce((sum, t) => sum + t.profit, 0)
      const winRate = (winners.length / dayTrades.length) * 100

      const sortedByPnl = [...dayTrades].sort((a, b) => b.profit - a.profit)
      const bestTrade = sortedByPnl[0] || null
      const worstTrade = sortedByPnl[sortedByPnl.length - 1] || null

      // Calculate grade
      let score = 50
      if (winRate >= 60) score += 20
      else if (winRate >= 50) score += 10
      else score -= 15

      if (netPnL > 100) score += 15
      else if (netPnL > 0) score += 5
      else if (netPnL < -100) score -= 15

      const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F'

      // Generate insights
      const strengths: string[] = []
      const weaknesses: string[] = []
      const mistakes: string[] = []
      const actionPlan: string[] = []

      if (winRate >= 60) strengths.push('High win rate shows good setup selection')
      if (netPnL > 0 && dayTrades.length <= 5) strengths.push('Disciplined trade count')
      if (dayTrades.every(t => t.lot_size > 0)) {
        const avgLot = dayTrades.reduce((s, t) => s + t.lot_size, 0) / dayTrades.length
        const variance = dayTrades.reduce((s, t) => s + Math.abs(t.lot_size - avgLot), 0) / dayTrades.length
        if (variance < avgLot * 0.3) strengths.push('Consistent position sizing')
      }

      if (dayTrades.length > 7) {
        weaknesses.push('Potential overtrading')
        actionPlan.push('Limit tomorrow to maximum 5 trades')
      }

      if (winRate < 40 && dayTrades.length > 3) {
        weaknesses.push('Low win rate on multiple attempts')
        actionPlan.push('Review entry criteria before tomorrow')
      }

      if (netPnL < 0 && winRate > 50) {
        mistakes.push('Winners smaller than losers')
        actionPlan.push('Focus on risk-reward ratio tomorrow')
      }

      // Check for revenge trading
      const sortedTrades = [...dayTrades].sort((a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime())
      let revengeCount = 0
      for (let i = 1; i < sortedTrades.length; i++) {
        if (sortedTrades[i - 1].profit < 0 && sortedTrades[i].lot_size > sortedTrades[i - 1].lot_size * 1.3) {
          revengeCount++
        }
      }
      if (revengeCount > 0) {
        mistakes.push(`Increased lot size after ${revengeCount} losing trades`)
        actionPlan.push('Never increase size after a loss')
      }

      if (actionPlan.length === 0) {
        actionPlan.push('Continue current approach with focus on consistency')
      }

      reports.push({
        date: day,
        trades: dayTrades,
        netPnL,
        winRate,
        tradeCount: dayTrades.length,
        bestTrade,
        worstTrade,
        grade,
        strengths,
        weaknesses,
        mistakes,
        actionPlan
      })
    }

    return reports
  }, [trades])

  const weeklyReports = useMemo(() => {
    if (trades.length === 0) return []

    const reports: WeeklyReport[] = []
    const last4Weeks = Array.from({ length: 4 }, (_, i) => subWeeks(new Date(), i))

    for (const weekStart of last4Weeks) {
      const weekStartDay = startOfWeek(weekStart)
      const weekEndDay = endOfWeek(weekStart)

      const weekTrades = trades.filter(t =>
        isWithinInterval(new Date(t.open_time), { start: weekStartDay, end: weekEndDay })
      )

      if (weekTrades.length === 0) continue

      const winners = weekTrades.filter(t => t.profit > 0)
      const netPnL = weekTrades.reduce((sum, t) => sum + t.profit, 0)
      const winRate = (winners.length / weekTrades.length) * 100

      // Best and worst day
      const daysMap = new Map<string, number>()
      weekTrades.forEach(t => {
        const day = format(new Date(t.open_time), 'EEEE')
        daysMap.set(day, (daysMap.get(day) || 0) + t.profit)
      })

      const daysArray = Array.from(daysMap.entries()).map(([date, pnl]) => ({ date, pnl }))
      const bestDayData = daysArray.length > 0
        ? daysArray.reduce((best, curr) => curr.pnl > best.pnl ? curr : best, daysArray[0])
        : null
      const worstDayData = daysArray.length > 0
        ? daysArray.reduce((worst, curr) => curr.pnl < worst.pnl ? curr : worst, daysArray[0])
        : null

      // Best and worst symbol
      const symbolMap = new Map<string, { count: number, pnl: number }>()
      weekTrades.forEach(t => {
        const current = symbolMap.get(t.symbol) || { count: 0, pnl: 0 }
        symbolMap.set(t.symbol, { count: current.count + 1, pnl: current.pnl + t.profit })
      })

      let bestSymbol = ''
      let worstSymbol = ''
      let bestSymbolPnl = -Infinity
      let worstSymbolPnl = Infinity

      symbolMap.forEach((data, symbol) => {
        if (data.count >= 2) {
          if (data.pnl > bestSymbolPnl) {
            bestSymbolPnl = data.pnl
            bestSymbol = symbol
          }
          if (data.pnl < worstSymbolPnl) {
            worstSymbolPnl = data.pnl
            worstSymbol = symbol
          }
        }
      })

      // Behavior analysis
      const behaviorAnalysis: string[] = []
      const avgTradesPerDay = weekTrades.length / 7
      if (avgTradesPerDay > 5) behaviorAnalysis.push(`High activity: ${avgTradesPerDay.toFixed(1)} trades/day average`)

      const lotSizes = weekTrades.map(t => t.lot_size)
      const avgLot = lotSizes.reduce((a, b) => a + b, 0) / lotSizes.length
      const variance = lotSizes.reduce((s, l) => s + Math.abs(l - avgLot), 0) / lotSizes.length
      if (avgLot > 0 && variance / avgLot > 0.5) behaviorAnalysis.push('Inconsistent position sizing detected')

      // Top strength and weakness
      let topStrength = 'Session selection'
      let topWeakness = 'Position sizing consistency'

      if (winRate >= 55) topStrength = 'Trade selection precision'
      else topWeakness = 'Entry timing needs improvement'

      if (netPnL > 0 && avgTradesPerDay < 4) topStrength = 'Quality over quantity approach'

      // Action plan
      const actionPlan: string[] = []
      if (netPnL < 0) actionPlan.push('Focus on capital preservation next week')
      if (worstDayData && worstDayData.pnl < 0) actionPlan.push(`Reduce activity on ${worstDayData.date}s`)
      if (worstSymbol) actionPlan.push(`Review ${worstSymbol} setup criteria`)
      if (actionPlan.length === 0) actionPlan.push('Continue current strategy with minor optimizations')

      reports.push({
        weekStart: weekStartDay,
        trades: weekTrades,
        netPnL,
        winRate,
        tradeCount: weekTrades.length,
        bestDay: bestDayData,
        worstDay: worstDayData,
        bestSymbol,
        worstSymbol,
        topStrength,
        topWeakness,
        behaviorAnalysis,
        actionPlan
      })
    }

    return reports
  }, [trades])

  const monthlyReports = useMemo(() => {
    if (trades.length === 0) return []

    const reports: MonthlyReport[] = []
    const last3Months = Array.from({ length: 3 }, (_, i) => subMonths(new Date(), i))

    for (const month of last3Months) {
      const monthStart = startOfMonth(month)
      const monthEnd = endOfMonth(month)

      const monthTrades = trades.filter(t =>
        isWithinInterval(new Date(t.open_time), { start: monthStart, end: monthEnd })
      )

      if (monthTrades.length === 0) continue

      const winners = monthTrades.filter(t => t.profit > 0)
      const netPnL = monthTrades.reduce((sum, t) => sum + t.profit, 0)
      const winRate = (winners.length / monthTrades.length) * 100

      // Calculate overall grade
      let score = 50
      const profitFactor = monthTrades.filter(t => t.profit < 0).reduce((s, t) => s + Math.abs(t.profit), 0) > 0
        ? monthTrades.filter(t => t.profit > 0).reduce((s, t) => s + t.profit, 0) /
          monthTrades.filter(t => t.profit < 0).reduce((s, t) => s + Math.abs(t.profit), 0)
        : 0

      if (winRate >= 55) score += 15
      if (profitFactor >= 1.5) score += 15
      else if (profitFactor >= 1.2) score += 8
      if (netPnL > 500) score += 20

      const overallGrade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F'

      // Habits analysis
      let strongestHabit = 'Regular trading schedule'
      let weakestHabit = 'Stop loss discipline'

      const avgLot = monthTrades.reduce((s, t) => s + t.lot_size, 0) / monthTrades.length
      const lotVariance = monthTrades.reduce((s, t) => s + Math.abs(t.lot_size - avgLot), 0) / monthTrades.length

      if (avgLot > 0 && lotVariance / avgLot < 0.3) strongestHabit = 'Consistent position sizing'
      else if (avgLot > 0 && lotVariance / avgLot > 0.5) weakestHabit = 'Position sizing inconsistency'

      if (winRate >= 60) strongestHabit = 'Selective trade entry'
      else if (winRate < 40) weakestHabit = 'Entry criteria optimization needed'

      // Best setup analysis
      const directionMap = new Map<string, { wins: number, total: number, pnl: number }>()
      monthTrades.forEach(t => {
        const current = directionMap.get(t.direction) || { wins: 0, total: 0, pnl: 0 }
        directionMap.set(t.direction, {
          wins: current.wins + (t.profit > 0 ? 1 : 0),
          total: current.total + 1,
          pnl: current.pnl + t.profit
        })
      })

      let bestSetup = 'Long positions'
      let worstSetup = 'Short positions'

      directionMap.forEach((data, direction) => {
        const winRate = (data.wins / data.total) * 100
        if (direction === 'BUY' && winRate >= 50) bestSetup = 'Long (BUY) positions'
        else if (direction === 'SELL' && winRate < 50) worstSetup = 'Short (SELL) positions'
      })

      // Risk review
      const riskReview: string[] = []
      const maxDrawdown = calculateMaxDrawdown(monthTrades)
      if (maxDrawdown > 15) riskReview.push(`High drawdown: ${maxDrawdown.toFixed(1)}% - Risk management needs attention`)

      const losingStreaks = findLosingStreaks(monthTrades)
      if (losingStreaks.max > 3) riskReview.push(`Longest losing streak: ${losingStreaks.max} trades`)

      if (riskReview.length === 0) riskReview.push('Risk levels within acceptable range')

      // Discipline review
      const disciplineReview: string[] = []

      const tradedDays = new Set(monthTrades.map(t => format(new Date(t.open_time), 'yyyy-MM-dd'))).size
      const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd }).length
      const consistencyScore = (tradedDays / daysInMonth) * 100

      if (consistencyScore >= 80) disciplineReview.push('High consistency with regular trading')
      else if (consistencyScore < 40) disciplineReview.push('Irregular trading pattern detected')

      if (monthTrades.length > 100) disciplineReview.push('High trade frequency - consider quality focus')

      if (disciplineReview.length === 0) disciplineReview.push('Good discipline maintained')

      // Action plan
      const actionPlan: string[] = []
      if (overallGrade === 'F' || overallGrade === 'D') {
        actionPlan.push('Stop live trading and focus on backtesting')
        actionPlan.push('Review your complete strategy')
      } else if (overallGrade === 'C') {
        actionPlan.push('Reduce position size by 50%')
        actionPlan.push('Focus only on highest probability setups')
      } else if (overallGrade === 'B') {
        actionPlan.push('Fine-tune entry criteria')
        actionPlan.push('Consider gradual position size increase')
      } else {
        actionPlan.push('Maintain current approach')
        actionPlan.push('Document winning strategy for consistency')
      }

      reports.push({
        month,
        trades: monthTrades,
        netPnL,
        winRate,
        tradeCount: monthTrades.length,
        overallGrade,
        strongestHabit,
        weakestHabit,
        bestSetup,
        worstSetup,
        riskReview,
        disciplineReview,
        actionPlan
      })
    }

    return reports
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

  if (trades.length === 0) {
    return (
      <AppShell>
        <div className="p-8">
          <div className="max-w-7xl mx-auto">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-12 text-center">
                <FileText className="h-16 w-16 text-slate-600 mx-auto mb-4" />
                <h2 className="text-xl font-bold text-white mb-2">No Data Available</h2>
                <p className="text-slate-400">Import trades to generate reports</p>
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
              <FileText className="h-7 w-7 text-emerald-500" />
              Reports Center
            </h1>
            <p className="text-slate-400 mt-1">AI-generated performance reports</p>
          </div>
        </div>

        {/* Reports Tabs */}
        <Tabs defaultValue="daily" className="space-y-4">
          <TabsList className="bg-slate-800/50 border-slate-700">
            <TabsTrigger value="daily" className="text-white data-[state=active]:bg-emerald-500/20">
              <Calendar className="h-4 w-4 mr-2" />
              Daily Reports
            </TabsTrigger>
            <TabsTrigger value="weekly" className="text-white data-[state=active]:bg-emerald-500/20">
              <BarChart3 className="h-4 w-4 mr-2" />
              Weekly Reports
            </TabsTrigger>
            <TabsTrigger value="monthly" className="text-white data-[state=active]:bg-emerald-500/20">
              <TrendingUp className="h-4 w-4 mr-2" />
              Monthly Reports
            </TabsTrigger>
          </TabsList>

          {/* Daily Reports */}
          <TabsContent value="daily" className="space-y-4">
            {dailyReports.length === 0 ? (
              <Card className="bg-slate-800/50 border-slate-700">
                <CardContent className="p-8 text-center text-slate-400">
                  No daily reports available for the past 7 days
                </CardContent>
              </Card>
            ) : (
              dailyReports.map((report, idx) => (
                <Card key={idx} className="bg-slate-800/50 border-slate-700">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg text-white flex items-center gap-2">
                        <Calendar className="h-5 w-5 text-slate-400" />
                        {format(report.date, 'EEEE, MMMM d, yyyy')}
                      </CardTitle>
                      <div className="flex items-center gap-3">
                        <Badge className={`text-lg ${
                          report.grade === 'A' ? 'bg-emerald-500/20 text-emerald-400' :
                          report.grade === 'B' ? 'bg-blue-500/20 text-blue-400' :
                          report.grade === 'C' ? 'bg-yellow-500/20 text-yellow-400' :
                          'bg-red-500/20 text-red-400'
                        }`}>
                          Grade: {report.grade}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Net P&L</p>
                        <p className={`text-xl font-bold ${report.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {report.netPnL >= 0 ? '+' : ''}{report.netPnL.toFixed(2)}
                        </p>
                      </div>
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Trades</p>
                        <p className="text-xl font-bold text-white">{report.tradeCount}</p>
                      </div>
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Win Rate</p>
                        <p className="text-xl font-bold text-white">{report.winRate.toFixed(1)}%</p>
                      </div>
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Best Trade</p>
                        <p className="text-emerald-400 font-bold">
                          {report.bestTrade ? `+${report.bestTrade.profit.toFixed(2)}` : 'N/A'}
                        </p>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-3 gap-4">
                      {/* Strengths */}
                      <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-4">
                        <h4 className="text-emerald-400 font-medium flex items-center gap-2 mb-2">
                          <CheckCircle className="h-4 w-4" />
                          Strengths
                        </h4>
                        <ul className="space-y-1">
                          {report.strengths.length > 0 ? report.strengths.map((s, i) => (
                            <li key={i} className="text-slate-300 text-sm">{s}</li>
                          )) : (
                            <li className="text-slate-500 text-sm">No significant strengths identified</li>
                          )}
                        </ul>
                      </div>

                      {/* Weaknesses */}
                      <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-4">
                        <h4 className="text-red-400 font-medium flex items-center gap-2 mb-2">
                          <AlertTriangle className="h-4 w-4" />
                          Weaknesses
                        </h4>
                        <ul className="space-y-1">
                          {report.weaknesses.length > 0 ? report.weaknesses.map((w, i) => (
                            <li key={i} className="text-slate-300 text-sm">{w}</li>
                          )) : (
                            <li className="text-slate-500 text-sm">No significant weaknesses detected</li>
                          )}
                        </ul>
                      </div>

                      {/* Action Plan */}
                      <div className="bg-blue-500/5 border border-blue-500/20 rounded-lg p-4">
                        <h4 className="text-blue-400 font-medium flex items-center gap-2 mb-2">
                          <Target className="h-4 w-4" />
                          Action Plan
                        </h4>
                        <ul className="space-y-1">
                          {report.actionPlan.map((a, i) => (
                            <li key={i} className="text-slate-300 text-sm">{a}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* Weekly Reports */}
          <TabsContent value="weekly" className="space-y-4">
            {weeklyReports.length === 0 ? (
              <Card className="bg-slate-800/50 border-slate-700">
                <CardContent className="p-8 text-center text-slate-400">
                  No weekly reports available for the past 4 weeks
                </CardContent>
              </Card>
            ) : (
              weeklyReports.map((report, idx) => (
                <Card key={idx} className="bg-slate-800/50 border-slate-700">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg text-white flex items-center gap-2">
                      <BarChart3 className="h-5 w-5 text-slate-400" />
                      Week of {format(report.weekStart, 'MMM d, yyyy')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Weekly P&L</p>
                        <p className={`text-xl font-bold ${report.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {report.netPnL >= 0 ? '+' : ''}{report.netPnL.toFixed(2)}
                        </p>
                      </div>
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Trades</p>
                        <p className="text-xl font-bold text-white">{report.tradeCount}</p>
                      </div>
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Win Rate</p>
                        <p className="text-xl font-bold text-white">{report.winRate.toFixed(1)}%</p>
                      </div>
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Best Symbol</p>
                        <p className="text-emerald-400 font-bold">{report.bestSymbol || 'N/A'}</p>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4 mb-4">
                      {report.bestDay && (
                        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
                          <p className="text-emerald-400 text-sm flex items-center gap-2 mb-1">
                            <ArrowUpRight className="h-4 w-4" />
                            Best Day: {report.bestDay.date}
                          </p>
                          <p className="text-white font-bold">+{report.bestDay.pnl.toFixed(2)}</p>
                        </div>
                      )}
                      {report.worstDay && (
                        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                          <p className="text-red-400 text-sm flex items-center gap-2 mb-1">
                            <ArrowDownRight className="h-4 w-4" />
                            Worst Day: {report.worstDay.date}
                          </p>
                          <p className="text-white font-bold">{report.worstDay.pnl.toFixed(2)}</p>
                        </div>
                      )}
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      <div>
                        <h4 className="text-emerald-400 font-medium flex items-center gap-2 mb-2">
                          <CheckCircle className="h-4 w-4" />
                          Top Strength
                        </h4>
                        <p className="text-slate-300 text-sm">{report.topStrength}</p>
                      </div>
                      <div>
                        <h4 className="text-red-400 font-medium flex items-center gap-2 mb-2">
                          <AlertTriangle className="h-4 w-4" />
                          Top Weakness
                        </h4>
                        <p className="text-slate-300 text-sm">{report.topWeakness}</p>
                      </div>
                    </div>

                    {report.behaviorAnalysis.length > 0 && (
                      <div className="mt-4 p-3 bg-slate-700/30 rounded-lg">
                        <h4 className="text-yellow-400 font-medium mb-2">Behavior Analysis</h4>
                        <ul className="space-y-1">
                          {report.behaviorAnalysis.map((b, i) => (
                            <li key={i} className="text-slate-300 text-sm">{b}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="mt-4 p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                      <h4 className="text-blue-400 font-medium flex items-center gap-2 mb-2">
                        <Target className="h-4 w-4" />
                        Action Plan for Next Week
                      </h4>
                      <ul className="space-y-1">
                        {report.actionPlan.map((a, i) => (
                          <li key={i} className="text-slate-300 text-sm">{a}</li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* Monthly Reports */}
          <TabsContent value="monthly" className="space-y-4">
            {monthlyReports.length === 0 ? (
              <Card className="bg-slate-800/50 border-slate-700">
                <CardContent className="p-8 text-center text-slate-400">
                  No monthly reports available for the past 3 months
                </CardContent>
              </Card>
            ) : (
              monthlyReports.map((report, idx) => (
                <Card key={idx} className="bg-slate-800/50 border-slate-700">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg text-white flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-slate-400" />
                        {format(report.month, 'MMMM yyyy')}
                      </CardTitle>
                      <Badge className={`text-lg ${
                        report.overallGrade === 'A' ? 'bg-emerald-500/20 text-emerald-400' :
                        report.overallGrade === 'B' ? 'bg-blue-500/20 text-blue-400' :
                        report.overallGrade === 'C' ? 'bg-yellow-500/20 text-yellow-400' :
                        'bg-red-500/20 text-red-400'
                      }`}>
                        Grade: {report.overallGrade}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Monthly P&L</p>
                        <p className={`text-xl font-bold ${report.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {report.netPnL >= 0 ? '+' : ''}{report.netPnL.toFixed(2)}
                        </p>
                      </div>
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Trades</p>
                        <p className="text-xl font-bold text-white">{report.tradeCount}</p>
                      </div>
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Win Rate</p>
                        <p className="text-xl font-bold text-white">{report.winRate.toFixed(1)}%</p>
                      </div>
                      <div className="bg-slate-700/30 rounded-lg p-3">
                        <p className="text-slate-400 text-sm">Grade</p>
                        <p className={`text-xl font-bold ${
                          report.overallGrade === 'A' ? 'text-emerald-400' :
                          report.overallGrade === 'B' ? 'text-blue-400' :
                          report.overallGrade === 'C' ? 'text-yellow-400' : 'text-red-400'
                        }`}>{report.overallGrade}</p>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4 mb-4">
                      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
                        <h4 className="text-emerald-400 font-medium flex items-center gap-2 mb-2">
                          <Award className="h-4 w-4" />
                          Strongest Habit
                        </h4>
                        <p className="text-white">{report.strongestHabit}</p>
                      </div>
                      <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                        <h4 className="text-red-400 font-medium flex items-center gap-2 mb-2">
                          <AlertTriangle className="h-4 w-4" />
                          Weakest Habit
                        </h4>
                        <p className="text-white">{report.weakestHabit}</p>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4 mb-4">
                      <div>
                        <h4 className="text-emerald-400 font-medium mb-2">Best Setup</h4>
                        <p className="text-slate-300">{report.bestSetup}</p>
                      </div>
                      <div>
                        <h4 className="text-red-400 font-medium mb-2">Worst Setup</h4>
                        <p className="text-slate-300">{report.worstSetup}</p>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4 mb-4">
                      <div className="p-3 bg-slate-700/30 rounded-lg">
                        <h4 className="text-yellow-400 font-medium mb-2">Risk Review</h4>
                        <ul className="space-y-1">
                          {report.riskReview.map((r, i) => (
                            <li key={i} className="text-slate-300 text-sm">{r}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="p-3 bg-slate-700/30 rounded-lg">
                        <h4 className="text-blue-400 font-medium mb-2">Discipline Review</h4>
                        <ul className="space-y-1">
                          {report.disciplineReview.map((d, i) => (
                            <li key={i} className="text-slate-300 text-sm">{d}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">
                      <h4 className="text-emerald-400 font-medium flex items-center gap-2 mb-2">
                        <Target className="h-4 w-4" />
                        Action Plan
                      </h4>
                      <ul className="space-y-2">
                        {report.actionPlan.map((a, i) => (
                          <li key={i} className="text-white">{a}</li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>
        </Tabs>
        </div>
      </div>
    </AppShell>
  )
}

function calculateMaxDrawdown(trades: Trade[]): number {
  if (trades.length === 0) return 0

  const sorted = [...trades].sort((a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime())
  let peak = 0
  let maxDrawdown = 0
  let equity = 0

  for (const trade of sorted) {
    equity += trade.profit
    if (equity > peak) peak = equity
    const drawdown = peak > 0 ? ((peak - equity) / peak) * 100 : 0
    if (drawdown > maxDrawdown) maxDrawdown = drawdown
  }

  return maxDrawdown
}

function findLosingStreaks(trades: Trade[]): { max: number; current: number } {
  if (trades.length === 0) return { max: 0, current: 0 }

  const sorted = [...trades].sort((a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime())
  let maxStreak = 0
  let currentStreak = 0

  for (const trade of sorted) {
    if (trade.profit < 0) {
      currentStreak++
      if (currentStreak > maxStreak) maxStreak = currentStreak
    } else {
      currentStreak = 0
    }
  }

  return { max: maxStreak, current: currentStreak }
}
