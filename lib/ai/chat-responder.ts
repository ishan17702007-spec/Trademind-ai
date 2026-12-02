import { Trade, AIMemory } from '@/lib/types/trading'
import {
  calculateStats,
  getBestWorstPerformers,
  calculateBehaviorAnalysis,
  calculateSessionPerformance,
  calculateMonthlyPnL,
  calculateTimeAnalysis,
} from '@/lib/analytics/calculations'
import { format } from 'date-fns'

interface ChatContext {
  trades: Trade[]
  accountName: string
  dateRangeLabel: string
}

function fmtUSD(n: number) {
  const abs = Math.abs(n)
  return `${n < 0 ? '-' : ''}$${abs.toFixed(2)}`
}

function getSymbolBreakdown(trades: Trade[]) {
  const map = new Map<string, { trades: number; profit: number; wins: number }>()
  for (const t of trades) {
    const c = map.get(t.symbol) || { trades: 0, profit: 0, wins: 0 }
    map.set(t.symbol, { trades: c.trades + 1, profit: c.profit + t.profit, wins: c.wins + (t.profit > 0 ? 1 : 0) })
  }
  return Array.from(map.entries()).sort((a, b) => b[1].profit - a[1].profit)
}

function getDayBreakdown(trades: Trade[]) {
  const map = new Map<string, { profit: number; count: number; wins: number }>()
  for (const t of trades) {
    const day = format(new Date(t.open_time), 'EEEE')
    const c = map.get(day) || { profit: 0, count: 0, wins: 0 }
    map.set(day, { profit: c.profit + t.profit, count: c.count + 1, wins: c.wins + (t.profit > 0 ? 1 : 0) })
  }
  return Array.from(map.entries()).sort((a, b) => b[1].profit - a[1].profit)
}

function getCurrentStreak(trades: Trade[]) {
  const sorted = [...trades].sort((a, b) => new Date(b.open_time).getTime() - new Date(a.open_time).getTime())
  if (!sorted.length) return { count: 0, type: '' }
  const first = sorted[0]
  const type = first.profit > 0 ? 'win' : 'loss'
  let count = 0
  for (const t of sorted) {
    const isWin = t.profit > 0
    if ((isWin && type === 'win') || (!isWin && type === 'loss')) count++
    else break
  }
  return { count, type }
}

function getMaxDrawdown(trades: Trade[]) {
  const sorted = [...trades].sort((a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime())
  let peak = 0, maxDD = 0, running = 0
  for (const t of sorted) {
    running += t.profit
    if (running > peak) peak = running
    const dd = peak - running
    if (dd > maxDD) maxDD = dd
  }
  return maxDD
}

export function generateChatResponse(question: string, context: ChatContext): string {
  const { trades, accountName, dateRangeLabel } = context
  const q = question.toLowerCase().trim()

  if (trades.length === 0) {
    return "I don't have any trade data to analyze yet. Please import your trading history first, and I'll give you detailed personalized insights."
  }

  const stats = calculateStats(trades)
  const behaviors = calculateBehaviorAnalysis(trades)
  const sessions = calculateSessionPerformance(trades)
  const bestWorst = getBestWorstPerformers(trades)
  const symbolBreakdown = getSymbolBreakdown(trades)
  const monthlyPnL = calculateMonthlyPnL(trades)
  const dayBreakdown = getDayBreakdown(trades)
  const maxDD = getMaxDrawdown(trades)
  const streak = getCurrentStreak(trades)
  const winners = trades.filter(t => t.profit > 0)
  const losers = trades.filter(t => t.profit < 0)

  // ─── SUMMARY / OVERALL / HOW AM I DOING ───────────────────────────────────
  if (/summary|how am i doing|overall|overview|performance review/.test(q)) {
    const grade =
      stats.netProfit > 0 && stats.profitFactor >= 1.5 && stats.winRate >= 55 ? 'A' :
      stats.netProfit > 0 && stats.profitFactor >= 1.2 ? 'B' :
      stats.netProfit > 0 ? 'C' :
      stats.profitFactor >= 0.8 ? 'D' : 'F'
    return `## Your Trading Summary -- ${dateRangeLabel}

**Overall Grade: ${grade}**

- Net P&L: **${fmtUSD(stats.netProfit)}**
- Win Rate: **${stats.winRate.toFixed(1)}%** (${winners.length} wins / ${losers.length} losses out of ${stats.totalTrades} trades)
- Profit Factor: **${stats.profitFactor === Infinity ? 'Infinity' : stats.profitFactor.toFixed(2)}**
- Average Winner: ${fmtUSD(stats.averageWinner)} | Average Loser: ${fmtUSD(-stats.averageLoser)}
- Win/Loss R-Multiple: ${stats.averageLoser > 0 ? (stats.averageWinner / stats.averageLoser).toFixed(2) : 'N/A'}x
- Max Drawdown: ${fmtUSD(-maxDD)}
- Max Consecutive Wins: ${stats.consecutiveWins} | Max Consecutive Losses: ${stats.consecutiveLosses}
- Current Streak: ${streak.count} consecutive ${streak.type}s

${stats.netProfit > 0
  ? `You are profitable. Your strongest edge is in ${bestWorst.bestSymbol} on ${bestWorst.bestDayOfWeek}s. Keep building consistency.`
  : `You are currently net negative. Your biggest drag is ${bestWorst.worstSymbol} and your worst day is ${bestWorst.worstDayOfWeek}. Focus on those first.`}`
  }

  // ─── WHY AM I LOSING MONEY ────────────────────────────────────────────────
  if (/why.*los|losing money|not profitable|negative/.test(q)) {
    const issues = behaviors.filter(b => b.score < 60)
    const worstSymbols = symbolBreakdown.filter(([, d]) => d.profit < 0)

    const lines: string[] = []
    if (stats.winRate < 50) lines.push(`**Low win rate (${stats.winRate.toFixed(1)}%)** -- you lose more trades than you win. You need either a higher win rate or a better R:R to compensate.`)
    if (stats.profitFactor < 1) lines.push(`**Profit factor below 1 (${stats.profitFactor.toFixed(2)})** -- your average loss is larger than your average win ($${stats.averageLoser.toFixed(2)} loss vs $${stats.averageWinner.toFixed(2)} win). Cut losses faster.`)
    for (const b of issues) lines.push(`**${b.category}** -- ${b.description}`)
    if (worstSymbols.length) lines.push(`**Unprofitable symbols** -- ${worstSymbols.map(([s, d]) => `${s} (${fmtUSD(d.profit)})`).join(', ')} are dragging your account down.`)

    if (!lines.length) return `Your overall stats look acceptable but your equity is negative. Review your recent trades individually -- a few large outlier losses may be responsible.`
    return `## Why You're Losing Money\n\nI found ${lines.length} key issues:\n\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n\n')}\n\nFocus on fixing issue #1 first for the fastest impact.`
  }

  // ─── DRAWDOWN ─────────────────────────────────────────────────────────────
  if (/drawdown|max.*loss|biggest.*drop/.test(q)) {
    const sortedByDate = [...trades].sort((a, b) => new Date(a.open_time).getTime() - new Date(b.open_time).getTime())
    let peak = 0, ddStart = '', ddEnd = '', running = 0, tempStart = ''
    for (const t of sortedByDate) {
      running += t.profit
      if (running >= peak) { peak = running; tempStart = t.open_time }
      else if (peak - running >= maxDD) { ddStart = tempStart; ddEnd = t.open_time }
    }

    return `## Drawdown Analysis

- **Maximum Drawdown: ${fmtUSD(-maxDD)}**
${ddStart ? `- Occurred between ${format(new Date(ddStart), 'MMM d')} and ${format(new Date(ddEnd), 'MMM d')}` : ''}
- Current equity recovery: ${(stats.netProfit / Math.max(maxDD, 0.01) * 100).toFixed(0)}% of peak

${maxDD > Math.abs(stats.netProfit) * 0.5
  ? `Your drawdown is severe relative to your account. Consider reducing position sizes by 50% until you recover. Protect capital above all else.`
  : `Your drawdown is within a manageable range. Keep enforcing your daily loss limits to prevent deeper drawdowns.`
}`
  }

  // ─── WIN RATE ─────────────────────────────────────────────────────────────
  if (/win.?rate|winrate|how often.*win/.test(q)) {
    const bySymbol = symbolBreakdown.map(([sym, d]) => `  - ${sym}: ${((d.wins / d.trades) * 100).toFixed(1)}% (${d.trades} trades)`).join('\n')
    return `## Win Rate Analysis

**Overall Win Rate: ${stats.winRate.toFixed(1)}%**
(${winners.length} winners out of ${stats.totalTrades} trades)

${stats.winRate >= 65 ? 'Excellent -- you pick direction very well.' :
  stats.winRate >= 55 ? 'Good. A slight improvement in setup selection will push this higher.' :
  stats.winRate >= 45 ? 'Below 50%. You need a strong R:R (at least 1.5:1) to remain profitable.' :
  'Critical. Below 45% win rate -- your entry criteria need a complete review.'}

**Win rate by symbol:**
${bySymbol}`
  }

  // ─── PROFIT FACTOR ────────────────────────────────────────────────────────
  if (/profit.?factor/.test(q)) {
    return `## Profit Factor

**Your Profit Factor: ${stats.profitFactor === Infinity ? 'Infinity (no losses!)' : stats.profitFactor.toFixed(2)}**

Gross Profit: ${fmtUSD(stats.grossProfit)} | Gross Loss: ${fmtUSD(-stats.grossLoss)}

${stats.profitFactor >= 2 ? 'Excellent. Your strategy has a strong edge.' :
  stats.profitFactor >= 1.5 ? 'Good. Solid risk management is contributing positively.' :
  stats.profitFactor >= 1 ? 'Marginal. Either let winners run longer or cut losers faster.' :
  'Below 1 -- your losses outweigh your wins in dollar terms. This is the most urgent thing to fix.'}

To improve: your average winner is ${fmtUSD(stats.averageWinner)} vs average loser ${fmtUSD(-stats.averageLoser)}. ${
  stats.averageWinner < stats.averageLoser
    ? `You need to either cut losses at ${fmtUSD(-stats.averageWinner * 0.6)} (tighter stops) or let winners reach at least ${fmtUSD(stats.averageLoser * 1.5)} (wider targets).`
    : `Your R:R ratio is healthy at ${(stats.averageWinner / stats.averageLoser).toFixed(2)}:1.`
}`
  }

  // ─── IMPROVE WIN RATE ────────────────────────────────────────────────────
  if (/how.*improve.*win|improve.*rate|better.*entries/.test(q)) {
    const worstDays = dayBreakdown.slice(-2).map(([d, v]) => `${d} (${((v.wins / v.count) * 100).toFixed(1)}% win rate)`)
    const worstSymsForWR = symbolBreakdown.filter(([, d]) => d.trades >= 3 && (d.wins / d.trades) < 0.45)
    return `## How to Improve Your Win Rate

Current: **${stats.winRate.toFixed(1)}%** -- target: **60%+**

**1. Stop trading your worst days:** ${worstDays.join(' and ')} have your lowest win rates. Sit on your hands those days.

${worstSymsForWR.length ? `**2. Cut losing symbols:** ${worstSymsForWR.map(([s, d]) => `${s} (${((d.wins / d.trades) * 100).toFixed(1)}% WR)`).join(', ')} are pulling your average down. Pause these.` : '**2. Symbol discipline:** Your symbols are fairly balanced -- focus on the time of day instead.'}

**3. Only take A+ setups:** Before entering, ask yourself -- "Is this my highest-conviction setup?" If there's any doubt, skip it.

**4. Review your losing trades:** Your biggest win-rate killers are likely trades taken during low-liquidity hours or out of FOMO.`
  }

  // ─── BIGGEST MISTAKE ─────────────────────────────────────────────────────
  if (/biggest.*mistake|worst.*mistake|main.*mistake|main.*problem/.test(q)) {
    const worst = behaviors.slice().sort((a, b) => a.score - b.score)[0]
    const secondWorst = behaviors.slice().sort((a, b) => a.score - b.score)[1]
    if (!worst || worst.score >= 70) {
      return `No major recurring mistakes detected -- your behavior scores are all healthy. Stay consistent and keep journaling each trade.`
    }
    return `## Your Biggest Trading Mistake

**#1 -- ${worst.category} (Score: ${worst.score}/100)**
${worst.description}

**Fix:** ${worst.recommendation}

${secondWorst && secondWorst.score < 70 ? `**#2 — ${secondWorst.category} (${secondWorst.score}/100)**\n${secondWorst.description}\n\n**Fix:** ${secondWorst.recommendation}` : ''}

Focus on fixing #1 first. These two issues are compounding each other and costing you real money.`
  }

  // ─── BEST TRADING DAY ────────────────────────────────────────────────────
  if (/best.*day|top.*day|strongest.*day/.test(q)) {
    const sorted = dayBreakdown.slice().sort((a, b) => b[1].profit - a[1].profit)
    const best = sorted[0]
    const rows = sorted.map(([day, d]) =>
      `  - ${day}: ${d.count} trades | ${((d.wins / d.count) * 100).toFixed(1)}% WR | ${fmtUSD(d.profit)}`
    ).join('\n')
    return `## Best Trading Day

**${best[0]} is your best day** -- ${fmtUSD(best[1].profit)} total, ${((best[1].wins / best[1].count) * 100).toFixed(1)}% win rate over ${best[1].count} trades.

**Day of week breakdown:**
${rows}

Recommendation: increase your trade frequency and size slightly on ${best[0]}s. Cut back hard on ${sorted[sorted.length - 1][0]}s.`
  }

  // ─── WORST TRADING DAY ───────────────────────────────────────────────────
  if (/worst.*day|bad.*day|weakest.*day/.test(q)) {
    const sorted = dayBreakdown.slice().sort((a, b) => a[1].profit - b[1].profit)
    const worst = sorted[0]
    return `## Worst Trading Day

**${worst[0]} is your worst day** -- ${fmtUSD(worst[1].profit)} total, ${((worst[1].wins / worst[1].count) * 100).toFixed(1)}% win rate over ${worst[1].count} trades.

Consider taking ${worst[0]}s completely off, or halving your position size. The data shows your edge disappears on this day.`
  }

  // ─── BEST SYMBOL ─────────────────────────────────────────────────────────
  if (/best.*symbol|best.*pair|top.*symbol|most profitable.*symbol|which symbol.*best/.test(q)) {
    const best = symbolBreakdown[0]
    const rows = symbolBreakdown.map(([sym, d]) =>
      `  - ${sym}: ${d.trades} trades | ${((d.wins / d.trades) * 100).toFixed(1)}% WR | ${fmtUSD(d.profit)}`
    ).join('\n')
    return `## Symbol Performance

**Best symbol: ${best[0]}** -- ${fmtUSD(best[1].profit)} profit, ${((best[1].wins / best[1].trades) * 100).toFixed(1)}% win rate over ${best[1].trades} trades.

**Full breakdown:**
${rows}

Focus your energy on ${best[0]}. Your edge is strongest there. ${symbolBreakdown.length > 2 ? `Consider reducing or eliminating ${symbolBreakdown[symbolBreakdown.length - 1][0]} — it's your weakest performer.` : ''}`
  }

  // ─── WORST SYMBOL ────────────────────────────────────────────────────────
  if (/worst.*symbol|worst.*pair|stop.*trading|which symbol.*worst|remove.*symbol/.test(q)) {
    const worst = symbolBreakdown[symbolBreakdown.length - 1]
    return `## Symbol to Stop Trading

**${worst[0]} is your worst performer** -- ${fmtUSD(worst[1].profit)} P&L, ${((worst[1].wins / worst[1].trades) * 100).toFixed(1)}% win rate over ${worst[1].trades} trades.

This symbol is actively destroying your account. If you can't identify a clear edge in it within 2 weeks of focused study, remove it from your watchlist entirely.`
  }

  // ─── SESSIONS ────────────────────────────────────────────────────────────
  if (/session|london|new.?york|asian|overlap|best.*time/.test(q)) {
    const activeSessions = sessions.filter(s => s.tradeCount > 0).sort((a, b) => b.netPnL - a.netPnL)
    if (!activeSessions.length) return `No session data found -- this requires trades with timestamps covering different market sessions.`
    const best = activeSessions[0]
    const rows = activeSessions.map(s =>
      `  - ${s.session}: ${s.tradeCount} trades | ${s.winRate.toFixed(1)}% WR | PF ${s.profitFactor === Infinity ? 'Infinity' : s.profitFactor.toFixed(2)} | ${fmtUSD(s.netPnL)}`
    ).join('\n')
    return `## Session Performance

**Best session: ${best.session}** -- ${fmtUSD(best.netPnL)} profit, ${best.winRate.toFixed(1)}% win rate, Profit Factor ${best.profitFactor === Infinity ? 'Infinity' : best.profitFactor.toFixed(2)}

**Full session breakdown:**
${rows}

Concentrate your trading during ${best.session}. If you're trading ${activeSessions[activeSessions.length - 1].session} regularly, consider cutting that entirely -- the data doesn't support it.`
  }

  // ─── COMPARE MONTHS ──────────────────────────────────────────────────────
  if (/month|monthly|compare.*month|best.*month|worst.*month/.test(q)) {
    if (!monthlyPnL.length) return `No monthly data available in the selected date range.`
    const sorted = [...monthlyPnL].sort((a, b) => b.value - a.value)
    const best = sorted[0]
    const worst = sorted[sorted.length - 1]
    const rows = monthlyPnL.map(m => `  - ${m.date}: ${fmtUSD(m.value)}`).join('\n')
    return `## Monthly Performance

**Best month: ${best.date}** -- ${fmtUSD(best.value)}
**Worst month: ${worst.date}** -- ${fmtUSD(worst.value)}

**Monthly breakdown:**
${rows}

${best.value > 0 && worst.value < 0
  ? `The gap between your best and worst month is ${fmtUSD(best.value - worst.value)}. Study what was different in ${best.date} — market conditions, discipline, trade frequency?`
  : 'Aim for consistency -- small gains every month compound faster than big wins followed by big losses.'}`
  }

  // ─── RISK MANAGEMENT / POSITION SIZING ───────────────────────────────────
  if (/risk|position.?siz|lot.?siz|lot size|leverage|money management/.test(q)) {
    const lots = trades.map(t => t.lot_size)
    const avgLot = lots.reduce((a, b) => a + b, 0) / lots.length
    const maxLot = Math.max(...lots)
    const minLot = Math.min(...lots)
    const losingLots = losers.map(t => t.lot_size)
    const winningLots = winners.map(t => t.lot_size)
    const avgLosLot = losingLots.length ? losingLots.reduce((a, b) => a + b, 0) / losingLots.length : 0
    const avgWinLot = winningLots.length ? winningLots.reduce((a, b) => a + b, 0) / winningLots.length : 0
    const revenge = avgLosLot > avgWinLot * 1.3
    return `## Risk Management Analysis

- Average lot size: **${avgLot.toFixed(2)}** (range: ${minLot} - ${maxLot})
- Avg lot on winners: ${avgWinLot.toFixed(2)} | Avg lot on losers: ${avgLosLot.toFixed(2)}
${revenge ? `⚠️ **You size UP on losing trades** — avg losing lot (${avgLosLot.toFixed(2)}) is larger than winning lot (${avgWinLot.toFixed(2)}). This is a classic revenge-trading / overconfidence pattern.` : 'v Your position sizing is consistent across wins and losses -- good discipline.'}

- Max drawdown: ${fmtUSD(-maxDD)}
- Total commissions paid: ${fmtUSD(-stats.totalCommissions)}

**Recommendation:** ${maxLot > avgLot * 2.5 ? `Your max position (${maxLot}) is ${(maxLot / avgLot).toFixed(1)}x your average. Those outlier large positions are increasing your risk of ruin. Cap positions at ${(avgLot * 1.5).toFixed(2)}.` : 'Keep your position sizes within 1.5x your average to maintain consistency.'}`
  }

  // ─── CONSECUTIVE LOSSES / STREAK ─────────────────────────────────────────
  if (/consecutive.?loss|losing.?streak|after.*loss|string.*loss/.test(q)) {
    return `## Losing Streak Analysis

- **Max consecutive losses: ${stats.consecutiveLosses}**
- Max consecutive wins: ${stats.consecutiveWins}
- Current streak: ${streak.count} consecutive ${streak.type}s

${stats.consecutiveLosses >= 5
  ? `A ${stats.consecutiveLosses}-loss streak is serious. Implement a "stop trading" rule: if you hit ${Math.min(3, stats.consecutiveLosses - 1)} losses in a day, close your platform and come back tomorrow.`
  : `Your max losing streak of ${stats.consecutiveLosses} is manageable. Keep your daily loss limit rule in place to prevent it from extending.`}`
  }

  // ─── BIGGEST LOSSES ──────────────────────────────────────────────────────
  if (/biggest.?loss|largest.?loss|worst.?trade|top.*loss/.test(q)) {
    const top5 = [...trades].sort((a, b) => a.profit - b.profit).slice(0, 5)
    const rows = top5.map((t, i) =>
      `${i + 1}. ${format(new Date(t.open_time), 'MMM d yyyy')} | ${t.symbol} ${t.direction} | ${fmtUSD(t.profit)} | ${t.lot_size} lots`
    ).join('\n')
    const repeatedSymbol = top5.reduce((acc, t) => { acc[t.symbol] = (acc[t.symbol] || 0) + 1; return acc }, {} as Record<string, number>)
    const hotSymbol = Object.entries(repeatedSymbol).sort((a, b) => b[1] - a[1])[0]
    return `## Your Biggest Losses

${rows}

${hotSymbol[1] >= 2 ? `**Pattern found:** ${hotSymbol[0]} appears ${hotSymbol[1]} times in your worst trades. This symbol is causing disproportionate damage.` : 'Your biggest losses are spread across different symbols -- this suggests position sizing or stop-loss discipline is the common thread.'}`
  }

  // ─── FOCUS / WHAT SHOULD I DO NEXT ──────────────────────────────────────
  if (/focus|what should i|next week|this week|priority|work on|improve/.test(q)) {
    const topIssues = behaviors.filter(b => b.score < 70).slice(0, 3)
    const worstSym = symbolBreakdown[symbolBreakdown.length - 1]
    const worstDay = dayBreakdown.slice().sort((a, b) => a[1].profit - b[1].profit)[0]
    const items: string[] = []

    if (topIssues.length) items.push(`**Fix: ${topIssues[0].category}** -- ${topIssues[0].recommendation}`)
    if (worstSym[1].profit < 0) items.push(`**Remove ${worstSym[0]} from your watchlist** -- it has cost you ${fmtUSD(-worstSym[1].profit)}`)
    if (worstDay[1].profit < 0) items.push(`**Skip ${worstDay[0]}s** -- your weakest day, consider sitting out entirely`)
    items.push(`**Journal every trade** -- write down your reasoning before and after each trade`)

    return `## Your Top Priorities Right Now

${items.map((item, i) => `${i + 1}. ${item}`).join('\n\n')}

Focus on one item per week. Consistency beats perfection.`
  }

  // ─── AVERAGE TRADE ────────────────────────────────────────────────────────
  if (/average.*trade|avg.*trade|average.*winner|average.*loser|r.*ratio|r:r|risk.*reward/.test(q)) {
    const rr = stats.averageLoser > 0 ? stats.averageWinner / stats.averageLoser : 0
    return `## Average Trade Metrics

- Average winner: **${fmtUSD(stats.averageWinner)}**
- Average loser: **${fmtUSD(-stats.averageLoser)}**
- Win/Loss ratio (R): **${rr.toFixed(2)}:1**
- Largest win: ${fmtUSD(stats.largestWinner)}
- Largest loss: ${fmtUSD(stats.largestLoser)}
- Average trade duration: ${Math.round(stats.averageDuration)} minutes

${rr >= 2 ? 'Your R:R is excellent -- you let winners run well past your stop.' :
  rr >= 1 ? 'Decent R:R. Work on extending winners -- even getting to 1.5:1 will noticeably increase profitability.' :
  'Your losses are bigger than your wins on average. Either tighten stops or widen targets. This is costing you heavily.'}`
  }

  // ─── OVERTRADING ─────────────────────────────────────────────────────────
  if (/overtrad|too many trade|trade.?count|how many trade/.test(q)) {
    const uniqueDays = new Set(trades.map(t => t.open_time.split('T')[0])).size
    const avgPerDay = trades.length / Math.max(1, uniqueDays)
    const busyDays = Array.from(
      trades.reduce((acc, t) => {
        const d = t.open_time.split('T')[0]
        acc.set(d, (acc.get(d) || 0) + 1)
        return acc
      }, new Map<string, number>())
    ).sort((a, b) => b[1] - a[1]).slice(0, 3)

    return `## Trade Frequency Analysis

- Total trades: **${stats.totalTrades}** across ${uniqueDays} trading days
- Average trades per day: **${avgPerDay.toFixed(1)}**
- Busiest days: ${busyDays.map(([d, c]) => `${d} (${c} trades)`).join(', ')}

${avgPerDay > 7 ? `⚠️ ${avgPerDay.toFixed(1)} trades/day is very high. Studies show performance drops sharply after 5 trades/day. You're likely taking low-quality setups.` :
  avgPerDay > 4 ? `Moderate frequency. Make sure each trade has a clear reason. Try setting a 4-trade daily cap.` :
  `Good discipline on trade frequency. You're being selective — maintain this.`}`
  }

  // ─── COMMISSIONS ─────────────────────────────────────────────────────────
  if (/commission|fee|spread|cost/.test(q)) {
    const commissionPerTrade = stats.totalCommissions / stats.totalTrades
    return `## Trading Costs

- Total commissions paid: **${fmtUSD(-stats.totalCommissions)}**
- Average per trade: ${fmtUSD(-commissionPerTrade)}
- As % of gross profit: ${stats.grossProfit > 0 ? ((stats.totalCommissions / stats.grossProfit) * 100).toFixed(1) : 'N/A'}%

${stats.totalCommissions > stats.grossProfit * 0.15 ? `⚠️ Commissions are consuming over 15% of your gross profit — high trade frequency is inflating costs. Fewer, higher-quality trades will reduce this.` : 'Commissions are within a healthy range relative to your gross profit.'}`
  }

  // ─── BEST & WORST MONTHS COMPARISON ─────────────────────────────────────
  if (/compare.*month|best.*worst.*month|month.*comparison/.test(q)) {
    if (monthlyPnL.length < 2) return `Not enough monthly data to compare. You need trades across at least 2 months.`
    const sorted = [...monthlyPnL].sort((a, b) => b.value - a.value)
    const best = sorted[0], worst = sorted[sorted.length - 1]
    return `## Best vs Worst Month

**${best.date}** (best): ${fmtUSD(best.value)}
**${worst.date}** (worst): ${fmtUSD(worst.value)}
Difference: ${fmtUSD(best.value - worst.value)}

What to review for ${best.date}: what strategy did you follow? How many trades? Any special market conditions?
What went wrong in ${worst.date}: was it overtrading, revenge trading, or poor market conditions?`
  }

  // ─── DEFAULT FALLBACK ─────────────────────────────────────────────────────
  return `I analyzed your **${stats.totalTrades} trades** from ${dateRangeLabel} (${accountName}).

Here's what I can tell you about:
- Why you're losing money
- Your best/worst symbols, days, or sessions
- Win rate, profit factor, and R:R analysis
- Risk management and position sizing
- Drawdown analysis
- Trade frequency (overtrading check)
- What to focus on to improve

Try asking: *"Why am I losing money?"*, *"What is my best symbol?"*, *"Analyze my risk management"*, or *"What should I focus on this week?"*`
}
