import { Trade, DashboardStats, ChartDataPoint, EquityCurveData, SessionPerformance, TimeAnalysis, BehaviorAnalysis } from '@/lib/types/trading'
import { format, parseISO, startOfMonth, startOfWeek, isWithinInterval, differenceInMinutes } from 'date-fns'

export function calculateStats(trades: Trade[]): DashboardStats {
  if (trades.length === 0) {
    return {
      totalTrades: 0,
      netProfit: 0,
      grossProfit: 0,
      grossLoss: 0,
      winRate: 0,
      lossRate: 0,
      profitFactor: 0,
      averageWinner: 0,
      averageLoser: 0,
      largestWinner: 0,
      largestLoser: 0,
      averageRR: 0,
      averageDuration: 0,
      consecutiveWins: 0,
      consecutiveLosses: 0,
      totalCommissions: 0
    }
  }

  const winners = trades.filter(t => t.profit > 0)
  const losers = trades.filter(t => t.profit < 0)
  const grossProfit = winners.reduce((sum, t) => sum + t.profit, 0)
  const grossLoss = Math.abs(losers.reduce((sum, t) => sum + t.profit, 0))
  const netProfit = trades.reduce((sum, t) => sum + t.profit, 0)
  const totalCommissions = trades.reduce((sum, t) => sum + (t.commission || 0), 0)

  let consecutiveWins = 0
  let consecutiveLosses = 0
  let currentWins = 0
  let currentLosses = 0

  const sortedTrades = [...trades].sort((a, b) =>
    new Date(a.open_time).getTime() - new Date(b.open_time).getTime()
  )

  for (const trade of sortedTrades) {
    if (trade.profit > 0) {
      currentWins++
      currentLosses = 0
      consecutiveWins = Math.max(consecutiveWins, currentWins)
    } else if (trade.profit < 0) {
      currentLosses++
      currentWins = 0
      consecutiveLosses = Math.max(consecutiveLosses, currentLosses)
    }
  }

  const averageDuration = trades.reduce((sum, t) => sum + (t.duration_minutes || 0), 0) / trades.length

  return {
    totalTrades: trades.length,
    netProfit,
    grossProfit,
    grossLoss,
    winRate: trades.length > 0 ? (winners.length / trades.length) * 100 : 0,
    lossRate: trades.length > 0 ? (losers.length / trades.length) * 100 : 0,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0,
    averageWinner: winners.length > 0 ? grossProfit / winners.length : 0,
    averageLoser: losers.length > 0 ? grossLoss / losers.length : 0,
    largestWinner: Math.max(0, ...trades.map(t => t.profit)),
    largestLoser: Math.min(0, ...trades.map(t => t.profit)),
    averageRR: 0,
    averageDuration,
    consecutiveWins,
    consecutiveLosses,
    totalCommissions
  }
}

export function calculateEquityCurve(trades: Trade[]): ChartDataPoint[] {
  if (trades.length === 0) return []

  const sortedTrades = [...trades].sort((a, b) =>
    new Date(a.open_time).getTime() - new Date(b.open_time).getTime()
  )

  let equity = 0
  return sortedTrades.map(trade => {
    equity += trade.profit
    return {
      date: format(new Date(trade.open_time), 'MMM dd'),
      value: equity
    }
  })
}

export function calculateDailyPnL(trades: Trade[]): ChartDataPoint[] {
  if (trades.length === 0) return []

  const dailyMap = new Map<string, number>()

  for (const trade of trades) {
    const dateKey = format(new Date(trade.open_time), 'yyyy-MM-dd')
    const currentPnL = dailyMap.get(dateKey) || 0
    dailyMap.set(dateKey, currentPnL + trade.profit)
  }

  return Array.from(dailyMap.entries())
    .map(([date, value]) => ({
      date: format(parseISO(date), 'MMM dd'),
      value
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-30)
}

export function calculateWeeklyPnL(trades: Trade[]): ChartDataPoint[] {
  if (trades.length === 0) return []

  const weeklyMap = new Map<string, number>()

  for (const trade of trades) {
    const date = new Date(trade.open_time)
    const weekStart = startOfWeek(date)
    const weekKey = format(weekStart, 'yyyy-MM-dd')
    const currentPnL = weeklyMap.get(weekKey) || 0
    weeklyMap.set(weekKey, currentPnL + trade.profit)
  }

  return Array.from(weeklyMap.entries())
    .map(([date, value]) => ({
      date: format(parseISO(date), 'MMM dd'),
      value
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-12)
}

export function calculateMonthlyPnL(trades: Trade[]): ChartDataPoint[] {
  if (trades.length === 0) return []

  const monthlyMap = new Map<string, number>()

  for (const trade of trades) {
    const monthStart = startOfMonth(new Date(trade.open_time))
    const monthKey = format(monthStart, 'yyyy-MM-dd')
    const currentPnL = monthlyMap.get(monthKey) || 0
    monthlyMap.set(monthKey, currentPnL + trade.profit)
  }

  return Array.from(monthlyMap.entries())
    .map(([date, value]) => ({
      date: format(parseISO(date), 'MMM yyyy'),
      value
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-6)
}

export function calculateSessionPerformance(trades: Trade[]): SessionPerformance[] {
  const sessions: Record<string, { trades: Trade[], pnl: number }> = {
    'London': { trades: [], pnl: 0 },
    'New York': { trades: [], pnl: 0 },
    'Asian': { trades: [], pnl: 0 },
    'Overlap': { trades: [], pnl: 0 }
  }

  for (const trade of trades) {
    const hour = new Date(trade.open_time).getUTCHours()
    let session: string

    if (hour >= 7 && hour < 16) {
      session = 'London'
    } else if (hour >= 13 && hour < 22) {
      session = 'New York'
    } else if (hour >= 0 && hour < 9) {
      session = 'Asian'
    } else {
      session = 'Overlap'
    }

    sessions[session].trades.push(trade)
    sessions[session].pnl += trade.profit
  }

  return Object.entries(sessions).map(([session, data]) => {
    const winners = data.trades.filter(t => t.profit > 0)
    const losers = data.trades.filter(t => t.profit < 0)
    const grossProfit = winners.reduce((sum, t) => sum + t.profit, 0)
    const grossLoss = Math.abs(losers.reduce((sum, t) => sum + t.profit, 0))

    return {
      session: session as 'London' | 'New York' | 'Asian' | 'Overlap',
      winRate: data.trades.length > 0 ? (winners.length / data.trades.length) * 100 : 0,
      profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0,
      netPnL: data.pnl,
      tradeCount: data.trades.length
    }
  })
}

export function calculateTimeAnalysis(trades: Trade[]): TimeAnalysis[] {
  const analysis: TimeAnalysis[] = []
  const dayPerformance = new Map<string, { wins: number, losses: number, pnl: number }>()

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

  for (const trade of trades) {
    const date = new Date(trade.open_time)
    const dayOfWeek = dayNames[date.getDay()]

    const current = dayPerformance.get(dayOfWeek) || { wins: 0, losses: 0, pnl: 0 }
    if (trade.profit > 0) {
      current.wins++
    } else if (trade.profit < 0) {
      current.losses++
    }
    current.pnl += trade.profit
    dayPerformance.set(dayOfWeek, current)
  }

  const dayEntries = Array.from(dayPerformance.entries())
  for (const [dayOfWeek, data] of dayEntries) {
    const total = data.wins + data.losses
    analysis.push({
      dayOfWeek,
      hour: 0,
      month: '',
      winRate: total > 0 ? (data.wins / total) * 100 : 0,
      netPnL: data.pnl,
      tradeCount: total
    })
  }

  return analysis
}

export function calculateBehaviorAnalysis(trades: Trade[]): BehaviorAnalysis[] {
  const behaviors: BehaviorAnalysis[] = []

  let overtradingScore = 50
  let revengeTradingScore = 50
  let riskConsistencyScore = 50
  let holdingLosersScore = 50
  let closingWinnersScore = 50

  if (trades.length >= 10) {
    const avgTradesPerDay = trades.length / Math.max(1, new Set(trades.map(t =>
      format(new Date(t.open_time), 'yyyy-MM-dd')
    )).size)

    if (avgTradesPerDay > 5) {
      overtradingScore = Math.max(10, 50 - (avgTradesPerDay - 5) * 5)
      behaviors.push({
        category: 'Overtrading',
        score: overtradingScore,
        description: `Trading ${avgTradesPerDay.toFixed(1)} times per day on average`,
        recommendation: 'Consider reducing trade frequency and focusing on quality setups'
      })
    }

    const lotSizes = trades.map(t => t.lot_size)
    const avgLotSize = lotSizes.reduce((a, b) => a + b, 0) / lotSizes.length
    const variance = lotSizes.reduce((sum, size) => sum + Math.pow(size - avgLotSize, 2), 0) / lotSizes.length
    const stdDev = Math.sqrt(variance)
    const coefficient = avgLotSize > 0 ? stdDev / avgLotSize : 0

    if (coefficient > 0.5) {
      riskConsistencyScore = Math.max(10, 50 - coefficient * 30)
      behaviors.push({
        category: 'Inconsistent Risk',
        score: riskConsistencyScore,
        description: `Lot size variation is ${Math.round(coefficient * 100)}% from average`,
        recommendation: 'Standardize your position sizing for consistent risk'
      })
    }

    let revengeTrades = 0
    const sortedTrades = [...trades].sort((a, b) =>
      new Date(a.open_time).getTime() - new Date(b.open_time).getTime()
    )
    let consecutiveLossCount = 0

    for (let i = 1; i < sortedTrades.length; i++) {
      if (sortedTrades[i - 1].profit < 0) {
        consecutiveLossCount++
        if (sortedTrades[i].lot_size > sortedTrades[i - 1].lot_size * 1.5) {
          revengeTrades++
        }
      } else {
        consecutiveLossCount = 0
      }
    }

    if (revengeTrades >= 3) {
      revengeTradingScore = Math.max(10, 50 - revengeTrades * 8)
      behaviors.push({
        category: 'Revenge Trading',
        score: revengeTradingScore,
        description: `${revengeTrades} instances of increasing lot size after losses`,
        recommendation: 'Implement a cooldown period after losing trades'
      })
    }

    const losingTrades = trades.filter(t => t.profit < 0)
    const winningTrades = trades.filter(t => t.profit > 0)
    const avgLosingDuration = losingTrades.length > 0
      ? losingTrades.reduce((sum, t) => sum + t.duration_minutes, 0) / losingTrades.length
      : 0
    const avgWinningDuration = winningTrades.length > 0
      ? winningTrades.reduce((sum, t) => sum + t.duration_minutes, 0) / winningTrades.length
      : 0

    if (avgLosingDuration > avgWinningDuration * 1.5) {
      holdingLosersScore = Math.max(10, 50 - 20)
      behaviors.push({
        category: 'Holding Losers',
        score: holdingLosersScore,
        description: `Losing trades held ${Math.round(avgLosingDuration)} mins vs winners ${Math.round(avgWinningDuration)} mins`,
        recommendation: 'Set predefined stop losses and stick to them'
      })
    }
  }

  if (behaviors.length === 0) {
    behaviors.push({
      category: 'Good Discipline',
      score: 80,
      description: 'No significant behavioral issues detected',
      recommendation: 'Continue maintaining your trading discipline'
    })
  }

  return behaviors
}

export function getBestWorstPerformers(trades: Trade[]): {
  bestDayOfWeek: string
  worstDayOfWeek: string
  bestHour: number
  worstHour: number
  bestMonth: string
  worstMonth: string
  bestSymbol: string
  worstSymbol: string
} {
  const dayPerformance = new Map<string, { pnl: number, count: number }>()
  const hourPerformance = new Map<number, { pnl: number, count: number }>()
  const monthPerformance = new Map<string, { pnl: number, count: number }>()
  const symbolPerformance = new Map<string, { pnl: number, count: number }>()

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

  for (const trade of trades) {
    const date = new Date(trade.open_time)
    const dayOfWeek = dayNames[date.getDay()]
    const hour = date.getUTCHours()
    const month = format(date, 'MMMM yyyy')
    const symbol = trade.symbol

    const updateMap = <K>(map: Map<K, { pnl: number, count: number }>, key: K) => {
      const current = map.get(key) || { pnl: 0, count: 0 }
      map.set(key, { pnl: current.pnl + trade.profit, count: current.count + 1 })
    }

    updateMap(dayPerformance, dayOfWeek)
    updateMap(hourPerformance, hour)
    updateMap(monthPerformance, month)
    updateMap(symbolPerformance, symbol)
  }

  const findBestWorst = <K>(map: Map<K, { pnl: number, count: number }>, minCount = 2) => {
    const validEntries = Array.from(map.entries()).filter(e => e[1].count >= minCount)
    if (validEntries.length === 0) return { best: null, worst: null }

    const sorted = validEntries.sort((a, b) => a[1].pnl - b[1].pnl)
    return {
      best: sorted[sorted.length - 1][0],
      worst: sorted[0][0]
    }
  }

  const days = findBestWorst(dayPerformance)
  const hours = findBestWorst(hourPerformance)
  const months = findBestWorst(monthPerformance)
  const symbols = findBestWorst(symbolPerformance, 3)

  return {
    bestDayOfWeek: days.best as string || 'N/A',
    worstDayOfWeek: days.worst as string || 'N/A',
    bestHour: hours.best as number || 0,
    worstHour: hours.worst as number || 0,
    bestMonth: months.best as string || 'N/A',
    worstMonth: months.worst as string || 'N/A',
    bestSymbol: symbols.best as string || 'N/A',
    worstSymbol: symbols.worst as string || 'N/A'
  }
}
