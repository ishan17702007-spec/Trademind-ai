import { Trade, Insight, DashboardStats, BehaviorAnalysis } from '@/lib/types/trading'
import { calculateStats, calculateSessionPerformance, calculateBehaviorAnalysis, getBestWorstPerformers } from '@/lib/analytics/calculations'

interface InsightInput {
  trades: Trade[]
  stats: DashboardStats
  bestWorst: ReturnType<typeof getBestWorstPerformers>
  behaviors: BehaviorAnalysis[]
}

export function generateInsights(data: InsightInput): Partial<Insight>[] {
  const insights: Partial<Insight>[] = []
  const { trades, stats, bestWorst, behaviors } = data

  if (trades.length === 0) return insights

  // Win rate insights
  if (stats.winRate >= 60) {
    insights.push({
      insight_type: 'strength',
      insight_text: `Excellent win rate of ${stats.winRate.toFixed(1)}%. Your trade selection is strong and you're identifying setups well.`,
      confidence: 0.85,
      metadata: { category: 'win_rate', value: stats.winRate }
    })
  } else if (stats.winRate < 40) {
    insights.push({
      insight_type: 'weakness',
      insight_text: `Low win rate of ${stats.winRate.toFixed(1)}%. Consider being more selective with your trade entries and focusing on higher probability setups.`,
      confidence: 0.9,
      metadata: { category: 'win_rate', value: stats.winRate }
    })
  }

  // Profit factor insights
  if (stats.profitFactor > 2) {
    insights.push({
      insight_type: 'strength',
      insight_text: `Strong profit factor of ${stats.profitFactor.toFixed(2)}. Your risk management is excellent, with winners significantly larger than losers.`,
      confidence: 0.88,
      metadata: { category: 'profit_factor', value: stats.profitFactor }
    })
  } else if (stats.profitFactor < 1 && stats.profitFactor > 0) {
    insights.push({
      insight_type: 'weakness',
      insight_text: `Profit factor below 1 (${stats.profitFactor.toFixed(2)}). Your losers are larger than winners. Consider cutting losses earlier or letting winners run.`,
      confidence: 0.92,
      metadata: { category: 'profit_factor', value: stats.profitFactor }
    })
  }

  // Session insights
  const sessionData = calculateSessionPerformance(trades)
  const bestSession = sessionData.reduce((best, curr) =>
    curr.netPnL > best.netPnL ? curr : best
  )
  const worstSession = sessionData.reduce((worst, curr) =>
    curr.netPnL < worst.netPnL ? curr : worst
  )

  if (bestSession.tradeCount >= 5) {
    insights.push({
      insight_type: 'pattern',
      insight_text: `Your best performing session is ${bestSession.session} with $${bestSession.netPnL.toFixed(2)} profit and ${bestSession.winRate.toFixed(1)}% win rate. Consider focusing more trades during this session.`,
      confidence: 0.82,
      metadata: { category: 'session', session: bestSession.session, pnl: bestSession.netPnL }
    })
  }

  if (worstSession.tradeCount >= 5 && worstSession.netPnL < 0) {
    insights.push({
      insight_type: 'warning',
      insight_text: `Avoid trading during ${worstSession.session} session. You've lost $${Math.abs(worstSession.netPnL).toFixed(2)} with only ${worstSession.winRate.toFixed(1)}% win rate.`,
      confidence: 0.85,
      metadata: { category: 'session', session: worstSession.session, pnl: worstSession.netPnL }
    })
  }

  // Day of week insights
  if (bestWorst.bestDayOfWeek !== 'N/A') {
    insights.push({
      insight_type: 'pattern',
      insight_text: `${bestWorst.bestDayOfWeek} is your most profitable day. Consider prioritizing your trading activity on this day.`,
      confidence: 0.78,
      metadata: { category: 'day_of_week', day: bestWorst.bestDayOfWeek }
    })
  }

  if (bestWorst.worstDayOfWeek !== 'N/A') {
    insights.push({
      insight_type: 'warning',
      insight_text: `${bestWorst.worstDayOfWeek} is your least profitable day. Consider reducing position size or avoiding trades on this day.`,
      confidence: 0.78,
      metadata: { category: 'day_of_week', day: bestWorst.worstDayOfWeek }
    })
  }

  // Symbol insights
  if (bestWorst.bestSymbol !== 'N/A') {
    insights.push({
      insight_type: 'strength',
      insight_text: `${bestWorst.bestSymbol} is your best performing symbol. You have an edge trading this instrument.`,
      confidence: 0.85,
      metadata: { category: 'symbol', symbol: bestWorst.bestSymbol }
    })
  }

  if (bestWorst.worstSymbol !== 'N/A') {
    insights.push({
      insight_type: 'warning',
      insight_text: `Consider avoiding ${bestWorst.worstSymbol}. This symbol has generated your largest losses.`,
      confidence: 0.85,
      metadata: { category: 'symbol', symbol: bestWorst.worstSymbol }
    })
  }

  // Behavior insights
  for (const behavior of behaviors) {
    if (behavior.score < 50) {
      insights.push({
        insight_type: 'behavior_issue',
        insight_text: `${behavior.category}: ${behavior.description}. ${behavior.recommendation}`,
        confidence: 0.75 + (behavior.score / 200),
        metadata: { category: 'behavior', type: behavior.category, score: behavior.score }
      })
    }
  }

  // Consecutive wins/losses insights
  if (stats.consecutiveWins >= 5) {
    insights.push({
      insight_type: 'strength',
      insight_text: `Your longest winning streak is ${stats.consecutiveWins} trades. This shows you can maintain discipline and ride momentum.`,
      confidence: 0.80,
      metadata: { category: 'streak', count: stats.consecutiveWins }
    })
  }

  if (stats.consecutiveLosses >= 5) {
    insights.push({
      insight_type: 'pattern',
      insight_text: `Your longest losing streak is ${stats.consecutiveLosses} trades. Implement a "stop after X losses" rule to prevent large drawdowns.`,
      confidence: 0.82,
      metadata: { category: 'streak', count: stats.consecutiveLosses }
    })
  }

  // Average duration insights
  if (stats.averageDuration > 120) {
    insights.push({
      insight_type: 'observation',
      insight_text: `Your average trade duration is ${(stats.averageDuration / 60).toFixed(1)} hours. Consider if swing trading suits your personality better than day trading.`,
      confidence: 0.70,
      metadata: { category: 'duration', minutes: stats.averageDuration }
    })
  } else if (stats.averageDuration < 15) {
    insights.push({
      insight_type: 'observation',
      insight_text: `Your average trade duration is only ${stats.averageDuration} minutes. Very short-term trading can be stressful and lead to overtrading.`,
      confidence: 0.72,
      metadata: { category: 'duration', minutes: stats.averageDuration }
    })
  }

  // Lot size consistency analysis
  const lotSizes = trades.map(t => t.lot_size)
  const avgLotSize = lotSizes.reduce((a, b) => a + b, 0) / lotSizes.length
  const maxLotSize = Math.max(...lotSizes)
  const minLotSize = Math.min(...lotSizes)

  if (maxLotSize > avgLotSize * 3 && trades.length >= 10) {
    insights.push({
      insight_type: 'warning',
      insight_text: `You've used lot sizes up to ${maxLotSize}, which is ${(maxLotSize / avgLotSize).toFixed(1)}x your average. Large position size variation increases risk.`,
      confidence: 0.75,
      metadata: { category: 'lot_size', max: maxLotSize, avg: avgLotSize }
    })
  }

  // After losses behavior
  const sortedTrades = [...trades].sort((a, b) =>
    new Date(a.open_time).getTime() - new Date(b.open_time).getTime()
  )

  let afterLossPerformance = 0
  let afterLossCount = 0

  for (let i = 1; i < sortedTrades.length; i++) {
    if (sortedTrades[i - 1].profit < 0) {
      afterLossPerformance += sortedTrades[i].profit
      afterLossCount++
    }
  }

  if (afterLossCount >= 5) {
    const avgAfterLoss = afterLossPerformance / afterLossCount
    if (avgAfterLoss < 0) {
      insights.push({
        insight_type: 'pattern',
        insight_text: `After a losing trade, your average next trade loses $${Math.abs(avgAfterLoss).toFixed(2)}. Consider implementing a cooldown period after losses.`,
        confidence: 0.80,
        metadata: { category: 'revenge_trading', avg_pnl: avgAfterLoss }
      })
    }
  }

  // Morning vs afternoon performance
  const morningTrades = trades.filter(t => new Date(t.open_time).getHours() < 12)
  const afternoonTrades = trades.filter(t => new Date(t.open_time).getHours() >= 12)

  if (morningTrades.length >= 5 && afternoonTrades.length >= 5) {
    const morningPnL = morningTrades.reduce((sum, t) => sum + t.profit, 0)
    const afternoonPnL = afternoonTrades.reduce((sum, t) => sum + t.profit, 0)

    if (Math.abs(morningPnL - afternoonPnL) > Math.abs(morningPnL) * 0.5) {
      const better = morningPnL > afternoonPnL ? 'morning' : 'afternoon'
      insights.push({
        insight_type: 'pattern',
        insight_text: `You perform significantly better in the ${better}. Consider adjusting your trading schedule to focus on ${better} hours.`,
        confidence: 0.75,
        metadata: { category: 'time_of_day', morning: morningPnL, afternoon: afternoonPnL }
      })
    }
  }

  // First trade of day analysis
  const tradesByDay = new Map<string, Trade[]>()
  for (const trade of sortedTrades) {
    const day = trade.open_time.split('T')[0]
    if (!tradesByDay.has(day)) {
      tradesByDay.set(day, [])
    }
    tradesByDay.get(day)!.push(trade)
  }

  let firstTradePnL = 0
  let firstTradeCount = 0

  const dayTradesArray = Array.from(tradesByDay.values())
  for (const dayTrades of dayTradesArray) {
    if (dayTrades.length > 0) {
      firstTradePnL += dayTrades[0].profit
      firstTradeCount++
    }
  }

  if (firstTradeCount >= 5) {
    const avgFirstTrade = firstTradePnL / firstTradeCount
    if (avgFirstTrade > 0 && avgFirstTrade > stats.averageWinner * 0.7) {
      insights.push({
        insight_type: 'strength',
        insight_text: `Your first trade of the day averages $${avgFirstTrade.toFixed(2)}. You start the day with good preparation and mindset.`,
        confidence: 0.78,
        metadata: { category: 'first_trade', avg_pnl: avgFirstTrade }
      })
    } else if (avgFirstTrade < 0) {
      insights.push({
        insight_type: 'warning',
        insight_text: `Your first trade of the day averages $${avgFirstTrade.toFixed(2)}. Consider waiting longer for the best setup before entering your first trade.`,
        confidence: 0.78,
        metadata: { category: 'first_trade', avg_pnl: avgFirstTrade }
      })
    }
  }

  // Monthly performance trend
  const monthPerformance = new Map<string, number>()
  for (const trade of sortedTrades) {
    const month = trade.open_time.substring(0, 7)
    const current = monthPerformance.get(month) || 0
    monthPerformance.set(month, current + trade.profit)
  }

  const months = Array.from(monthPerformance.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  if (months.length >= 3) {
    const last3Months = months.slice(-3)
    const trend = last3Months[2][1] - last3Months[0][1]

    if (trend > 0 && last3Months[2][1] > last3Months[1][1] && last3Months[1][1] > last3Months[0][1]) {
      insights.push({
        insight_type: 'strength',
        insight_text: `Your performance has improved over the last 3 months. You're getting better at trading!`,
        confidence: 0.85,
        metadata: { category: 'trend', direction: 'improving' }
      })
    }
  }

  return insights
}

export function generateDailyReport(trades: Trade[], date: Date): Record<string, unknown> {
  const dayStr = date.toISOString().split('T')[0]
  const dayTrades = trades.filter(t => t.open_time.startsWith(dayStr))

  if (dayTrades.length === 0) {
    return { hasData: false, date: dayStr }
  }

  const stats = calculateStats(dayTrades)
  const bestTrade = dayTrades.reduce((best, curr) =>
    curr.profit > best.profit ? curr : best
  )
  const worstTrade = dayTrades.reduce((worst, curr) =>
    curr.profit < worst.profit ? curr : worst
  )

  const mistakes: string[] = []
  const goodDecisions: string[] = []

  if (stats.winRate < 50) {
    mistakes.push('Win rate below 50% - entries may be premature')
  }
  if (stats.netProfit < 0) {
    mistakes.push('Negative day overall - review your decisions')
  }
  if (worstTrade.profit < stats.averageLoser * -2) {
    mistakes.push('Large single loss - stop loss may have been missed')
  }

  if (stats.winRate >= 50) {
    goodDecisions.push('Maintained good win rate')
  }
  if (stats.netProfit > 0) {
    goodDecisions.push('Profitable day')
  }
  if (dayTrades.length <= 5) {
    goodDecisions.push('Disciplined trade count')
  }

  return {
    hasData: true,
    date: dayStr,
    trades: dayTrades.length,
    netPnL: stats.netProfit,
    winRate: stats.winRate,
    bestTrade: {
      symbol: bestTrade.symbol,
      profit: bestTrade.profit
    },
    worstTrade: {
      symbol: worstTrade.symbol,
      profit: worstTrade.profit
    },
    mistakes,
    goodDecisions,
    suggestions: stats.netProfit < 0
      ? ['Review losing trades for patterns', 'Check if you followed your rules', 'Consider if market conditions were unfavorable']
      : ['Continue following your strategy', 'Note what worked well today', 'Build on this momentum tomorrow']
  }
}

export function generateWeeklyReport(trades: Trade[], weekStart: Date): Record<string, unknown> {
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 7)

  const weekTrades = trades.filter(t => {
    const tradeDate = new Date(t.open_time)
    return tradeDate >= weekStart && tradeDate < weekEnd
  })

  if (weekTrades.length === 0) {
    return { hasData: false, weekStart: weekStart.toISOString() }
  }

  const stats = calculateStats(weekTrades)
  const bestWorst = getBestWorstPerformers(weekTrades)
  const behaviors = calculateBehaviorAnalysis(weekTrades)

  const mistakes: string[] = []
  const strengths: string[] = []

  for (const behavior of behaviors) {
    if (behavior.score < 50) {
      mistakes.push(behavior.description)
    }
  }

  if (stats.winRate >= 50) strengths.push(`Good win rate: ${stats.winRate.toFixed(1)}%`)
  if (stats.profitFactor > 1.5) strengths.push(`Strong profit factor: ${stats.profitFactor.toFixed(2)}`)
  if (stats.netProfit > 0) strengths.push(`Profitable week: $${stats.netProfit.toFixed(2)}`)

  return {
    hasData: true,
    weekStart: weekStart.toISOString(),
    trades: weekTrades.length,
    stats,
    bestWorst,
    mistakes,
    strengths,
    improvementPlan: [
      stats.netProfit < 0 ? 'Review all losing trades from this week' : 'Identify what made this week profitable',
      'Plan next weeks focus areas',
      `Best day: ${bestWorst.bestDayOfWeek} - plan more activity then`,
      `Avoid: ${bestWorst.worstDayOfWeek} - reduce risk on this day`
    ]
  }
}

export function generateMonthlyReport(trades: Trade[], monthStart: Date): Record<string, unknown> {
  const monthEnd = new Date(monthStart)
  monthEnd.setMonth(monthEnd.getMonth() + 1)

  const monthTrades = trades.filter(t => {
    const tradeDate = new Date(t.open_time)
    return tradeDate >= monthStart && tradeDate < monthEnd
  })

  if (monthTrades.length === 0) {
    return { hasData: false, monthStart: monthStart.toISOString() }
  }

  const stats = calculateStats(monthTrades)
  const bestWorst = getBestWorstPerformers(monthTrades)
  const behaviors = calculateBehaviorAnalysis(monthTrades)

  const strengths: string[] = []
  const weaknesses: string[] = []

  if (stats.winRate >= 55) strengths.push(`High win rate: ${stats.winRate.toFixed(1)}%`)
  if (stats.profitFactor > 1.5) strengths.push(`Excellent risk/reward: ${stats.profitFactor.toFixed(2)}`)
  if (stats.netProfit > 100) strengths.push(`Strong profit: $${stats.netProfit.toFixed(2)}`)
  if (stats.consecutiveWins >= 5) strengths.push(`Good momentum with ${stats.consecutiveWins} win streak`)

  if (stats.winRate < 45) weaknesses.push('Low win rate - entry timing needs work')
  if (stats.profitFactor < 1) weaknesses.push('Losers larger than winners - risk management issue')
  if (stats.netProfit < 0) weaknesses.push('Net negative month - major review needed')

  for (const behavior of behaviors) {
    if (behavior.score < 40) {
      weaknesses.push(behavior.category)
    }
  }

  return {
    hasData: true,
    monthStart: monthStart.toISOString(),
    trades: monthTrades.length,
    stats,
    bestWorst,
    strengths,
    weaknesses,
    actionPlan: [
      'Review your 5 best and 5 worst trades this month',
      'Identify common elements in winning trades',
      'Find patterns in losing trades',
      `Double down on ${bestWorst.bestSymbol} - your best symbol`,
      `Reduce exposure to ${bestWorst.worstSymbol}`,
      'Set specific goals for next month'
    ]
  }
}
