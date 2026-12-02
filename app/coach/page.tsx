'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { supabase } from '@/lib/supabase/client'
import { AppShell } from '@/components/app-shell'
import { Trade, Insight, Account } from '@/lib/types/trading'
import { calculateStats, calculateBehaviorAnalysis, getBestWorstPerformers, calculateSessionPerformance } from '@/lib/analytics/calculations'
import { generateInsights, generateDailyReport, generateWeeklyReport, generateMonthlyReport } from '@/lib/ai/insights-generator'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Brain, Lightbulb, AlertTriangle, TrendingUp, TrendingDown, Target, Calendar, CheckCircle, XCircle, Loader2 } from 'lucide-react'
import { format, subDays, startOfWeek, startOfMonth } from 'date-fns'

interface ReportData {
  hasData: boolean
  date?: string
  weekStart?: string
  monthStart?: string
  trades?: number
  netPnL?: number
  winRate?: number
  bestTrade?: { symbol: string; profit: number }
  worstTrade?: { symbol: string; profit: number }
  mistakes?: string[]
  goodDecisions?: string[]
  suggestions?: string[]
  stats?: any
  bestWorst?: any
  strengths?: string[]
  weaknesses?: string[]
  improvementPlan?: string[]
  actionPlan?: string[]
}

export default function CoachPage() {
  const { user } = useAuth()
  const { selectedAccount, dateRange, refreshKey } = useFilters()
  const [trades, setTrades] = useState<Trade[]>([])
  const [insights, setInsights] = useState<Insight[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [dailyReport, setDailyReport] = useState<ReportData | null>(null)
  const [weeklyReport, setWeeklyReport] = useState<ReportData | null>(null)
  const [monthlyReport, setMonthlyReport] = useState<ReportData | null>(null)

  useEffect(() => {
    if (user) {
      fetchData()
    }
  }, [user, selectedAccount, dateRange])

  useEffect(() => {
    if (trades.length > 0) {
      generateAllInsights()
    }
  }, [trades])

  const fetchData = async () => {
    if (!user) return

    let query = supabase
      .from('trades')
      .select(`
        *,
        account:accounts(*)
      `)
      .eq('user_id', user.id)
      .gte('open_time', dateRange.start.toISOString())
      .lte('open_time', dateRange.end.toISOString())
      .order('open_time', { ascending: false })

    if (selectedAccount !== 'all') {
      query = query.eq('account_id', selectedAccount)
    }

    const { data: tradesData } = await query

    if (tradesData) {
      setTrades(tradesData as Trade[])
    }

    setLoading(false)
  }

  const generateAllInsights = () => {
    setGenerating(true)

    const filteredTrades = trades

    if (filteredTrades.length === 0) {
      setGenerating(false)
      return
    }

    const stats = calculateStats(filteredTrades)
    const bestWorst = getBestWorstPerformers(filteredTrades)
    const behaviors = calculateBehaviorAnalysis(filteredTrades)

    const newInsights = generateInsights({
      trades: filteredTrades,
      stats,
      bestWorst,
      behaviors
    })

    setInsights(newInsights as Insight[])

    // Generate reports
    const today = new Date()
    setDailyReport(generateDailyReport(filteredTrades, today) as unknown as ReportData)
    setWeeklyReport(generateWeeklyReport(filteredTrades, startOfWeek(today)) as unknown as ReportData)
    setMonthlyReport(generateMonthlyReport(filteredTrades, startOfMonth(today)) as unknown as ReportData)

    setGenerating(false)
  }

  const getInsightIcon = (type: string) => {
    switch (type) {
      case 'strength':
        return <TrendingUp className="h-5 w-5 text-emerald-400" />
      case 'weakness':
        return <TrendingDown className="h-5 w-5 text-red-400" />
      case 'warning':
        return <AlertTriangle className="h-5 w-5 text-yellow-400" />
      case 'pattern':
        return <Target className="h-5 w-5 text-blue-400" />
      case 'behavior_issue':
        return <XCircle className="h-5 w-5 text-orange-400" />
      default:
        return <Lightbulb className="h-5 w-5 text-purple-400" />
    }
  }

  const getInsightBorderColor = (type: string) => {
    switch (type) {
      case 'strength':
        return 'border-emerald-500/50'
      case 'weakness':
        return 'border-red-500/50'
      case 'warning':
        return 'border-yellow-500/50'
      case 'pattern':
        return 'border-blue-500/50'
      case 'behavior_issue':
        return 'border-orange-500/50'
      default:
        return 'border-purple-500/50'
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500"></div>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className="p-6">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-emerald-500/10 p-2 rounded-lg">
                <Brain className="h-6 w-6 text-emerald-500" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white">TradeMind Coach</h1>
                <p className="text-slate-400 text-sm mt-1">
                  AI-powered insights and coaching
                </p>
              </div>
            </div>
            <Button
              onClick={generateAllInsights}
              disabled={generating || trades.length === 0}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  <Lightbulb className="h-4 w-4 mr-2" />
                  Refresh Insights
                </>
              )}
            </Button>
          </div>

          {trades.length === 0 ? (
            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-12 text-center">
                <Brain className="h-12 w-12 text-slate-600 mx-auto mb-4" />
                <p className="text-slate-400">Import trades to generate AI insights</p>
              </CardContent>
            </Card>
          ) : (
            <Tabs defaultValue="insights" className="space-y-4">
              <TabsList className="bg-slate-800/50 border-slate-700">
                <TabsTrigger value="insights" className="data-[state=active]:bg-emerald-600">
                  Insights ({insights.length})
                </TabsTrigger>
                <TabsTrigger value="daily" className="data-[state=active]:bg-emerald-600">
                  Daily Report
                </TabsTrigger>
                <TabsTrigger value="weekly" className="data-[state=active]:bg-emerald-600">
                  Weekly Report
                </TabsTrigger>
                <TabsTrigger value="monthly" className="data-[state=active]:bg-emerald-600">
                  Monthly Report
                </TabsTrigger>
              </TabsList>

              <TabsContent value="insights" className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {insights.map((insight, index) => (
                    <Card
                      key={index}
                      className={`bg-slate-800/50 ${getInsightBorderColor(insight.insight_type)}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5">
                            {getInsightIcon(insight.insight_type)}
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <Badge
                                variant="secondary"
                                className="bg-slate-700 text-slate-300 text-xs"
                              >
                                {insight.insight_type.replace('_', ' ')}
                              </Badge>
                              <span className="text-xs text-slate-500">
                                {Math.round(insight.confidence * 100)}% confidence
                              </span>
                            </div>
                            <p className="text-white text-sm leading-relaxed">
                              {insight.insight_text}
                            </p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </TabsContent>

              <TabsContent value="daily" className="space-y-4">
                {dailyReport && dailyReport.hasData ? (
                  <div className="space-y-4">
                    <Card className="bg-slate-800/50 border-slate-700">
                      <CardHeader>
                        <CardTitle className="text-white flex items-center gap-2">
                          <Calendar className="h-5 w-5" />
                          Today's Performance
                        </CardTitle>
                        <CardDescription className="text-slate-400">
                          {format(new Date(), 'MMMM dd, yyyy')}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                          <div>
                            <p className="text-xs text-slate-400">Net P&L</p>
                            <p className={`text-2xl font-bold ${(dailyReport.netPnL || 0) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                              ${(dailyReport.netPnL || 0).toFixed(2)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-slate-400">Trades</p>
                            <p className="text-2xl font-bold text-white">{dailyReport.trades}</p>
                          </div>
                          <div>
                            <p className="text-xs text-slate-400">Win Rate</p>
                            <p className="text-2xl font-bold text-white">{(dailyReport.winRate || 0).toFixed(1)}%</p>
                          </div>
                          <div>
                            <p className="text-xs text-slate-400">Best Trade</p>
                            <p className="text-lg font-bold text-emerald-400">
                              {dailyReport.bestTrade?.symbol}: ${dailyReport.bestTrade?.profit.toFixed(2)}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                          <div className="bg-slate-700/30 rounded-lg p-4">
                            <h4 className="text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
                              <CheckCircle className="h-4 w-4 text-emerald-400" />
                              Good Decisions
                            </h4>
                            <ul className="space-y-1">
                              {(dailyReport.goodDecisions || []).map((item, i) => (
                                <li key={i} className="text-xs text-slate-400 flex items-start gap-2">
                                  <span className="text-emerald-400">-</span>
                                  {item}
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div className="bg-slate-700/30 rounded-lg p-4">
                            <h4 className="text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
                              <XCircle className="h-4 w-4 text-red-400" />
                              Mistakes Detected
                            </h4>
                            <ul className="space-y-1">
                              {(dailyReport.mistakes || []).length > 0 ? (
                                (dailyReport.mistakes || []).map((item, i) => (
                                  <li key={i} className="text-xs text-slate-400 flex items-start gap-2">
                                    <span className="text-red-400">-</span>
                                    {item}
                                  </li>
                                ))
                              ) : (
                                <li className="text-xs text-emerald-400">No major mistakes detected</li>
                              )}
                            </ul>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                ) : (
                  <Card className="bg-slate-800/50 border-slate-700">
                    <CardContent className="p-12 text-center">
                      <p className="text-slate-400">No trades today. Start trading to see your daily report!</p>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="weekly" className="space-y-4">
                {weeklyReport && weeklyReport.hasData ? (
                  <Card className="bg-slate-800/50 border-slate-700">
                    <CardHeader>
                      <CardTitle className="text-white">Weekly Summary</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                        <div>
                          <p className="text-xs text-slate-400">Total Trades</p>
                          <p className="text-2xl font-bold text-white">{weeklyReport.trades}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Net P&L</p>
                          <p className={`text-2xl font-bold ${(weeklyReport.stats?.netProfit || 0) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            ${(weeklyReport.stats?.netProfit || 0).toFixed(2)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Win Rate</p>
                          <p className="text-2xl font-bold text-white">{(weeklyReport.stats?.winRate || 0).toFixed(1)}%</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Profit Factor</p>
                          <p className="text-2xl font-bold text-white">{(weeklyReport.stats?.profitFactor || 0).toFixed(2)}</p>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4">
                          <h4 className="text-sm font-medium text-emerald-400 mb-2">Strengths</h4>
                          <ul className="space-y-1">
                            {(weeklyReport.strengths || []).map((item, i) => (
                              <li key={i} className="text-sm text-slate-300">{item}</li>
                            ))}
                          </ul>
                        </div>

                        {(weeklyReport.mistakes || []).length > 0 && (
                          <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
                            <h4 className="text-sm font-medium text-red-400 mb-2">Issues to Address</h4>
                            <ul className="space-y-1">
                              {(weeklyReport.mistakes || []).map((item, i) => (
                                <li key={i} className="text-sm text-slate-300">{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-4">
                          <h4 className="text-sm font-medium text-blue-400 mb-2">Improvement Plan</h4>
                          <ul className="space-y-1">
                            {(weeklyReport.improvementPlan || []).map((item, i) => (
                              <li key={i} className="text-sm text-slate-300">{item}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <Card className="bg-slate-800/50 border-slate-700">
                    <CardContent className="p-12 text-center">
                      <p className="text-slate-400">No trades this week</p>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="monthly" className="space-y-4">
                {monthlyReport && monthlyReport.hasData ? (
                  <Card className="bg-slate-800/50 border-slate-700">
                    <CardHeader>
                      <CardTitle className="text-white">Monthly Review</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                        <div>
                          <p className="text-xs text-slate-400">Total Trades</p>
                          <p className="text-2xl font-bold text-white">{monthlyReport.trades}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Net P&L</p>
                          <p className={`text-2xl font-bold ${(monthlyReport.stats?.netProfit || 0) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            ${(monthlyReport.stats?.netProfit || 0).toFixed(2)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Win Rate</p>
                          <p className="text-2xl font-bold text-white">{(monthlyReport.stats?.winRate || 0).toFixed(1)}%</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Profit Factor</p>
                          <p className="text-2xl font-bold text-white">{(monthlyReport.stats?.profitFactor || 0).toFixed(2)}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4">
                          <h4 className="text-sm font-medium text-emerald-400 mb-2">Biggest Strengths</h4>
                          <ul className="space-y-1">
                            {(monthlyReport.strengths || []).map((item, i) => (
                              <li key={i} className="text-sm text-slate-300">{item}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
                          <h4 className="text-sm font-medium text-red-400 mb-2">Biggest Weaknesses</h4>
                          <ul className="space-y-1">
                            {(monthlyReport.weaknesses || []).length > 0 ? (
                              (monthlyReport.weaknesses || []).map((item, i) => (
                                <li key={i} className="text-sm text-slate-300">{item}</li>
                              ))
                            ) : (
                              <li className="text-sm text-emerald-400">No major weaknesses identified</li>
                            )}
                          </ul>
                        </div>
                      </div>

                      <div className="mt-4 bg-purple-500/10 border border-purple-500/20 rounded-lg p-4">
                        <h4 className="text-sm font-medium text-purple-400 mb-2">Action Plan for Next Month</h4>
                        <ul className="space-y-1">
                          {(monthlyReport.actionPlan || []).map((item, i) => (
                            <li key={i} className="text-sm text-slate-300 flex items-start gap-2">
                              <span className="text-purple-400">{i + 1}.</span>
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <Card className="bg-slate-800/50 border-slate-700">
                    <CardContent className="p-12 text-center">
                      <p className="text-slate-400">No trades this month</p>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </AppShell>
  )
}
