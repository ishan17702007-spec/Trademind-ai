import { Trade, DashboardStats } from '@/lib/types/trading'
import {
  calculateStats,
  calculateSessionPerformance,
  calculateBehaviorAnalysis,
  getBestWorstPerformers,
  calculateDailyPnL,
  calculateMonthlyPnL,
  calculateTimeAnalysis,
} from '@/lib/analytics/calculations'
import { format } from 'date-fns'

interface ContextOptions {
  trades: Trade[]
  accountName: string
  dateRangeLabel: string
}

export function buildTradingContext({ trades, accountName, dateRangeLabel }: ContextOptions): string {
  if (trades.length === 0) {
    return `No trade data available for ${accountName} during ${dateRangeLabel}.`
  }

  const stats = calculateStats(trades)
  const sessions = calculateSessionPerformance(trades)
  const behaviors = calculateBehaviorAnalysis(trades)
  const bestWorst = getBestWorstPerformers(trades)
  const dailyPnL = calculateDailyPnL(trades)
  const monthlyPnL = calculateMonthlyPnL(trades)
  const timeAnalysis = calculateTimeAnalysis(trades)

  // Symbol breakdown
  const symbolMap = new Map<string, { trades: number; profit: number; wins: number }>()
  for (const t of trades) {
    const current = symbolMap.get(t.symbol) || { trades: 0, profit: 0, wins: 0 }
    symbolMap.set(t.symbol, {
      trades: current.trades + 1,
      profit: current.profit + t.profit,
      wins: current.wins + (t.profit > 0 ? 1 : 0),
    })
  }
  const symbolRows = Array.from(symbolMap.entries())
    .sort((a, b) => b[1].profit - a[1].profit)
    .map(([sym, d]) =>
      `  - ${sym}: ${d.trades} trades, P&L $${d.profit.toFixed(2)}, Win Rate ${((d.wins / d.trades) * 100).toFixed(1)}%`
    )
    .join('\n')

  // Recent 10 trades
  const recentTrades = [...trades]
    .sort((a, b) => new Date(b.open_time).getTime() - new Date(a.open_time).getTime())
    .slice(0, 10)
    .map(t =>
      `  - ${format(new Date(t.open_time), 'MMM d yyyy')} | ${t.symbol} ${t.direction} | Lot: ${t.lot_size} | P&L: $${t.profit.toFixed(2)} | Duration: ${t.duration_minutes}m`
    )
    .join('\n')

  // Biggest winners and losers
  const topWinners = [...trades]
    .filter(t => t.profit > 0)
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 5)
    .map(t => `  - ${t.symbol} ${t.direction}: $${t.profit.toFixed(2)} on ${format(new Date(t.open_time), 'MMM d')}`)
    .join('\n')

  const topLosers = [...trades]
    .filter(t => t.profit < 0)
    .sort((a, b) => a.profit - b.profit)
    .slice(0, 5)
    .map(t => `  - ${t.symbol} ${t.direction}: $${t.profit.toFixed(2)} on ${format(new Date(t.open_time), 'MMM d')}`)
    .join('\n')

  // Day of week breakdown
  const dayRows = timeAnalysis
    .sort((a, b) => b.netPnL - a.netPnL)
    .map(d => `  - ${d.dayOfWeek}: ${d.tradeCount} trades, Win Rate ${d.winRate.toFixed(1)}%, P&L $${d.netPnL.toFixed(2)}`)
    .join('\n')

  // Session breakdown
  const sessionRows = sessions
    .filter(s => s.tradeCount > 0)
    .sort((a, b) => b.netPnL - a.netPnL)
    .map(s => `  - ${s.session}: ${s.tradeCount} trades, Win Rate ${s.winRate.toFixed(1)}%, Profit Factor ${s.profitFactor === Infinity ? 'Infinity' : s.profitFactor.toFixed(2)}, P&L $${s.netPnL.toFixed(2)}`)
    .join('\n')

  // Monthly breakdown
  const monthlyRows = monthlyPnL
    .map(m => `  - ${m.date}: $${m.value.toFixed(2)}`)
    .join('\n')

  // Behavior analysis
  const behaviorRows = behaviors
    .map(b => `  - ${b.category} (Score: ${b.score}/100): ${b.description}. Recommendation: ${b.recommendation}`)
    .join('\n')

  // Drawdown analysis
  let peak = 0
  let maxDrawdown = 0
  let runningEquity = 0
  const sortedTrades = [...trades].sort((a, b) =>
    new Date(a.open_time).getTime() - new Date(b.open_time).getTime()
  )
  for (const t of sortedTrades) {
    runningEquity += t.profit
    if (runningEquity > peak) peak = runningEquity
    const dd = peak - runningEquity
    if (dd > maxDrawdown) maxDrawdown = dd
  }

  // Consecutive streak analysis
  let currentStreak = 0
  let streakType = ''
  for (let i = sortedTrades.length - 1; i >= 0; i--) {
    const t = sortedTrades[i]
    if (i === sortedTrades.length - 1) {
      streakType = t.profit > 0 ? 'wins' : 'losses'
      currentStreak = 1
    } else {
      const isWin = t.profit > 0
      if ((isWin && streakType === 'wins') || (!isWin && streakType === 'losses')) {
        currentStreak++
      } else {
        break
      }
    }
  }

  return `
## TRADING ACCOUNT CONTEXT
Account: ${accountName}
Date Range: ${dateRangeLabel}
Total Trades in Period: ${stats.totalTrades}

## KEY PERFORMANCE METRICS
- Net P&L: $${stats.netProfit.toFixed(2)}
- Gross Profit: $${stats.grossProfit.toFixed(2)}
- Gross Loss: -$${stats.grossLoss.toFixed(2)}
- Win Rate: ${stats.winRate.toFixed(1)}% (${Math.round(stats.totalTrades * (stats.winRate / 100))} wins / ${Math.round(stats.totalTrades * (stats.lossRate / 100))} losses)
- Profit Factor: ${stats.profitFactor === Infinity ? 'Infinity (no losses)' : stats.profitFactor.toFixed(2)}
- Average Winner: $${stats.averageWinner.toFixed(2)}
- Average Loser: -$${stats.averageLoser.toFixed(2)}
- Win/Loss Ratio (R-multiple): ${stats.averageLoser > 0 ? (stats.averageWinner / stats.averageLoser).toFixed(2) : 'N/A'}
- Largest Single Win: $${stats.largestWinner.toFixed(2)}
- Largest Single Loss: $${Math.abs(stats.largestLoser).toFixed(2)}
- Average Trade Duration: ${Math.round(stats.averageDuration)} minutes
- Max Consecutive Wins: ${stats.consecutiveWins}
- Max Consecutive Losses: ${stats.consecutiveLosses}
- Current Streak: ${currentStreak} consecutive ${streakType}
- Max Drawdown: $${maxDrawdown.toFixed(2)}
- Total Commissions Paid: $${stats.totalCommissions.toFixed(2)}

## SYMBOL PERFORMANCE (sorted by P&L)
${symbolRows || '  No symbol data available'}

## BEST/WORST PERFORMERS
- Best Day of Week: ${bestWorst.bestDayOfWeek}
- Worst Day of Week: ${bestWorst.worstDayOfWeek}
- Best Month: ${bestWorst.bestMonth}
- Worst Month: ${bestWorst.worstMonth}
- Best Symbol: ${bestWorst.bestSymbol}
- Worst Symbol: ${bestWorst.worstSymbol}

## DAY OF WEEK BREAKDOWN
${dayRows || '  No day data available'}

## SESSION PERFORMANCE
${sessionRows || '  No session data available'}

## MONTHLY P&L BREAKDOWN
${monthlyRows || '  No monthly data available'}

## TOP 5 WINNING TRADES
${topWinners || '  No winning trades'}

## TOP 5 LOSING TRADES
${topLosers || '  No losing trades'}

## BEHAVIORAL ANALYSIS
${behaviorRows || '  No behavioral issues detected'}

## RECENT 10 TRADES (most recent first)
${recentTrades || '  No recent trades'}
`.trim()
}
