import { Trade, DashboardStats, UserBadge, UserScore } from '@/lib/types/trading'
import { format } from 'date-fns'

interface BadgeDefinition {
  id: string
  name: string
  description: string
  icon: string
  requirement: (trades: Trade[], stats: DashboardStats) => boolean
  tier: 'bronze' | 'silver' | 'gold' | 'platinum'
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'trades_100',
    name: '100 Trades',
    description: 'Logged 100 trades in your journal',
    icon: '📊',
    requirement: (trades) => trades.length >= 100,
    tier: 'bronze'
  },
  {
    id: 'trades_500',
    name: '500 Trades',
    description: 'Logged 500 trades in your journal',
    icon: '📈',
    requirement: (trades) => trades.length >= 500,
    tier: 'silver'
  },
  {
    id: 'trades_1000',
    name: '1000 Trades',
    description: 'Logged 1000 trades in your journal',
    icon: '🏆',
    requirement: (trades) => trades.length >= 1000,
    tier: 'gold'
  },
  {
    id: 'profitable_week',
    name: 'Profitable Week',
    description: 'Achieved a profitable trading week',
    icon: '💰',
    requirement: (trades) => {
      if (trades.length === 0) return false
      const oneWeekAgo = new Date()
      oneWeekAgo.setDate(oneWeekAgo.getDate() - 7)
      const weeklyTrades = trades.filter(t => new Date(t.open_time) >= oneWeekAgo)
      return weeklyTrades.reduce((sum, t) => sum + t.profit, 0) > 0
    },
    tier: 'bronze'
  },
  {
    id: 'profitable_month',
    name: 'Profitable Month',
    description: 'Achieved a profitable trading month',
    icon: '💎',
    requirement: (trades) => {
      if (trades.length === 0) return false
      const oneMonthAgo = new Date()
      oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1)
      const monthlyTrades = trades.filter(t => new Date(t.open_time) >= oneMonthAgo)
      return monthlyTrades.reduce((sum, t) => sum + t.profit, 0) > 0
    },
    tier: 'silver'
  },
  {
    id: 'win_streak_5',
    name: '5 Win Streak',
    description: 'Achieved 5 consecutive winning trades',
    icon: '🔥',
    requirement: (trades, stats) => stats.consecutiveWins >= 5,
    tier: 'bronze'
  },
  {
    id: 'win_streak_10',
    name: '10 Win Streak',
    description: 'Achieved 10 consecutive winning trades',
    icon: '⚡',
    requirement: (trades, stats) => stats.consecutiveWins >= 10,
    tier: 'gold'
  },
  {
    id: 'win_rate_60',
    name: 'Accuracy Master',
    description: 'Maintained 60%+ win rate',
    icon: '🎯',
    requirement: (trades, stats) => stats.winRate >= 60,
    tier: 'silver'
  },
  {
    id: 'win_rate_70',
    name: 'Sniper Trader',
    description: 'Maintained 70%+ win rate',
    icon: '🎖️',
    requirement: (trades, stats) => stats.winRate >= 70,
    tier: 'gold'
  },
  {
    id: 'profit_factor_2',
    name: 'Risk Manager',
    description: 'Achieved profit factor of 2.0+',
    icon: '🛡️',
    requirement: (trades, stats) => stats.profitFactor >= 2,
    tier: 'silver'
  },
  {
    id: 'profit_factor_3',
    name: 'Elite Risk Manager',
    description: 'Achieved profit factor of 3.0+',
    icon: '👑',
    requirement: (trades, stats) => stats.profitFactor >= 3,
    tier: 'gold'
  },
  {
    id: 'consistency_master',
    name: 'Consistency Master',
    description: 'Traded for 30+ consecutive days',
    icon: '📅',
    requirement: (trades) => {
      if (trades.length === 0) return false
      const uniqueDays = new Set(trades.map(t => t.open_time.split('T')[0]))
      return uniqueDays.size >= 30
    },
    tier: 'platinum'
  },
  {
    id: 'discipline_master',
    name: 'Discipline Master',
    description: 'No more than 3 trades per day for 20+ days',
    icon: '🧘',
    requirement: (trades) => {
      if (trades.length === 0) return false
      const tradesPerDay = new Map<string, number>()
      for (const trade of trades) {
        const day = trade.open_time.split('T')[0]
        tradesPerDay.set(day, (tradesPerDay.get(day) || 0) + 1)
      }
      const disciplinedDays = Array.from(tradesPerDay.values()).filter(count => count <= 3)
      return disciplinedDays.length >= 20
    },
    tier: 'gold'
  },
  {
    id: 'journal_keeper',
    name: 'Journal Keeper',
    description: 'Added notes to 50+ trades',
    icon: '📝',
    requirement: (trades) => {
      const tradesWithNotes = trades.filter(t => t.notes && (t.notes.setup || t.notes.notes || t.notes.lessons))
      return tradesWithNotes.length >= 50
    },
    tier: 'silver'
  },
  {
    id: 'profit_1000',
    name: '$1K Milestone',
    description: 'Achieved $1,000 net profit',
    icon: '💵',
    requirement: (trades, stats) => stats.netProfit >= 1000,
    tier: 'bronze'
  },
  {
    id: 'profit_10000',
    name: '$10K Milestone',
    description: 'Achieved $10,000 net profit',
    icon: '💎',
    requirement: (trades, stats) => stats.netProfit >= 10000,
    tier: 'gold'
  },
  {
    id: 'profit_50000',
    name: '$50K Club',
    description: 'Achieved $50,000 net profit',
    icon: '🏆',
    requirement: (trades, stats) => stats.netProfit >= 50000,
    tier: 'platinum'
  }
]

export function calculateScores(trades: Trade[], stats: DashboardStats): Omit<UserScore, 'id' | 'user_id' | 'created_at'> {
  let disciplineScore = 50
  let riskScore = 50
  let consistencyScore = 50

  if (trades.length === 0) {
    return {
      score_date: format(new Date(), 'yyyy-MM-dd'),
      discipline_score: 50,
      risk_score: 50,
      consistency_score: 50
    }
  }

  // Discipline score factors
  const avgTradesPerDay = trades.length / Math.max(1, new Set(trades.map(t =>
    t.open_time.split('T')[0]
  )).size)

  if (avgTradesPerDay <= 3) disciplineScore += 20
  else if (avgTradesPerDay <= 5) disciplineScore += 10
  else if (avgTradesPerDay > 8) disciplineScore -= 20
  else if (avgTradesPerDay > 6) disciplineScore -= 10

  // Risk score factors
  if (stats.profitFactor >= 2) riskScore += 20
  else if (stats.profitFactor >= 1.5) riskScore += 10
  else if (stats.profitFactor < 1) riskScore -= 20
  else if (stats.profitFactor < 1.3) riskScore -= 10

  // Lot size consistency
  const lotSizes = trades.map(t => t.lot_size)
  const avgLot = lotSizes.reduce((a, b) => a + b, 0) / lotSizes.length
  const maxLot = Math.max(...lotSizes)
  if (maxLot <= avgLot * 2) riskScore += 15
  else if (maxLot > avgLot * 4) riskScore -= 15

  // Consistency score factors
  const uniqueDays = new Set(trades.map(t => t.open_time.split('T')[0])).size
  const dateRange = Math.max(1, (new Date(trades[0].open_time).getTime() - new Date(trades[trades.length - 1].open_time).getTime()) / (1000 * 60 * 60 * 24))
  const actualTradingRatio = uniqueDays / dateRange

  if (actualTradingRatio > 0.7) consistencyScore += 15
  else if (actualTradingRatio > 0.5) consistencyScore += 10
  else if (actualTradingRatio < 0.3) consistencyScore -= 10

  // Win rate consistency
  if (stats.winRate >= 50) consistencyScore += 10
  if (stats.winRate >= 60) consistencyScore += 10

  // Journal consistency
  const tradesWithNotes = trades.filter(t => t.notes).length
  const notesRatio = tradesWithNotes / trades.length
  if (notesRatio > 0.8) consistencyScore += 15
  else if (notesRatio > 0.5) consistencyScore += 10
  else if (notesRatio > 0.3) consistencyScore += 5

  // Cap scores
  disciplineScore = Math.max(0, Math.min(100, disciplineScore))
  riskScore = Math.max(0, Math.min(100, riskScore))
  consistencyScore = Math.max(0, Math.min(100, consistencyScore))

  return {
    score_date: format(new Date(), 'yyyy-MM-dd'),
    discipline_score: disciplineScore,
    risk_score: riskScore,
    consistency_score: consistencyScore
  }
}

export function checkForNewBadges(
  trades: Trade[],
  stats: DashboardStats,
  existingBadges: UserBadge[]
): BadgeDefinition[] {
  const earnedBadgeIds = new Set(existingBadges.map(b => b.badge_type))
  const newBadges: BadgeDefinition[] = []

  for (const badge of BADGE_DEFINITIONS) {
    if (!earnedBadgeIds.has(badge.id) && badge.requirement(trades, stats)) {
      newBadges.push(badge)
    }
  }

  return newBadges
}
