'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { supabase } from '@/lib/supabase/client'
import { AppShell } from '@/components/app-shell'
import { Trade, UserBadge, UserScore } from '@/lib/types/trading'
import { calculateStats } from '@/lib/analytics/calculations'
import { BADGE_DEFINITIONS, calculateScores, checkForNewBadges } from '@/lib/gamification/badges'
import { Trophy, Target, Shield, BarChart3, Lock, Sparkles, Star } from 'lucide-react'

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

const TIER_STYLES: Record<string, { border: string; glow: string; badge: string; label: string; labelColor: string }> = {
  bronze:   { border: 'border-amber-600/40',  glow: 'shadow-amber-600/20',  badge: 'bg-gradient-to-br from-amber-600 to-amber-800',   label: 'Bronze',   labelColor: 'text-amber-500' },
  silver:   { border: 'border-slate-400/40',  glow: 'shadow-slate-400/20',  badge: 'bg-gradient-to-br from-slate-400 to-slate-600',   label: 'Silver',   labelColor: 'text-slate-400' },
  gold:     { border: 'border-yellow-500/40', glow: 'shadow-yellow-500/20', badge: 'bg-gradient-to-br from-yellow-400 to-yellow-600',  label: 'Gold',     labelColor: 'text-yellow-400' },
  platinum: { border: 'border-cyan-400/40',   glow: 'shadow-cyan-400/20',   badge: 'bg-gradient-to-br from-cyan-400 to-cyan-600',     label: 'Platinum', labelColor: 'text-cyan-400' },
}

function getBadgeProgress(badgeId: string, trades: Trade[], stats: ReturnType<typeof calculateStats>): number {
  switch (badgeId) {
    case 'trades_100':      return Math.min(100, (trades.length / 100) * 100)
    case 'trades_500':      return Math.min(100, (trades.length / 500) * 100)
    case 'trades_1000':     return Math.min(100, (trades.length / 1000) * 100)
    case 'win_rate_60':     return Math.min(100, (stats.winRate / 60) * 100)
    case 'win_rate_70':     return Math.min(100, (stats.winRate / 70) * 100)
    case 'profit_factor_2': return Math.min(100, (stats.profitFactor / 2) * 100)
    case 'profit_factor_3': return Math.min(100, (stats.profitFactor / 3) * 100)
    case 'win_streak_5':    return Math.min(100, (stats.consecutiveWins / 5) * 100)
    case 'win_streak_10':   return Math.min(100, (stats.consecutiveWins / 10) * 100)
    case 'profit_1000':     return Math.min(100, Math.max(0, stats.netProfit) / 1000 * 100)
    case 'profit_10000':    return Math.min(100, Math.max(0, stats.netProfit) / 10000 * 100)
    case 'profit_50000':    return Math.min(100, Math.max(0, stats.netProfit) / 50000 * 100)
    case 'consistency_master': {
      const uniqueDays = new Set(trades.map(t => t.open_time.split('T')[0])).size
      return Math.min(100, (uniqueDays / 30) * 100)
    }
    case 'discipline_master': {
      const tradesPerDay = new Map<string, number>()
      for (const t of trades) {
        const d = t.open_time.split('T')[0]
        tradesPerDay.set(d, (tradesPerDay.get(d) || 0) + 1)
      }
      const disciplinedDays = Array.from(tradesPerDay.values()).filter(c => c <= 3).length
      return Math.min(100, (disciplinedDays / 20) * 100)
    }
    case 'journal_keeper': {
      const withNotes = trades.filter(t => t.notes && (t.notes.setup || t.notes.notes || t.notes.lessons)).length
      return Math.min(100, (withNotes / 50) * 100)
    }
    case 'profitable_week':  return stats.netProfit > 0 ? 100 : 0
    case 'profitable_month': return stats.netProfit > 0 ? 100 : 0
    default: return 0
  }
}

export default function AchievementsPage() {
  const { user } = useAuth()
  const { selectedAccount, dateRange, refreshKey } = useFilters()
  const [trades, setTrades] = useState<Trade[]>([])
  const [allTrades, setAllTrades] = useState<Trade[]>([])
  const [badges, setBadges] = useState<UserBadge[]>([])
  const [scores, setScores] = useState<UserScore | null>(null)
  const [loading, setLoading] = useState(true)
  const [newlyEarned, setNewlyEarned] = useState<string[]>([])

  useEffect(() => {
    if (user) fetchData()
  }, [user, selectedAccount, dateRange])

  const fetchData = async () => {
    if (!user) return
    setLoading(true)

    // Fetch ALL trades (not date-filtered) for badge checking — badges should be lifetime
    const { data: allTradesData } = await supabase
      .from('trades')
      .select('*, account:accounts(*), notes:trade_notes(*)')
      .eq('user_id', user.id)
      .order('open_time', { ascending: false })

    // Fetch date-filtered trades for display stats
    let query = supabase
      .from('trades')
      .select('*, account:accounts(*), notes:trade_notes(*)')
      .eq('user_id', user.id)
      .gte('open_time', dateRange.start.toISOString())
      .lte('open_time', dateRange.end.toISOString())
      .order('open_time', { ascending: false })

    if (selectedAccount !== 'all') {
      query = query.eq('account_id', selectedAccount)
    }

    const { data: filteredTrades } = await query
    const allTradesList = (allTradesData || []) as Trade[]
    const filteredList = (filteredTrades || []) as Trade[]

    setAllTrades(allTradesList)
    setTrades(filteredList)

    // Fetch existing badges
    const { data: badgesData } = await supabase
      .from('user_badges')
      .select('*')
      .eq('user_id', user.id)

    const existingBadges = (badgesData || []) as UserBadge[]

    // Check and save new badges using ALL trades (lifetime)
    if (allTradesList.length > 0) {
      const stats = calculateStats(allTradesList)
      const newBadges = checkForNewBadges(allTradesList, stats, existingBadges)

      if (newBadges.length > 0) {
        const toInsert = newBadges.map(b => ({
          user_id: user.id,
          badge_type: b.id,
          earned_at: new Date().toISOString(),
          metadata: {}
        }))

        const { data: inserted } = await supabase
          .from('user_badges')
          .insert(toInsert)
          .select()

        if (inserted) {
          setNewlyEarned(newBadges.map(b => b.id))
          existingBadges.push(...(inserted as UserBadge[]))
        }
      }

      // Calculate and upsert scores
      const newScores = calculateScores(allTradesList, stats)
      const { data: upsertedScore } = await supabase
        .from('user_scores')
        .upsert({
          user_id: user.id,
          ...newScores
        }, { onConflict: 'user_id,score_date' })
        .select()
        .maybeSingle()

      if (upsertedScore) {
        setScores(upsertedScore as UserScore)
      } else {
        // Try fetching existing score
        const { data: existingScore } = await supabase
          .from('user_scores')
          .select('*')
          .eq('user_id', user.id)
          .order('score_date', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (existingScore) setScores(existingScore as UserScore)
      }
    }

    setBadges(existingBadges)
    setLoading(false)
  }

  const earnedBadgeIds = new Set(badges.map(b => b.badge_type))
  const earnedBadges = BADGE_DEFINITIONS.filter(b => earnedBadgeIds.has(b.id))
  const lockedBadges = BADGE_DEFINITIONS.filter(b => !earnedBadgeIds.has(b.id))
  const allStats = allTrades.length > 0 ? calculateStats(allTrades) : null

  const totalPoints = earnedBadges.reduce((sum, b) => {
    const pts = { bronze: 100, silver: 250, gold: 500, platinum: 1000 }
    return sum + (pts[b.tier] || 0)
  }, 0)

  if (loading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-full">
          <div className="relative">
            <div className="animate-spin rounded-full h-16 w-16 border-2 border-[#273449] border-t-[#00E676]" />
            <div className="absolute inset-0 animate-ping rounded-full h-16 w-16 border border-[#00E676]/30" />
          </div>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className="p-6 max-w-[1400px] mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Achievements</h1>
            <p className="text-slate-400 text-sm mt-1">
              {earnedBadges.length} of {BADGE_DEFINITIONS.length} badges unlocked · Based on all-time trades
            </p>
          </div>
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-yellow-500/10 border border-yellow-500/30">
            <Star className="h-4 w-4 text-yellow-400 fill-yellow-400" />
            <span className="text-yellow-400 font-bold">{totalPoints.toLocaleString()} pts</span>
          </div>
        </div>

        {/* Newly earned banner */}
        {newlyEarned.length > 0 && (
          <div className="premium-card p-4 border-[#00E676]/30 bg-[#00E676]/5">
            <div className="flex items-center gap-3">
              <Sparkles className="h-5 w-5 text-[#00E676]" />
              <p className="text-[#00E676] font-semibold text-sm">
                You just earned {newlyEarned.length} new badge{newlyEarned.length > 1 ? 's' : ''}!{' '}
                {newlyEarned.map(id => BADGE_DEFINITIONS.find(b => b.id === id)?.name).join(', ')}
              </p>
            </div>
          </div>
        )}

        {/* Scores */}
        {scores && (
          <div className="premium-card p-6">
            <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-5">Performance Scores</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <ScoreBar label="Discipline" score={scores.discipline_score} color="#00E676" icon={<Target className="h-4 w-4" />} />
              <ScoreBar label="Risk Management" score={scores.risk_score} color="#3B82F6" icon={<Shield className="h-4 w-4" />} />
              <ScoreBar label="Consistency" score={scores.consistency_score} color="#F59E0B" icon={<BarChart3 className="h-4 w-4" />} />
            </div>
          </div>
        )}

        {/* Earned badges */}
        <div>
          <div className="flex items-center gap-3 mb-4">
            <Trophy className="h-5 w-5 text-yellow-400" />
            <h2 className="text-lg font-bold text-white">Earned Badges</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-[#00E676]/10 text-[#00E676] font-semibold border border-[#00E676]/20">
              {earnedBadges.length}
            </span>
          </div>

          {earnedBadges.length === 0 ? (
            <div className="premium-card p-12 text-center">
              <Lock className="h-12 w-12 text-slate-700 mx-auto mb-4" />
              <p className="text-slate-500 text-sm">Complete trading milestones to earn badges</p>
              <p className="text-slate-600 text-xs mt-1">You have {allTrades.length} trades — keep going!</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
              {earnedBadges.map(badge => {
                const tier = TIER_STYLES[badge.tier]
                const isNew = newlyEarned.includes(badge.id)
                return (
                  <div
                    key={badge.id}
                    className={cn(
                      'relative premium-card p-4 text-center border transition-all duration-300',
                      tier.border,
                      `shadow-lg ${tier.glow}`,
                      isNew && 'animate-pulse'
                    )}
                  >
                    {isNew && (
                      <div className="absolute -top-2 -right-2 bg-[#00E676] text-[#0B0F19] text-[9px] font-bold px-1.5 py-0.5 rounded-full">
                        NEW
                      </div>
                    )}
                    <div className={cn('w-12 h-12 rounded-xl mx-auto mb-3 flex items-center justify-center text-2xl', tier.badge)}>
                      {badge.icon}
                    </div>
                    <p className="text-white font-bold text-xs leading-tight">{badge.name}</p>
                    <p className="text-slate-500 text-[10px] mt-1 leading-tight">{badge.description}</p>
                    <p className={cn('text-[10px] font-semibold mt-2 uppercase tracking-wide', tier.labelColor)}>
                      {tier.label}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Locked badges */}
        {lockedBadges.length > 0 && (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <Lock className="h-5 w-5 text-slate-600" />
              <h2 className="text-lg font-bold text-white">Locked Badges</h2>
              <span className="text-xs px-2 py-0.5 rounded-full bg-white/5 text-slate-500 font-semibold border border-white/10">
                {lockedBadges.length}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
              {lockedBadges.map(badge => {
                const progress = allStats ? getBadgeProgress(badge.id, allTrades, allStats) : 0
                const tier = TIER_STYLES[badge.tier]
                return (
                  <div key={badge.id} className="premium-card p-4 text-center opacity-50 hover:opacity-70 transition-opacity">
                    <div className="w-12 h-12 rounded-xl mx-auto mb-3 flex items-center justify-center text-2xl bg-[#273449] grayscale">
                      {badge.icon}
                    </div>
                    <p className="text-slate-400 font-bold text-xs leading-tight">{badge.name}</p>
                    <p className="text-slate-600 text-[10px] mt-1 leading-tight">{badge.description}</p>
                    <p className={cn('text-[10px] font-semibold mt-2 uppercase tracking-wide', tier.labelColor)}>
                      {tier.label}
                    </p>
                    {progress > 0 && (
                      <div className="mt-2">
                        <div className="h-1 w-full bg-[#273449] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#3B82F6] rounded-full transition-all duration-500"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <p className="text-[9px] text-slate-600 mt-1">{Math.round(progress)}%</p>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}

function ScoreBar({ label, score, color, icon }: { label: string; score: number; color: string; icon: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2" style={{ color }}>
          {icon}
          <span className="text-sm font-medium text-white">{label}</span>
        </div>
        <span className="text-lg font-bold" style={{ color }}>{Math.round(score)}</span>
      </div>
      <div className="h-2.5 w-full bg-[#273449] rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${score}%`, backgroundColor: color }}
        />
      </div>
    </div>
  )
}
