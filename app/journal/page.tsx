'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { supabase } from '@/lib/supabase/client'
import { Trade, DailyReport } from '@/lib/types/trading'
import { AppShell } from '@/components/app-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  isWithinInterval
} from 'date-fns'
import {
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Target,
  Award,
  AlertTriangle,
  Clock,
  CheckCircle,
  XCircle,
  BarChart3
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'

interface DayStats {
  date: Date
  trades: Trade[]
  netPnL: number
  winRate: number
  tradeCount: number
}

export default function JournalPage() {
  const { user } = useAuth()
  const { selectedAccount, dateRange, refreshKey } = useFilters()
  const [trades, setTrades] = useState<Trade[]>([])
  const [dailyReports, setDailyReports] = useState<Map<string, DailyReport>>(new Map())
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [selectedDay, setSelectedDay] = useState<DayStats | null>(null)
  const [selectedDayReport, setSelectedDayReport] = useState<DailyReport | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (user) {
      fetchTrades()
    }
  }, [user, selectedAccount, dateRange, refreshKey])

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

      // Also fetch daily reports
      const { data: reportsData } = await supabase
        .from('daily_reports')
        .select('*')
        .eq('user_id', user!.id)
        .gte('report_date', format(dateRange.start, 'yyyy-MM-dd'))
        .lte('report_date', format(dateRange.end, 'yyyy-MM-dd'))

      if (reportsData) {
        const reportsMap = new Map<string, DailyReport>()
        reportsData.forEach(r => {
          const key = selectedAccount !== 'all'
            ? `${r.report_date}-${r.account_id}`
            : r.report_date
          reportsMap.set(key, r as DailyReport)
        })
        setDailyReports(reportsMap)
      }
    } catch (error) {
      console.error('Error fetching trades:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDayClick = (dayStats: DayStats) => {
    setSelectedDay(dayStats)
    // Look for a saved daily report for this day
    const dayStr = format(dayStats.date, 'yyyy-MM-dd')
    const key = selectedAccount !== 'all'
      ? `${dayStr}-${selectedAccount}`
      : dayStr
    const report = dailyReports.get(key)
    setSelectedDayReport(report || null)
  }

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth)
    const monthEnd = endOfMonth(currentMonth)
    const calendarStart = startOfWeek(monthStart)
    const calendarEnd = endOfWeek(monthEnd)

    return eachDayOfInterval({ start: calendarStart, end: calendarEnd })
  }, [currentMonth])

  const dayStatsMap = useMemo(() => {
    const map = new Map<string, DayStats>()

    for (const day of calendarDays) {
      const dayStr = format(day, 'yyyy-MM-dd')
      const dayTrades = trades.filter(t =>
        format(new Date(t.open_time), 'yyyy-MM-dd') === dayStr
      )

      const winners = dayTrades.filter(t => t.profit > 0).length
      const netPnL = dayTrades.reduce((sum, t) => sum + t.profit, 0)
      const winRate = dayTrades.length > 0 ? (winners / dayTrades.length) * 100 : 0

      map.set(dayStr, {
        date: day,
        trades: dayTrades,
        netPnL,
        winRate,
        tradeCount: dayTrades.length
      })
    }

    return map
  }, [calendarDays, trades])

  const monthStats = useMemo(() => {
    const monthTrades = trades.filter(t =>
      isSameMonth(new Date(t.open_time), currentMonth)
    )
    const winners = monthTrades.filter(t => t.profit > 0).length
    const netPnL = monthTrades.reduce((sum, t) => sum + t.profit, 0)

    return {
      tradeCount: monthTrades.length,
      netPnL,
      winRate: monthTrades.length > 0 ? (winners / monthTrades.length) * 100 : 0,
      grossProfit: monthTrades.filter(t => t.profit > 0).reduce((sum, t) => sum + t.profit, 0),
      grossLoss: Math.abs(monthTrades.filter(t => t.profit < 0).reduce((sum, t) => sum + t.profit, 0))
    }
  }, [trades, currentMonth])

  const getDayCellStyle = (dayStats: DayStats) => {
    if (dayStats.tradeCount === 0) {
      return 'bg-slate-800/30 border-slate-700/50'
    }

    if (dayStats.netPnL > 0) {
      const intensity = Math.min(Math.abs(dayStats.netPnL) / 200, 1)
      return `bg-emerald-500/${Math.round(20 + intensity * 30)} border-emerald-500/50`
    } else if (dayStats.netPnL < 0) {
      const intensity = Math.min(Math.abs(dayStats.netPnL) / 200, 1)
      return `bg-red-500/${Math.round(20 + intensity * 30)} border-red-500/50`
    }

    return 'bg-slate-700/50 border-slate-600'
  }

  const calculateDayScore = (dayStats: DayStats) => {
    if (dayStats.tradeCount === 0) return null

    let score = 50

    if (dayStats.winRate >= 60) score += 15
    else if (dayStats.winRate >= 50) score += 5
    else score -= 10

    if (dayStats.netPnL > 100) score += 15
    else if (dayStats.netPnL > 0) score += 5
    else if (dayStats.netPnL < -100) score -= 15
    else if (dayStats.netPnL < 0) score -= 5

    const avgLots = dayStats.trades.reduce((sum, t) => sum + t.lot_size, 0) / dayStats.tradeCount
    const lotVariance = dayStats.trades.reduce((sum, t) =>
      sum + Math.abs(t.lot_size - avgLots), 0) / dayStats.tradeCount

    if (lotVariance < avgLots * 0.3) score += 10

    if (dayStats.tradeCount > 7) score -= 10

    return Math.max(0, Math.min(100, score))
  }

  const generateDayInsights = (dayStats: DayStats) => {
    const insights: { strengths: string[]; mistakes: string[]; improvements: string[] } = {
      strengths: [],
      mistakes: [],
      improvements: []
    }

    if (dayStats.tradeCount === 0) return insights

    if (dayStats.winRate >= 60) {
      insights.strengths.push('High win rate indicates good trade selection')
    }

    if (dayStats.netPnL > 0 && dayStats.tradeCount <= 5) {
      insights.strengths.push('Disciplined trade count')
    }

    const avgLotSize = dayStats.trades.reduce((sum, t) => sum + t.lot_size, 0) / dayStats.tradeCount
    const losingTrades = dayStats.trades.filter(t => t.profit < 0)

    if (losingTrades.length > 0) {
      const avgLosingLot = losingTrades.reduce((sum, t) => sum + t.lot_size, 0) / losingTrades.length
      if (avgLosingLot > avgLotSize * 1.3) {
        insights.mistakes.push('Increased lot size on losing trades')
      }
    }

    if (dayStats.tradeCount > 7) {
      insights.mistakes.push('Overtrading detected')
      insights.improvements.push('Set a maximum of 5 trades per day')
    }

    if (dayStats.winRate > 0 && dayStats.winRate < 40) {
      insights.mistakes.push('Low win rate suggests poor setup selection')
      insights.improvements.push('Review your entry criteria')
    }

    if (dayStats.netPnL < 0 && dayStats.winRate > 50) {
      insights.mistakes.push('Profitable trades smaller than losses')
      insights.improvements.push('Let winners run longer, cut losers faster')
    }

    return insights
  }

  if (loading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className="p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Trade Calendar Journal</h1>
            <p className="text-slate-400">Click any day to view detailed analysis</p>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-center px-4 py-2 bg-slate-800 rounded-lg">
              <p className="text-xs text-slate-400">Monthly P&L</p>
              <p className={`text-lg font-bold ${monthStats.netPnL >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                {monthStats.netPnL >= 0 ? '+' : ''}{monthStats.netPnL.toFixed(2)}
              </p>
            </div>
            <div className="text-center px-4 py-2 bg-slate-800 rounded-lg">
              <p className="text-xs text-slate-400">Win Rate</p>
              <p className="text-lg font-bold text-white">{monthStats.winRate.toFixed(1)}%</p>
            </div>
          </div>
        </div>

        {/* Calendar */}
        <Card className="bg-slate-800/50 border-slate-700">
          <CardContent className="p-6">
            {/* Month Navigation */}
            <div className="flex items-center justify-between mb-6">
              <Button
                variant="ghost"
                onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                className="text-slate-400 hover:text-white"
              >
                <ChevronLeft className="h-5 w-5" />
              </Button>

              <h2 className="text-xl font-semibold text-white">
                {format(currentMonth, 'MMMM yyyy')}
              </h2>

              <Button
                variant="ghost"
                onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                className="text-slate-400 hover:text-white"
              >
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>

            {/* Days of Week Header */}
            <div className="grid grid-cols-7 gap-2 mb-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                <div key={day} className="text-center text-sm font-medium text-slate-500 py-2">
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 gap-2">
              {calendarDays.map(day => {
                const dayStr = format(day, 'yyyy-MM-dd')
                const dayStats = dayStatsMap.get(dayStr)!
                const isCurrentMonth = isSameMonth(day, currentMonth)
                const isToday = isSameDay(day, new Date())

                return (
                  <button
                    key={dayStr}
                    onClick={() => dayStats.tradeCount > 0 && handleDayClick(dayStats)}
                    disabled={dayStats.tradeCount === 0}
                    className={`
                      aspect-square p-2 rounded-lg border transition-all
                      ${getDayCellStyle(dayStats)}
                      ${!isCurrentMonth ? 'opacity-30' : ''}
                      ${isToday ? 'ring-2 ring-emerald-500' : ''}
                      ${dayStats.tradeCount > 0 ? 'hover:scale-105 cursor-pointer' : 'cursor-default'}
                    `}
                  >
                    <div className="h-full flex flex-col items-center justify-center">
                      <span className={`text-xs font-medium ${isCurrentMonth ? 'text-white' : 'text-slate-600'}`}>
                        {format(day, 'd')}
                      </span>

                      {dayStats.tradeCount > 0 && (
                        <>
                          <span className={`text-[10px] font-bold mt-1 ${dayStats.netPnL >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            {dayStats.netPnL >= 0 ? '+' : ''}{dayStats.netPnL.toFixed(0)}
                          </span>
                          <span className="text-[8px] text-slate-400">
                            {dayStats.tradeCount} trade{dayStats.tradeCount > 1 ? 's' : ''}
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Legend */}
            <div className="flex items-center justify-center gap-6 mt-6 pt-4 border-t border-slate-700">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded bg-emerald-500/40 border border-emerald-500/50"></div>
                <span className="text-xs text-slate-400">Profitable Day</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded bg-red-500/40 border border-red-500/50"></div>
                <span className="text-xs text-slate-400">Losing Day</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded bg-slate-800/30 border border-slate-700/50"></div>
                <span className="text-xs text-slate-400">No Trades</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Day Analysis Modal */}
        <Dialog open={!!selectedDay} onOpenChange={() => { setSelectedDay(null); setSelectedDayReport(null) }}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto bg-slate-800 border-slate-700">
            {selectedDay && (
              <>
                <DialogHeader>
                  <DialogTitle className="text-xl text-white">
                    {format(selectedDay.date, 'EEEE, MMMM d, yyyy')}
                  </DialogTitle>
                </DialogHeader>

                <div className="space-y-6 mt-4">
                  {/* Day Summary Stats */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-slate-700/50 rounded-lg p-4">
                      <p className="text-slate-400 text-sm">Net P&L</p>
                      <p className={`text-2xl font-bold ${selectedDay.netPnL >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                        {selectedDay.netPnL >= 0 ? '+' : ''}{selectedDay.netPnL.toFixed(2)}
                      </p>
                    </div>
                    <div className="bg-slate-700/50 rounded-lg p-4">
                      <p className="text-slate-400 text-sm">Total Trades</p>
                      <p className="text-2xl font-bold text-white">{selectedDay.tradeCount}</p>
                    </div>
                    <div className="bg-slate-700/50 rounded-lg p-4">
                      <p className="text-slate-400 text-sm">Win Rate</p>
                      <p className="text-2xl font-bold text-white">{selectedDay.winRate.toFixed(1)}%</p>
                    </div>
                    <div className="bg-slate-700/50 rounded-lg p-4">
                      <p className="text-slate-400 text-sm">Performance</p>
                      <Badge className={`text-lg ${selectedDay.netPnL >= 0 ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
                        {selectedDay.netPnL >= 0 ? 'Profitable' : 'Loss'}
                      </Badge>
                    </div>
                  </div>

                  {/* Saved Daily Report (from Daily Import) */}
                  {selectedDayReport && (
                    <Card className="bg-slate-700/30 border-emerald-500/30">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-lg text-white flex items-center gap-2">
                          <BarChart3 className="h-5 w-5 text-emerald-500" />
                          Daily Analysis Report
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="grid grid-cols-3 gap-4">
                          <div className="text-center">
                            <p className="text-slate-400 text-sm mb-1">Grade</p>
                            <div className={`text-3xl font-bold ${
                              selectedDayReport.overall_grade === 'A' ? 'text-emerald-400' :
                              selectedDayReport.overall_grade === 'B' ? 'text-blue-400' :
                              selectedDayReport.overall_grade === 'C' ? 'text-yellow-400' :
                              selectedDayReport.overall_grade === 'D' ? 'text-orange-400' :
                              'text-red-400'
                            }`}>
                              {selectedDayReport.overall_grade}
                            </div>
                          </div>
                          <div className="text-center">
                            <p className="text-slate-400 text-sm mb-1">Profit Factor</p>
                            <p className="text-2xl font-bold text-white">
                              {selectedDayReport.profit_factor >= 999 ? '99+' : selectedDayReport.profit_factor.toFixed(2)}
                            </p>
                          </div>
                          <div className="text-center">
                            <p className="text-slate-400 text-sm mb-1">Win Rate</p>
                            <p className="text-2xl font-bold text-white">{selectedDayReport.win_rate.toFixed(0)}%</p>
                          </div>
                        </div>

                        {selectedDayReport.strengths && selectedDayReport.strengths.length > 0 && (
                          <div>
                            <p className="text-emerald-400 text-sm font-medium flex items-center gap-2 mb-2">
                              <CheckCircle className="h-4 w-4" />
                              AI Strengths
                            </p>
                            <ul className="space-y-1">
                              {selectedDayReport.strengths.map((s, i) => (
                                <li key={i} className="text-slate-300 text-sm pl-6">{s}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {selectedDayReport.mistakes && selectedDayReport.mistakes.length > 0 && (
                          <div>
                            <p className="text-red-400 text-sm font-medium flex items-center gap-2 mb-2">
                              <AlertTriangle className="h-4 w-4" />
                              AI Mistakes
                            </p>
                            <ul className="space-y-1">
                              {selectedDayReport.mistakes.map((m, i) => (
                                <li key={i} className="text-slate-300 text-sm pl-6">{m}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {selectedDayReport.tomorrow_focus && selectedDayReport.tomorrow_focus.length > 0 && (
                          <div>
                            <p className="text-blue-400 text-sm font-medium flex items-center gap-2 mb-2">
                              <Target className="h-4 w-4" />
                              Tomorrow Focus
                            </p>
                            <ul className="space-y-1">
                              {selectedDayReport.tomorrow_focus.map((f, i) => (
                                <li key={i} className="text-slate-300 text-sm pl-6">{f}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {/* AI Scores */}
                  {calculateDayScore(selectedDay) && (
                    <Card className="bg-slate-700/30 border-slate-600">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-lg text-white flex items-center gap-2">
                          <Award className="h-5 w-5 text-emerald-500" />
                          AI Day Review
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-3 gap-4">
                          <div className="text-center">
                            <p className="text-slate-400 text-sm mb-1">Performance Grade</p>
                            <div className={`text-3xl font-bold ${
                              (calculateDayScore(selectedDay) || 0) >= 70 ? 'text-emerald-400' :
                              (calculateDayScore(selectedDay) || 0) >= 50 ? 'text-yellow-400' : 'text-red-400'
                            }`}>
                              {(calculateDayScore(selectedDay) || 0) >= 85 ? 'A' :
                               (calculateDayScore(selectedDay) || 0) >= 70 ? 'B' :
                               (calculateDayScore(selectedDay) || 0) >= 55 ? 'C' :
                               (calculateDayScore(selectedDay) || 0) >= 40 ? 'D' : 'F'}
                              {calculateDayScore(selectedDay)! >= 70 && calculateDayScore(selectedDay)! < 85 ? '-' : ''}
                            </div>
                          </div>
                          <div className="text-center">
                            <p className="text-slate-400 text-sm mb-1">Discipline Score</p>
                            <p className={`text-3xl font-bold ${
                              (calculateDayScore(selectedDay) || 0) >= 70 ? 'text-emerald-400' :
                              (calculateDayScore(selectedDay) || 0) >= 50 ? 'text-yellow-400' : 'text-red-400'
                            }`}>
                              {calculateDayScore(selectedDay)}/100
                            </p>
                          </div>
                          <div className="text-center">
                            <p className="text-slate-400 text-sm mb-1">Risk Score</p>
                            <p className={`text-3xl font-bold ${
                              (calculateDayScore(selectedDay) || 0) >= 70 ? 'text-emerald-400' :
                              (calculateDayScore(selectedDay) || 0) >= 50 ? 'text-yellow-400' : 'text-red-400'
                            }`}>
                              {Math.max(0, Math.min(100, 100 - (100 - (calculateDayScore(selectedDay) || 0))))}/100
                            </p>
                          </div>
                        </div>

                        {/* AI Commentary */}
                        <div className="mt-6 space-y-4">
                          {generateDayInsights(selectedDay).strengths.length > 0 && (
                            <div>
                              <p className="text-emerald-400 text-sm font-medium flex items-center gap-2 mb-2">
                                <CheckCircle className="h-4 w-4" />
                                Strengths
                              </p>
                              <ul className="space-y-1">
                                {generateDayInsights(selectedDay).strengths.map((s, i) => (
                                  <li key={i} className="text-slate-300 text-sm pl-6">{s}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {generateDayInsights(selectedDay).mistakes.length > 0 && (
                            <div>
                              <p className="text-red-400 text-sm font-medium flex items-center gap-2 mb-2">
                                <AlertTriangle className="h-4 w-4" />
                                Mistakes Detected
                              </p>
                              <ul className="space-y-1">
                                {generateDayInsights(selectedDay).mistakes.map((m, i) => (
                                  <li key={i} className="text-slate-300 text-sm pl-6">{m}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {generateDayInsights(selectedDay).improvements.length > 0 && (
                            <div>
                              <p className="text-blue-400 text-sm font-medium flex items-center gap-2 mb-2">
                                <Target className="h-4 w-4" />
                                Things To Improve
                              </p>
                              <ul className="space-y-1">
                                {generateDayInsights(selectedDay).improvements.map((imp, i) => (
                                  <li key={i} className="text-slate-300 text-sm pl-6">{imp}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Trade List */}
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                      <Clock className="h-5 w-5 text-slate-400" />
                      All Trades ({selectedDay.tradeCount})
                    </h3>

                    <div className="space-y-2">
                      {selectedDay.trades.map((trade, idx) => (
                        <div
                          key={trade.id}
                          className="bg-slate-700/50 rounded-lg p-4 flex items-center justify-between"
                        >
                          <div className="flex items-center gap-4">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                              trade.direction === 'BUY' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                            }`}>
                              {trade.direction === 'BUY' ? (
                                <TrendingUp className="h-5 w-5" />
                              ) : (
                                <TrendingDown className="h-5 w-5" />
                              )}
                            </div>
                            <div>
                              <p className="font-medium text-white">{trade.symbol}</p>
                              <p className="text-xs text-slate-400">
                                {trade.direction} | {trade.lot_size} lots | {trade.duration_minutes}m
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <p className={`font-bold ${trade.profit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                              {trade.profit >= 0 ? '+' : ''}{trade.profit.toFixed(2)}
                            </p>
                            <p className="text-xs text-slate-400">
                              {trade.entry_price} {trade.exit_price ? `-> ${trade.exit_price}` : '(Open)'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Best and Worst Trade */}
                  {selectedDay.trades.length > 1 && (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
                        <p className="text-emerald-400 text-sm flex items-center gap-2 mb-2">
                          <TrendingUp className="h-4 w-4" />
                          Best Trade
                        </p>
                        <p className="text-white font-medium">
                          {selectedDay.trades.sort((a, b) => b.profit - a.profit)[0].symbol}
                        </p>
                        <p className="text-emerald-400 font-bold">
                          +{selectedDay.trades.sort((a, b) => b.profit - a.profit)[0].profit.toFixed(2)}
                        </p>
                      </div>
                      <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                        <p className="text-red-400 text-sm flex items-center gap-2 mb-2">
                          <TrendingDown className="h-4 w-4" />
                          Worst Trade
                        </p>
                        <p className="text-white font-medium">
                          {selectedDay.trades.sort((a, b) => a.profit - b.profit)[0].symbol}
                        </p>
                        <p className="text-red-400 font-bold">
                          {selectedDay.trades.sort((a, b) => a.profit - b.profit)[0].profit.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
        </div>
      </div>
    </AppShell>
  )
}
