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
  TrendingUp,
  TrendingDown,
  Clock,
  Calendar,
  Target,
  AlertTriangle,
  BarChart3,
  Zap,
  Brain,
  Lightbulb,
  CheckCircle,
  Trophy
} from 'lucide-react'
import { format } from 'date-fns'
import { WinLossPatterns } from '@/components/win-loss-patterns'

interface Pattern {
  id: string
  category: 'time' | 'day' | 'session' | 'risk' | 'behavior' | 'symbol'
  title: string
  description: string
  confidence: number
  impact: 'high' | 'medium' | 'low'
  action: string
  metric?: string
}

export default function PatternDiscoveryPage() {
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

  const patterns = useMemo(() => {
    if (trades.length < 5) return []

    const discoveredPatterns: Pattern[] = []

    // ===== TIME PATTERNS =====
    const hourlyPerformance = new Map<number, { trades: Trade[], pnl: number }>()
    trades.forEach(trade => {
      const hour = new Date(trade.open_time).getUTCHours()
      const current = hourlyPerformance.get(hour) || { trades: [], pnl: 0 }
      hourlyPerformance.set(hour, {
        trades: [...current.trades, trade],
        pnl: current.pnl + trade.profit
      })
    })

    // Find best hour
    let bestHour = { hour: 0, pnl: -Infinity, count: 0 }
    let worstHour = { hour: 0, pnl: Infinity, count: 0 }
    hourlyPerformance.forEach((data, hour) => {
      if (data.trades.length >= 3) {
        if (data.pnl > bestHour.pnl) {
          bestHour = { hour, pnl: data.pnl, count: data.trades.length }
        }
        if (data.pnl < worstHour.pnl) {
          worstHour = { hour, pnl: data.pnl, count: data.trades.length }
        }
      }
    })

    if (bestHour.pnl > 0) {
      const hourTrades = hourlyPerformance.get(bestHour.hour)!.trades
      const winRate = (hourTrades.filter(t => t.profit > 0).length / hourTrades.length) * 100
      discoveredPatterns.push({
        id: 'time-1',
        category: 'time',
        title: `${bestHour.hour}:00 UTC is your most profitable hour`,
        description: `${winRate.toFixed(0)}% win rate with ${bestHour.count} trades. Total profit: ${bestHour.pnl.toFixed(2)}`,
        confidence: Math.min(95, 70 + bestHour.count * 2),
        impact: bestHour.pnl > 100 ? 'high' : 'medium',
        action: `Prioritize trading around ${bestHour.hour}:00 UTC. Focus your analysis during this window.`
      })
    }

    if (worstHour.pnl < 0 && worstHour.hour !== bestHour.hour) {
      const hourTrades = hourlyPerformance.get(worstHour.hour)!.trades
      const winRate = (hourTrades.filter(t => t.profit > 0).length / hourTrades.length) * 100
      discoveredPatterns.push({
        id: 'time-2',
        category: 'time',
        title: `${worstHour.hour}:00 UTC shows negative performance`,
        description: `${winRate.toFixed(0)}% win rate with ${worstHour.count} trades. Total loss: ${worstHour.pnl.toFixed(2)}`,
        confidence: Math.min(95, 70 + worstHour.count * 2),
        impact: Math.abs(worstHour.pnl) > 100 ? 'high' : 'medium',
        action: `Avoid trading during ${worstHour.hour}:00 UTC or significantly reduce position size.`
      })
    }

    // Duration patterns
    const shortTrades = trades.filter(t => t.duration_minutes <= 5)
    const mediumTrades = trades.filter(t => t.duration_minutes > 5 && t.duration_minutes <= 30)
    const longTrades = trades.filter(t => t.duration_minutes > 30)

    if (shortTrades.length >= 5 && mediumTrades.length >= 5) {
      const shortPnl = shortTrades.reduce((sum, t) => sum + t.profit, 0)
      const mediumPnl = mediumTrades.reduce((sum, t) => sum + t.profit, 0)

      if (shortPnl > mediumPnl * 1.5) {
        discoveredPatterns.push({
          id: 'time-3',
          category: 'time',
          title: 'Short-term trades outperform longer holds',
          description: `Trades under 5 minutes: ${shortPnl.toFixed(2)} P&L. Trades 5-30 min: ${mediumPnl.toFixed(2)} P&L`,
          confidence: 75,
          impact: 'medium',
          action: 'Consider scalp-style setups. Your edge appears stronger in quick momentum moves.'
        })
      } else if (mediumPnl > shortPnl * 1.5) {
        discoveredPatterns.push({
          id: 'time-4',
          category: 'time',
          title: 'Medium-term trades significantly outperform scalps',
          description: `Trades 5-30 min: ${mediumPnl.toFixed(2)} P&L. Under 5 min: ${shortPnl.toFixed(2)} P&L`,
          confidence: 75,
          impact: 'medium',
          action: 'Give trades more room to develop. Avoid taking quick small profits.'
        })
      }
    }

    if (longTrades.length >= 5) {
      const longPnl = longTrades.reduce((sum, t) => sum + t.profit, 0)
      const otherPnl = trades.filter(t => t.duration_minutes <= 30).reduce((sum, t) => sum + t.profit, 0)
      if (longPnl < 0 && otherPnl > 0) {
        discoveredPatterns.push({
          id: 'time-5',
          category: 'time',
          title: 'Trades over 30 minutes lose money',
          description: `Long trades: ${longPnl.toFixed(2)} P&L. Shorter trades: ${otherPnl.toFixed(2)} P&L`,
          confidence: 80,
          impact: 'high',
          action: 'Set time-based exits. Avoid holding trades beyond 30 minutes.'
        })
      }
    }

    // ===== DAY PATTERNS =====
    const dayPerformance = new Map<string, { trades: Trade[], pnl: number }>()
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    trades.forEach(trade => {
      const day = dayNames[new Date(trade.open_time).getDay()]
      const current = dayPerformance.get(day) || { trades: [], pnl: 0 }
      dayPerformance.set(day, {
        trades: [...current.trades, trade],
        pnl: current.pnl + trade.profit
      })
    })

    let bestDay = { day: '', pnl: -Infinity, count: 0 }
    let worstDay = { day: '', pnl: Infinity, count: 0 }

    dayPerformance.forEach((data, day) => {
      if (data.trades.length >= 3) {
        if (data.pnl > bestDay.pnl) {
          bestDay = { day, pnl: data.pnl, count: data.trades.length }
        }
        if (data.pnl < worstDay.pnl) {
          worstDay = { day, pnl: data.pnl, count: data.trades.length }
        }
      }
    })

    if (bestDay.pnl > 0) {
      const dayTrades = dayPerformance.get(bestDay.day)!.trades
      const totalPnl = trades.reduce((sum, t) => sum + t.profit, 0)
      const dayShare = (bestDay.pnl / totalPnl) * 100
      discoveredPatterns.push({
        id: 'day-1',
        category: 'day',
        title: `${bestDay.day} produces ${dayShare.toFixed(0)}% of total profits`,
        description: `${bestDay.count} trades with ${bestDay.pnl.toFixed(2)} profit`,
        confidence: Math.min(95, 75 + bestDay.count),
        impact: 'high',
        action: `Maximize trading activity on ${bestDay.day}. Prepare your best setups for this day.`
      })
    }

    if (worstDay.pnl < 0 && worstDay.day !== bestDay.day) {
      const dayTrades = dayPerformance.get(worstDay.day)!.trades
      const winRate = (dayTrades.filter(t => t.profit > 0).length / dayTrades.length) * 100
      discoveredPatterns.push({
        id: 'day-2',
        category: 'day',
        title: `${worstDay.day} has the lowest win rate`,
        description: `${winRate.toFixed(0)}% win rate with ${worstDay.count} trades. Loss: ${worstDay.pnl.toFixed(2)}`,
        confidence: Math.min(90, 70 + worstDay.count),
        impact: Math.abs(worstDay.pnl) > 100 ? 'high' : 'medium',
        action: `Reduce trading activity on ${worstDay.day}s. Focus on quality, not quantity.`
      })
    }

    // First trade of day pattern
    const tradesByDate = new Map<string, Trade[]>()
    trades.forEach(trade => {
      const dateStr = format(new Date(trade.open_time), 'yyyy-MM-dd')
      const current = tradesByDate.get(dateStr) || []
      current.push(trade)
      tradesByDate.set(dateStr, current)
    })

    const firstTrades: Trade[] = []
    tradesByDate.forEach(dayTrades => {
      const sorted = [...dayTrades].sort((a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime())
      if (sorted.length > 0) firstTrades.push(sorted[0])
    })

    if (firstTrades.length >= 5) {
      const firstTradePnl = firstTrades.reduce((sum, t) => sum + t.profit, 0)
      const firstWinRate = (firstTrades.filter(t => t.profit > 0).length / firstTrades.length) * 100
      const otherTrades = trades.filter(t => !firstTrades.includes(t))
      const otherPnl = otherTrades.reduce((sum, t) => sum + t.profit, 0)
      const otherWinRate = otherTrades.length > 0 ? (otherTrades.filter(t => t.profit > 0).length / otherTrades.length) * 100 : 0

      if (firstWinRate > otherWinRate + 15) {
        discoveredPatterns.push({
          id: 'day-3',
          category: 'day',
          title: 'Your first trade of the day performs best',
          description: `First trade win rate: ${firstWinRate.toFixed(0)}% vs ${otherWinRate.toFixed(0)}% for subsequent trades`,
          confidence: 80,
          impact: 'medium',
          action: 'Prepare thoroughly for your first trade. It sets the tone for your session.'
        })
      }
    }

    // ===== SESSION PATTERNS =====
    const sessionPerformance = new Map<string, { trades: Trade[], pnl: number }>()
    trades.forEach(trade => {
      const hour = new Date(trade.open_time).getUTCHours()
      let session = 'Off-Hours'
      if (hour >= 7 && hour < 16) session = 'London'
      else if (hour >= 13 && hour < 22) session = 'New York'
      else if (hour >= 0 && hour < 9) session = 'Asian'

      const current = sessionPerformance.get(session) || { trades: [], pnl: 0 }
      sessionPerformance.set(session, {
        trades: [...current.trades, trade],
        pnl: current.pnl + trade.profit
      })
    })

    let bestSession = { session: '', pnl: -Infinity, count: 0 }
    sessionPerformance.forEach((data, session) => {
      if (data.trades.length >= 5 && data.pnl > bestSession.pnl) {
        bestSession = { session, pnl: data.pnl, count: data.trades.length }
      }
    })

    if (bestSession.session) {
      const sessionTrades = sessionPerformance.get(bestSession.session)!.trades
      const winRate = (sessionTrades.filter(t => t.profit > 0).length / sessionTrades.length) * 100
      discoveredPatterns.push({
        id: 'session-1',
        category: 'session',
        title: `${bestSession.session} session is your most profitable`,
        description: `${winRate.toFixed(0)}% win rate across ${bestSession.count} trades. Total: ${bestSession.pnl.toFixed(2)}`,
        confidence: Math.min(92, 75 + bestSession.count),
        impact: 'high',
        action: `Trade primarily during the ${bestSession.session} session. Align your schedule with this window.`
      })
    }

    sessionPerformance.forEach((data, session) => {
      if (data.trades.length >= 5 && data.pnl < -50) {
        const winRate = (data.trades.filter(t => t.profit > 0).length / data.trades.length) * 100
        discoveredPatterns.push({
          id: `session-${session}`,
          category: 'session',
          title: `${session} session underperforming`,
          description: `${winRate.toFixed(0)}% win rate with ${data.pnl.toFixed(2)} loss`,
          confidence: 78,
          impact: 'medium',
          action: `Consider avoiding ${session} session or improving your setup selection.`
        })
      }
    })

    // ===== RISK PATTERNS =====
    // Lot size analysis
    const lotSizes = trades.map(t => t.lot_size)
    const avgLotSize = lotSizes.reduce((a, b) => a + b, 0) / lotSizes.length

    const largeTrades = trades.filter(t => t.lot_size > avgLotSize * 1.5)
    const smallTrades = trades.filter(t => t.lot_size < avgLotSize * 0.7)

    if (largeTrades.length >= 5 && smallTrades.length >= 5) {
      const largePnl = largeTrades.reduce((sum, t) => sum + t.profit, 0)
      const smallPnl = smallTrades.reduce((sum, t) => sum + t.profit, 0)

      if (largePnl < smallPnl) {
        const largeWinRate = (largeTrades.filter(t => t.profit > 0).length / largeTrades.length) * 100
        const smallWinRate = (smallTrades.filter(t => t.profit > 0).length / smallTrades.length) * 100
        discoveredPatterns.push({
          id: 'risk-1',
          category: 'risk',
          title: 'Large lot sizes reduce profitability',
          description: `Large positions: ${largeWinRate.toFixed(0)}% win rate. Normal positions: ${smallWinRate.toFixed(0)}% win rate`,
          confidence: 82,
          impact: 'high',
          action: 'Standardize your position sizing. Larger sizes may be causing emotional decisions.'
        })
      }
    }

    // Consecutive losses pattern
    const sortedTrades = [...trades].sort((a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime())
    let tradesAfterLosses: Trade[] = []
    let consecutiveLosses = 0

    for (let i = 0; i < sortedTrades.length; i++) {
      if (i > 0 && sortedTrades[i - 1].profit < 0) {
        consecutiveLosses++
        if (consecutiveLosses >= 2) {
          tradesAfterLosses.push(sortedTrades[i])
        }
      } else {
        consecutiveLosses = 0
      }
    }

    if (tradesAfterLosses.length >= 5) {
      const pnlAfterLoss = tradesAfterLosses.reduce((sum, t) => sum + t.profit, 0)
      const winRateAfterLoss = (tradesAfterLosses.filter(t => t.profit > 0).length / tradesAfterLosses.length) * 100
      const normalTrades = sortedTrades.filter(t => !tradesAfterLosses.includes(t))
      const normalWinRate = normalTrades.length > 0 ? (normalTrades.filter(t => t.profit > 0).length / normalTrades.length) * 100 : 0

      if (winRateAfterLoss < normalWinRate - 15) {
        discoveredPatterns.push({
          id: 'risk-2',
          category: 'risk',
          title: 'Trades after consecutive losses underperform',
          description: `After 2+ losses: ${winRateAfterLoss.toFixed(0)}% win rate vs ${normalWinRate.toFixed(0)}% normally`,
          confidence: 85,
          impact: 'high',
          action: 'Implement a mandatory cooldown after 2 consecutive losses. Step away for 30 minutes.'
        })
      }
    }

    // ===== BEHAVIOR PATTERNS =====
    // Overtrading detection
    const tradingDays = tradesByDate.size
    const avgTradesPerDay = trades.length / Math.max(1, tradingDays)

    if (avgTradesPerDay > 5) {
      const highActivityDays = Array.from(tradesByDate.entries()).filter(([_, ts]) => ts.length > 7)
      const highDayPnl = highActivityDays.reduce((sum, [_, ts]) => sum + ts.reduce((s, t) => s + t.profit, 0), 0)
      const lowActivityDays = Array.from(tradesByDate.entries()).filter(([_, ts]) => ts.length <= 5)
      const lowDayPnl = lowActivityDays.reduce((sum, [_, ts]) => sum + ts.reduce((s, t) => s + t.profit, 0), 0)

      if (lowDayPnl > highDayPnl && highActivityDays.length >= 3) {
        discoveredPatterns.push({
          id: 'behav-1',
          category: 'behavior',
          title: 'Overtrading reduces performance',
          description: `Days with 5 or fewer trades: ${lowDayPnl.toFixed(2)} P&L. Days with 7+ trades: ${highDayPnl.toFixed(2)} P&L`,
          confidence: 88,
          impact: 'high',
          action: 'Set a hard limit of 5 trades per day. Focus on quality over quantity.'
        })
      }
    }

    // Revenge trading pattern
    const increasingLotAfterLoss = trades.filter((trade, idx) => {
      if (idx === 0) return false
      const prevTrade = sortedTrades[idx - 1]
      return prevTrade.profit < 0 && trade.lot_size > prevTrade.lot_size * 1.3
    })

    if (increasingLotAfterLoss.length >= 3) {
      const revengePnl = increasingLotAfterLoss.reduce((sum, t) => sum + t.profit, 0)
      const revengeWinRate = (increasingLotAfterLoss.filter(t => t.profit > 0).length / increasingLotAfterLoss.length) * 100
      discoveredPatterns.push({
        id: 'behav-2',
        category: 'behavior',
        title: 'Revenge trading detected',
        description: `${increasingLotAfterLoss.length} instances of increasing lot size after losses. Win rate: ${revengeWinRate.toFixed(0)}%`,
        confidence: 90,
        impact: 'high',
        action: 'Never increase position size after a losing trade. This is emotional trading. Implement a stop-loss protocol.'
      })
    }

    // ===== SYMBOL PATTERNS =====
    const symbolPerformance = new Map<string, { trades: Trade[], pnl: number }>()
    trades.forEach(trade => {
      const current = symbolPerformance.get(trade.symbol) || { trades: [], pnl: 0 }
      symbolPerformance.set(trade.symbol, {
        trades: [...current.trades, trade],
        pnl: current.pnl + trade.profit
      })
    })

    let bestSymbol = { symbol: '', pnl: -Infinity, count: 0 }
    let worstSymbol = { symbol: '', pnl: Infinity, count: 0 }

    symbolPerformance.forEach((data, symbol) => {
      if (data.trades.length >= 5) {
        if (data.pnl > bestSymbol.pnl) {
          bestSymbol = { symbol, pnl: data.pnl, count: data.trades.length }
        }
        if (data.pnl < worstSymbol.pnl) {
          worstSymbol = { symbol, pnl: data.pnl, count: data.trades.length }
        }
      }
    })

    if (bestSymbol.symbol) {
      const symbolTrades = symbolPerformance.get(bestSymbol.symbol)!.trades
      const totalPnl = trades.reduce((sum, t) => sum + t.profit, 0)
      const symbolShare = totalPnl !== 0 ? (bestSymbol.pnl / totalPnl) * 100 : 0
      const winRate = (symbolTrades.filter(t => t.profit > 0).length / symbolTrades.length) * 100

      discoveredPatterns.push({
        id: 'symbol-1',
        category: 'symbol',
        title: `${bestSymbol.symbol} accounts for ${Math.abs(symbolShare).toFixed(0)}% of profits`,
        description: `${winRate.toFixed(0)}% win rate over ${bestSymbol.count} trades. Total: ${bestSymbol.pnl.toFixed(2)}`,
        confidence: Math.min(95, 80 + bestSymbol.count),
        impact: 'high',
        action: `Focus your analysis on ${bestSymbol.symbol}. This is your edge instrument.`
      })
    }

    if (worstSymbol.symbol && worstSymbol.symbol !== bestSymbol.symbol) {
      const symbolTrades = symbolPerformance.get(worstSymbol.symbol)!.trades
      const winRate = (symbolTrades.filter(t => t.profit > 0).length / symbolTrades.length) * 100

      if (worstSymbol.pnl < -50) {
        discoveredPatterns.push({
          id: 'symbol-2',
          category: 'symbol',
          title: `${worstSymbol.symbol} shows negative expectancy`,
          description: `${winRate.toFixed(0)}% win rate. Total loss: ${worstSymbol.pnl.toFixed(2)}`,
          confidence: 78,
          impact: 'medium',
          action: `Consider reducing or eliminating ${worstSymbol.symbol} trades until you understand why it underperforms.`
        })
      }
    }

    // Multi-symbol analysis
    if (symbolPerformance.size >= 3) {
      const profitableSymbols = Array.from(symbolPerformance.entries())
        .filter(([_, data]) => data.trades.length >= 3 && data.pnl > 0)
      const losingSymbols = Array.from(symbolPerformance.entries())
        .filter(([_, data]) => data.trades.length >= 3 && data.pnl < 0)

      if (profitableSymbols.length < losingSymbols.length) {
        discoveredPatterns.push({
          id: 'symbol-3',
          category: 'symbol',
          title: 'Most instruments traded show negative returns',
          description: `${profitableSymbols.length} profitable symbols vs ${losingSymbols.length} losing symbols`,
          confidence: 75,
          impact: 'high',
          action: 'Narrow your focus to only your profitable instruments. Quality over quantity.'
        })
      }
    }

    return discoveredPatterns
  }, [trades])

  const patternsByCategory = useMemo(() => {
    return {
      time: patterns.filter(p => p.category === 'time'),
      day: patterns.filter(p => p.category === 'day'),
      session: patterns.filter(p => p.category === 'session'),
      risk: patterns.filter(p => p.category === 'risk'),
      behavior: patterns.filter(p => p.category === 'behavior'),
      symbol: patterns.filter(p => p.category === 'symbol')
    }
  }, [patterns])

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'time': return <Clock className="h-4 w-4" />
      case 'day': return <Calendar className="h-4 w-4" />
      case 'session': return <Target className="h-4 w-4" />
      case 'risk': return <AlertTriangle className="h-4 w-4" />
      case 'behavior': return <Brain className="h-4 w-4" />
      case 'symbol': return <BarChart3 className="h-4 w-4" />
      default: return <Lightbulb className="h-4 w-4" />
    }
  }

  const getImpactColor = (impact: string) => {
    switch (impact) {
      case 'high': return 'bg-red-500/20 text-red-400 border-red-500/50'
      case 'medium': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50'
      case 'low': return 'bg-blue-500/20 text-blue-400 border-blue-500/50'
      default: return 'bg-slate-500/20 text-slate-400'
    }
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

  if (trades.length < 5) {
    return (
      <AppShell>
        <div className="p-8">
          <div className="max-w-7xl mx-auto">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-12 text-center">
                <Brain className="h-16 w-16 text-slate-600 mx-auto mb-4" />
                <h2 className="text-xl font-bold text-white mb-2">Need More Data</h2>
                <p className="text-slate-400">Import at least 5 trades for pattern discovery to begin.</p>
                <p className="text-slate-500 text-sm mt-2">Currently have {trades.length} trades</p>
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
              <Brain className="h-7 w-7 text-emerald-500" />
              Pattern Discovery Center
            </h1>
            <p className="text-slate-400 mt-1">AI-discovered insights from your trading history</p>
          </div>
          <div className="text-right">
            <p className="text-slate-400 text-sm">Insights Discovered</p>
            <p className="text-3xl font-bold text-white">{patterns.length}</p>
          </div>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
          {Object.entries(patternsByCategory).map(([category, categoryPatterns]) => (
            <Card key={category} className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-4 text-center">
                <div className="flex justify-center mb-2 text-slate-400">
                  {getCategoryIcon(category)}
                </div>
                <p className="text-2xl font-bold text-white">{categoryPatterns.length}</p>
                <p className="text-xs text-slate-400 capitalize">{category}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Patterns by Category */}
        <Tabs defaultValue="all" className="space-y-4">
          <TabsList className="bg-slate-800/50 border-slate-700">
            <TabsTrigger value="all" className="text-white data-[state=active]:bg-emerald-500/20">
              All ({patterns.length})
            </TabsTrigger>
            <TabsTrigger value="winloss" className="text-white data-[state=active]:bg-emerald-500/20">
              <Trophy className="h-3.5 w-3.5 mr-1.5" />
              Win/Loss Patterns
            </TabsTrigger>
            {Object.entries(patternsByCategory).map(([category, categoryPatterns]) => (
              <TabsTrigger
                key={category}
                value={category}
                className="text-white data-[state=active]:bg-emerald-500/20 capitalize"
              >
                {category} ({categoryPatterns.length})
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="all" className="space-y-3">
            {patterns.length === 0 ? (
              <Card className="bg-slate-800/50 border-slate-700">
                <CardContent className="p-8 text-center text-slate-400">
                  <Lightbulb className="h-12 w-12 mx-auto mb-3 opacity-50" />
                  <p>Upload more trades to discover patterns</p>
                </CardContent>
              </Card>
            ) : (
              patterns.map(pattern => (
                <PatternCard key={pattern.id} pattern={pattern} getCategoryIcon={getCategoryIcon} getImpactColor={getImpactColor} />
              ))
            )}
          </TabsContent>

          <TabsContent value="winloss" className="space-y-3">
            <WinLossPatterns trades={trades} />
          </TabsContent>

          {Object.entries(patternsByCategory).map(([category, categoryPatterns]) => (
            <TabsContent key={category} value={category} className="space-y-3">
              {categoryPatterns.length === 0 ? (
                <Card className="bg-slate-800/50 border-slate-700">
                  <CardContent className="p-8 text-center text-slate-400">
                    No {category} patterns discovered yet
                  </CardContent>
                </Card>
              ) : (
                categoryPatterns.map(pattern => (
                  <PatternCard key={pattern.id} pattern={pattern} getCategoryIcon={getCategoryIcon} getImpactColor={getImpactColor} />
                ))
              )}
            </TabsContent>
          ))}
        </Tabs>
        </div>
      </div>
    </AppShell>
  )
}

function PatternCard({ pattern, getCategoryIcon, getImpactColor }: { pattern: Pattern; getCategoryIcon: (cat: string) => React.ReactNode; getImpactColor: (impact: string) => string }) {
  return (
    <Card className="bg-slate-800/50 border-slate-700 hover:bg-slate-800/70 transition-colors">
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-700/50 rounded-lg text-slate-300">
              {getCategoryIcon(pattern.category)}
            </div>
            <div>
              <h3 className="font-semibold text-white">{pattern.title}</h3>
              <p className="text-sm text-slate-400 mt-1">{pattern.description}</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Badge className={getImpactColor(pattern.impact)}>
              {pattern.impact.toUpperCase()}
            </Badge>
            <span className="text-xs text-slate-500">
              {pattern.confidence}% confidence
            </span>
          </div>
        </div>

        <div className="mt-4 p-3 bg-slate-700/30 rounded-lg border-l-2 border-emerald-500">
          <p className="text-sm flex items-start gap-2">
            <CheckCircle className="h-4 w-4 text-emerald-500 mt-0.5 flex-shrink-0" />
            <span className="text-slate-300">
              <span className="text-emerald-400 font-medium">Action: </span>
              {pattern.action}
            </span>
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
