'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { supabase } from '@/lib/supabase/client'
import { Trade } from '@/lib/types/trading'
import { AppShell } from '@/components/app-shell'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  format,
  subDays,
  subWeeks,
  subMonths
} from 'date-fns'
import {
  AlertTriangle,
  Shield,
  TrendingDown,
  TrendingUp,
  Activity,
  Target,
  AlertCircle,
  CheckCircle,
  BarChart3,
  Gauge,
  PieChart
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

export default function RiskCenterPage() {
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

  const riskAnalysis = useMemo(() => {
    if (trades.length < 3) return null

    // Basic Risk Metrics
    const lotSizes = trades.map(t => t.lot_size)
    const avgLotSize = lotSizes.reduce((a, b) => a + b, 0) / lotSizes.length
    const maxLotSize = Math.max(...lotSizes)
    const minLotSize = Math.min(...lotSizes.filter(l => l > 0))

    // Variance analysis
    const variance = lotSizes.reduce((sum, size) => sum + Math.pow(size - avgLotSize, 2), 0) / lotSizes.length
    const standardDeviation = Math.sqrt(variance)
    const coefficientOfVariation = avgLotSize > 0 ? (standardDeviation / avgLotSize) * 100 : 0

    // Drawdown calculation
    const sortedTrades = [...trades].sort((a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime())
    let peak = 0
    let maxDrawdown = 0
    let currentEquity = 0
    let currentDrawdown = 0
    let drawdownStart: Date | null = null

    for (const trade of sortedTrades) {
      currentEquity += trade.profit
      if (currentEquity > peak) {
        peak = currentEquity
        drawdownStart = null
      }
      if (peak > 0) {
        const dd = ((peak - currentEquity) / peak) * 100
        if (dd > 0 && !drawdownStart) {
          drawdownStart = new Date(trade.open_time)
        }
        if (dd > maxDrawdown) maxDrawdown = dd
        currentDrawdown = dd
      }
    }

    // Largest single loss
    const largestLoss = Math.min(...trades.map(t => t.profit))
    const largestWin = Math.max(...trades.map(t => t.profit))

    // Risk-reward analysis
    const winners = trades.filter(t => t.profit > 0)
    const losers = trades.filter(t => t.profit < 0)
    const avgWin = winners.length > 0 ? winners.reduce((s, t) => s + t.profit, 0) / winners.length : 0
    const avgLoss = losers.length > 0 ? Math.abs(losers.reduce((s, t) => s + t.profit, 0) / losers.length) : 0
    const riskRewardRatio = avgLoss > 0 ? avgWin / avgLoss : 0

    // Risk score calculation (0-100)
    let riskScore = 50

    // Position sizing consistency
    if (coefficientOfVariation < 20) riskScore += 10
    else if (coefficientOfVariation > 50) riskScore -= 15

    // Drawdown impact
    if (maxDrawdown > 20) riskScore -= 20
    else if (maxDrawdown > 10) riskScore -= 10
    else if (maxDrawdown < 5) riskScore += 10

    // Risk-reward impact
    if (riskRewardRatio >= 2) riskScore += 10
    else if (riskRewardRatio < 1) riskScore -= 10

    // Win rate impact on risk
    const winRate = trades.length > 0 ? (winners.length / trades.length) * 100 : 0
    if (winRate >= 55) riskScore += 5
    else if (winRate < 40) riskScore -= 5

    // Overtrading risk
    const tradingDays = new Set(trades.map(t => format(new Date(t.open_time), 'yyyy-MM-dd'))).size
    const avgTradesPerDay = trades.length / Math.max(1, tradingDays)
    if (avgTradesPerDay > 5) riskScore -= 10
    else if (avgTradesPerDay <= 3) riskScore += 5

    riskScore = Math.max(0, Math.min(100, riskScore))

    // Risk consistency
    const consistencyScore = Math.max(0, 100 - coefficientOfVariation)

    // Risk warnings
    const warnings: string[] = []

    if (maxDrawdown > 15) {
      warnings.push(`Maximum drawdown of ${maxDrawdown.toFixed(1)}% indicates high risk exposure`)
    }

    if (currentDrawdown > 10) {
      warnings.push(`Currently in ${currentDrawdown.toFixed(1)}% drawdown - reduce position sizes`)
    }

    if (coefficientOfVariation > 50) {
      warnings.push(`Position size variance is ${coefficientOfVariation.toFixed(0)}% - standardize your sizing`)
    }

    if (avgTradesPerDay > 6) {
      warnings.push(`Averaging ${avgTradesPerDay.toFixed(1)} trades/day - potential overtrading risk`)
    }

    if (riskRewardRatio < 1 && avgLoss > 0) {
      warnings.push(`Risk-reward ratio of ${riskRewardRatio.toFixed(2)} is unfavorable - winners smaller than losers`)
    }

    if (largestLoss < -200) {
      warnings.push(`Largest single loss of ${largestLoss.toFixed(2)} requires risk management review`)
    }

    // Revenge trading detection
    let revengeTradeCount = 0
    for (let i = 1; i < sortedTrades.length; i++) {
      if (sortedTrades[i - 1].profit < 0 && sortedTrades[i].lot_size > sortedTrades[i - 1].lot_size * 1.5) {
        revengeTradeCount++
      }
    }
    if (revengeTradeCount >= 3) {
      warnings.push(`${revengeTradeCount} instances of increasing lot size after losses detected`)
    }

    // Risk recommendations
    const recommendations: string[] = []

    if (maxDrawdown > 10) {
      recommendations.push('Implement maximum daily loss limit equal to 3% of account')
    }

    if (coefficientOfVariation > 30) {
      recommendations.push('Standardize position sizing to 1-2% risk per trade')
    }

    if (avgTradesPerDay > 5) {
      recommendations.push('Set hard limit of 3-5 trades per day maximum')
    }

    if (riskRewardRatio < 1.5) {
      recommendations.push('Target minimum 1.5:1 risk-reward ratio on all trades')
    }

    if (revengeTradeCount >= 2) {
      recommendations.push('Implement mandatory 30-minute break after any loss')
    }

    if (recommendations.length === 0) {
      recommendations.push('Continue maintaining current risk discipline')
      recommendations.push('Consider documenting your risk rules explicitly')
    }

    // Improvement plan
    const improvementPlan: { priority: number; action: string; impact: string }[] = []

    if (maxDrawdown > 10) {
      improvementPlan.push({
        priority: 1,
        action: 'Reduce position size by 50% until drawdown recovers',
        impact: 'Cut drawdown in half'
      })
    }

    if (coefficientOfVariation > 40) {
      improvementPlan.push({
        priority: 2,
        action: 'Calculate optimal lot size and use it consistently',
        impact: '+15% consistency score'
      })
    }

    if (avgTradesPerDay > 5) {
      improvementPlan.push({
        priority: 3,
        action: 'Implement trade quality checklist before each entry',
        impact: 'Reduce overtrading by 40%'
      })
    }

    if (riskRewardRatio < 1.5) {
      improvementPlan.push({
        priority: 4,
        action: 'Only take setups with clear 1.5:1 reward potential',
        impact: 'Improve expectancy ratio'
      })
    }

    // Session risk analysis
    const sessionRisk = new Map<string, { trades: Trade[], pnl: number, maxDrawdown: number }>()
    trades.forEach(trade => {
      const hour = new Date(trade.open_time).getUTCHours()
      let session = 'Off-Hours'
      if (hour >= 7 && hour < 16) session = 'London'
      else if (hour >= 13 && hour < 22) session = 'New York'
      else if (hour >= 0 && hour < 9) session = 'Asian'

      const current = sessionRisk.get(session) || { trades: [], pnl: 0, maxDrawdown: 0 }
      sessionRisk.set(session, {
        trades: [...current.trades, trade],
        pnl: current.pnl + trade.profit,
        maxDrawdown: current.maxDrawdown
      })
    })

    const riskiestSession = Array.from(sessionRisk.entries())
      .filter(([_, data]) => data.trades.length >= 3)
      .sort((a, b) => a[1].pnl - b[1].pnl)[0]

    if (riskiestSession && riskiestSession[1].pnl < 0) {
      warnings.push(`${riskiestSession[0]} session shows negative expectancy - review risk here`)
      recommendations.push(`Reduce position size during ${riskiestSession[0]} session`)
    }

    // Day-of-week risk
    const dayRisk = new Map<string, { pnl: number, count: number }>()
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    trades.forEach(trade => {
      const day = dayNames[new Date(trade.open_time).getDay()]
      const current = dayRisk.get(day) || { pnl: 0, count: 0 }
      dayRisk.set(day, { pnl: current.pnl + trade.profit, count: current.count + 1 })
    })

    const riskiestDay = Array.from(dayRisk.entries())
      .filter(([_, data]) => data.count >= 3)
      .sort((a, b) => a[1].pnl - b[1].pnl)[0]

    if (riskiestDay && riskiestDay[1].pnl < 0) {
      warnings.push(`${riskiestDay[0]} shows consistent losses - consider reducing activity`)
    }

    return {
      avgLotSize,
      maxLotSize,
      minLotSize,
      riskScore,
      consistencyScore,
      maxDrawdown,
      currentDrawdown,
      largestLoss,
      largestWin,
      riskRewardRatio,
      avgTradesPerDay,
      coefficientOfVariation,
      warnings,
      recommendations,
      improvementPlan,
      sessionRisk: Object.fromEntries(sessionRisk),
      dayRisk: Object.fromEntries(dayRisk)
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

  if (trades.length < 3) {
    return (
      <AppShell>
        <div className="p-8">
          <div className="max-w-7xl mx-auto">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-12 text-center">
                <Shield className="h-16 w-16 text-slate-600 mx-auto mb-4" />
                <h2 className="text-xl font-bold text-white mb-2">Need More Data</h2>
                <p className="text-slate-400">Import at least 3 trades for risk analysis</p>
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
              <Shield className="h-7 w-7 text-emerald-500" />
              Risk Management Center
            </h1>
            <p className="text-slate-400 mt-1">AI-powered risk analysis and warnings</p>
            </div>
          </div>

          {/* Risk Score */}
        <Card className="bg-slate-800/50 border-slate-700">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-semibold text-white">Overall Risk Score</h2>
                <p className="text-slate-400">Based on position sizing, drawdown, and behavior analysis</p>
              </div>
              <div className={`text-6xl font-bold ${
                (riskAnalysis?.riskScore || 0) >= 70 ? 'text-emerald-400' :
                (riskAnalysis?.riskScore || 0) >= 50 ? 'text-yellow-400' : 'text-red-400'
              }`}>
                {riskAnalysis?.riskScore}/100
              </div>
            </div>

            <div className="grid grid-cols-4 gap-4">
              <div className="bg-slate-700/30 rounded-lg p-4 text-center">
                <Gauge className="h-6 w-6 text-emerald-500 mx-auto mb-2" />
                <p className="text-2xl font-bold text-white">{riskAnalysis?.consistencyScore.toFixed(0)}%</p>
                <p className="text-xs text-slate-400 mt-1">Risk Consistency</p>
              </div>
              <div className="bg-slate-700/30 rounded-lg p-4 text-center">
                <TrendingDown className="h-6 w-6 text-red-400 mx-auto mb-2" />
                <p className="text-2xl font-bold text-white">{riskAnalysis?.maxDrawdown.toFixed(1)}%</p>
                <p className="text-xs text-slate-400 mt-1">Max Drawdown</p>
              </div>
              <div className="bg-slate-700/30 rounded-lg p-4 text-center">
                <Activity className="h-6 w-6 text-yellow-400 mx-auto mb-2" />
                <p className="text-2xl font-bold text-white">{riskAnalysis?.currentDrawdown.toFixed(1)}%</p>
                <p className="text-xs text-slate-400 mt-1">Current Drawdown</p>
              </div>
              <div className="bg-slate-700/30 rounded-lg p-4 text-center">
                <PieChart className="h-6 w-6 text-blue-400 mx-auto mb-2" />
                <p className="text-2xl font-bold text-white">{riskAnalysis?.riskRewardRatio.toFixed(2)}:1</p>
                <p className="text-xs text-slate-400 mt-1">Risk:Reward</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Risk Metrics Grid */}
        <div className="grid md:grid-cols-3 gap-6">
          {/* Position Sizing */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-lg text-white flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-slate-400" />
                Position Sizing
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Average Lot Size</span>
                <span className="text-white font-bold">{riskAnalysis?.avgLotSize.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Maximum Lot Size</span>
                <span className="text-red-400 font-bold">{riskAnalysis?.maxLotSize.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Size Variation</span>
                <Badge className={riskAnalysis && riskAnalysis.coefficientOfVariation < 30 ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}>
                  {riskAnalysis?.coefficientOfVariation.toFixed(0)}% {riskAnalysis && riskAnalysis.coefficientOfVariation < 30 ? 'Good' : 'Poor'}
                </Badge>
              </div>

              <div className="pt-2 border-t border-slate-700">
                <p className="text-sm text-slate-400 mb-2">Size Consistency</p>
                <ProgressBar value={riskAnalysis?.consistencyScore || 0} className="h-2" />
              </div>
            </CardContent>
          </Card>

          {/* Drawdown Analysis */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-lg text-white flex items-center gap-2">
                <TrendingDown className="h-5 w-5 text-slate-400" />
                Drawdown Analysis
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Maximum Drawdown</span>
                <span className={`font-bold ${riskAnalysis && riskAnalysis.maxDrawdown > 15 ? 'text-red-400' : 'text-yellow-400'}`}>
                  {riskAnalysis?.maxDrawdown.toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Current Drawdown</span>
                <span className={`font-bold ${riskAnalysis && riskAnalysis.currentDrawdown > 10 ? 'text-red-400' : 'text-white'}`}>
                  {riskAnalysis?.currentDrawdown.toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Largest Single Loss</span>
                <span className="text-red-400 font-bold">{riskAnalysis?.largestLoss.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Largest Single Win</span>
                <span className="text-emerald-400 font-bold">+{riskAnalysis?.largestWin.toFixed(2)}</span>
              </div>
            </CardContent>
          </Card>

          {/* Trading Activity */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-lg text-white flex items-center gap-2">
                <Activity className="h-5 w-5 text-slate-400" />
                Trading Activity
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Avg Trades/Day</span>
                <Badge className={riskAnalysis && riskAnalysis.avgTradesPerDay <= 5 ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}>
                  {riskAnalysis?.avgTradesPerDay.toFixed(1)}
                </Badge>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Risk:Reward Ratio</span>
                <span className={`font-bold ${riskAnalysis && riskAnalysis.riskRewardRatio >= 1.5 ? 'text-emerald-400' : 'text-yellow-400'}`}>
                  {riskAnalysis?.riskRewardRatio.toFixed(2)}:1
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Risk Assessment</span>
                <Badge className={
                  riskAnalysis && riskAnalysis.riskScore >= 70 ? 'bg-emerald-500/20 text-emerald-400' :
                  riskAnalysis && riskAnalysis.riskScore >= 50 ? 'bg-yellow-500/20 text-yellow-400' :
                  'bg-red-500/20 text-red-400'
                }>
                  {riskAnalysis && riskAnalysis.riskScore >= 70 ? 'Low Risk' :
                   riskAnalysis && riskAnalysis.riskScore >= 50 ? 'Moderate Risk' : 'High Risk'}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Risk Warnings */}
        {riskAnalysis && riskAnalysis.warnings.length > 0 && (
          <Card className="bg-red-500/5 border-red-500/30">
            <CardHeader>
              <CardTitle className="text-lg text-red-400 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                Risk Warnings ({riskAnalysis.warnings.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {riskAnalysis.warnings.map((warning, idx) => (
                  <div key={idx} className="flex items-start gap-3 p-3 bg-slate-800/50 rounded-lg">
                    <AlertCircle className="h-5 w-5 text-red-400 mt-0.5 flex-shrink-0" />
                    <span className="text-slate-300">{warning}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Recommendations */}
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-lg text-white flex items-center gap-2">
              <Target className="h-5 w-5 text-emerald-500" />
              Risk Recommendations
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4">
              {riskAnalysis?.recommendations.map((rec, idx) => (
                <div key={idx} className="flex items-start gap-3 p-3 bg-emerald-500/5 border border-emerald-500/20 rounded-lg">
                  <CheckCircle className="h-5 w-5 text-emerald-400 mt-0.5 flex-shrink-0" />
                  <span className="text-slate-300">{rec}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Improvement Plan */}
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-lg text-white flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-blue-500" />
              Risk Improvement Plan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {riskAnalysis?.improvementPlan.map((item, idx) => (
                <div key={idx} className="flex items-start gap-4 p-4 bg-slate-700/30 rounded-lg">
                  <div className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold flex-shrink-0">
                    {item.priority}
                  </div>
                  <div className="flex-1">
                    <p className="text-white font-medium">{item.action}</p>
                    <p className="text-emerald-400 text-sm mt-1">Expected Impact: {item.impact}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        </div>
      </div>
    </AppShell>
  )
}
