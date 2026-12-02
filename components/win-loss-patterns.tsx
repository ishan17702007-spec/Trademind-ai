'use client'

import { Trade } from '@/lib/types/trading'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { format } from 'date-fns'
import {
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Calendar,
  BarChart3,
  Target,
  Coins,
  Scale,
  Activity,
  Layers,
} from 'lucide-react'

interface ComparisonRow {
  label: string
  winnerValue: string
  loserValue: string
  winnerBetter: boolean | null
}

export function WinLossPatterns({ trades }: { trades: Trade[] }) {
  const winners = trades.filter(t => t.profit > 0)
  const losers = trades.filter(t => t.profit < 0)

  if (winners.length === 0 || losers.length === 0) {
    return (
      <Card className="bg-slate-800/50 border-slate-700">
        <CardContent className="p-8 text-center text-slate-400">
          <Activity className="h-12 w-12 mx-auto mb-3 opacity-50" />
          <p>Need both winning and losing trades to compare patterns.</p>
        </CardContent>
      </Card>
    )
  }

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

  const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0)

  const getTopItems = (items: Trade[], keyFn: (t: Trade) => string, n: number) => {
    const map = new Map<string, number>()
    items.forEach(t => {
      const k = keyFn(t)
      map.set(k, (map.get(k) || 0) + 1)
    })
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([key, count]) => ({ key, count, pct: (count / items.length) * 100 }))
  }

  const getSession = (trade: Trade) => {
    const h = new Date(trade.open_time).getUTCHours()
    if (h >= 7 && h < 13) return 'London'
    if (h >= 13 && h < 22) return 'New York'
    if (h >= 0 && h < 7) return 'Asian'
    return 'Overlap'
  }

  // ---- Trade-level comparisons ----
  const tradeComparisons: ComparisonRow[] = [
    {
      label: 'Avg Duration (min)',
      winnerValue: avg(winners.map(t => t.duration_minutes)).toFixed(1),
      loserValue: avg(losers.map(t => t.duration_minutes)).toFixed(1),
      winnerBetter: avg(winners.map(t => t.duration_minutes)) < avg(losers.map(t => t.duration_minutes)),
    },
    {
      label: 'Avg Lot Size',
      winnerValue: avg(winners.map(t => t.lot_size)).toFixed(2),
      loserValue: avg(losers.map(t => t.lot_size)).toFixed(2),
      winnerBetter: null,
    },
    {
      label: 'Avg Profit',
      winnerValue: `+${avg(winners.map(t => t.profit)).toFixed(2)}`,
      loserValue: avg(losers.map(t => t.profit)).toFixed(2),
      winnerBetter: true,
    },
    {
      label: 'Avg Commission',
      winnerValue: avg(winners.map(t => t.commission || 0)).toFixed(2),
      loserValue: avg(losers.map(t => t.commission || 0)).toFixed(2),
      winnerBetter: avg(winners.map(t => t.commission || 0)) < avg(losers.map(t => t.commission || 0)),
    },
  ]

  // Direction breakdown
  const winBuyPct = (winners.filter(t => t.direction === 'BUY').length / winners.length) * 100
  const lossBuyPct = (losers.filter(t => t.direction === 'BUY').length / losers.length) * 100

  // Top symbols
  const topWinSymbols = getTopItems(winners, t => t.symbol, 3)
  const topLossSymbols = getTopItems(losers, t => t.symbol, 3)

  // Top sessions
  const topWinSessions = getTopItems(winners, getSession, 4)
  const topLossSessions = getTopItems(losers, getSession, 4)

  // Top hours
  const topWinHours = getTopItems(winners, t => `${new Date(t.open_time).getUTCHours()}:00`, 3)
  const topLossHours = getTopItems(losers, t => `${new Date(t.open_time).getUTCHours()}:00`, 3)

  // Top days of week
  const topWinDays = getTopItems(winners, t => dayNames[new Date(t.open_time).getDay()], 3)
  const topLossDays = getTopItems(losers, t => dayNames[new Date(t.open_time).getDay()], 3)

  // ---- Day-level analysis ----
  const tradesByDate = new Map<string, Trade[]>()
  trades.forEach(t => {
    const d = format(new Date(t.open_time), 'yyyy-MM-dd')
    const arr = tradesByDate.get(d) || []
    arr.push(t)
    tradesByDate.set(d, arr)
  })

  const dayResults = Array.from(tradesByDate.entries()).map(([date, ts]) => {
    const pnl = ts.reduce((s, t) => s + t.profit, 0)
    return { date, pnl, trades: ts, count: ts.length, wins: ts.filter(t => t.profit > 0).length }
  })

  const winningDays = dayResults.filter(d => d.pnl > 0)
  const losingDays = dayResults.filter(d => d.pnl < 0)

  const dayComparisons: ComparisonRow[] = [
    {
      label: 'Avg Trades / Day',
      winnerValue: avg(winningDays.map(d => d.count)).toFixed(1),
      loserValue: avg(losingDays.map(d => d.count)).toFixed(1),
      winnerBetter: avg(winningDays.map(d => d.count)) < avg(losingDays.map(d => d.count)),
    },
    {
      label: 'Avg Win Rate / Day',
      winnerValue: `${avg(winningDays.map(d => (d.wins / d.count) * 100)).toFixed(0)}%`,
      loserValue: `${avg(losingDays.map(d => (d.wins / d.count) * 100)).toFixed(0)}%`,
      winnerBetter: true,
    },
    {
      label: 'Avg P&L / Day',
      winnerValue: `+${avg(winningDays.map(d => d.pnl)).toFixed(2)}`,
      loserValue: avg(losingDays.map(d => d.pnl)).toFixed(2),
      winnerBetter: true,
    },
    {
      label: 'Avg Lot Size',
      winnerValue: avg(winningDays.flatMap(d => d.trades).map(t => t.lot_size)).toFixed(2),
      loserValue: avg(losingDays.flatMap(d => d.trades).map(t => t.lot_size)).toFixed(2),
      winnerBetter: null,
    },
  ]

  const winningDayNames = getTopItems(
    winningDays.flatMap(d => d.trades),
    t => dayNames[new Date(t.open_time).getDay()],
    3
  )
  const losingDayNames = getTopItems(
    losingDays.flatMap(d => d.trades),
    t => dayNames[new Date(t.open_time).getDay()],
    3
  )

  const winningDaySessions = getTopItems(winningDays.flatMap(d => d.trades), getSession, 3)
  const losingDaySessions = getTopItems(losingDays.flatMap(d => d.trades), getSession, 3)

  return (
    <div className="space-y-6">
      {/* Summary header */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard label="Winning Trades" value={winners.length} icon={TrendingUp} color="emerald" />
        <SummaryCard label="Losing Trades" value={losers.length} icon={TrendingDown} color="red" />
        <SummaryCard label="Winning Days" value={winningDays.length} icon={ArrowUpRight} color="emerald" />
        <SummaryCard label="Losing Days" value={losingDays.length} icon={ArrowDownRight} color="red" />
      </div>

      {/* Trade-level patterns */}
      <Card className="bg-slate-800/50 border-slate-700">
        <CardHeader>
          <CardTitle className="text-white text-lg flex items-center gap-2">
            <Target className="h-5 w-5 text-emerald-500" />
            Winning Trades vs Losing Trades
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Side-by-side comparison table */}
          <ComparisonTable rows={tradeComparisons} />

          {/* Direction breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <p className="text-xs text-emerald-400 font-medium mb-2 uppercase tracking-wide">Winning Trades Direction</p>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-slate-300">BUY</span>
                <span className="text-sm text-white font-semibold">{winBuyPct.toFixed(0)}%</span>
              </div>
              <Progress value={winBuyPct} className="h-2 bg-slate-700" />
              <div className="flex items-center justify-between mb-1 mt-3">
                <span className="text-sm text-slate-300">SELL</span>
                <span className="text-sm text-white font-semibold">{(100 - winBuyPct).toFixed(0)}%</span>
              </div>
              <Progress value={100 - winBuyPct} className="h-2 bg-slate-700" />
            </div>
            <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/20">
              <p className="text-xs text-red-400 font-medium mb-2 uppercase tracking-wide">Losing Trades Direction</p>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-slate-300">BUY</span>
                <span className="text-sm text-white font-semibold">{lossBuyPct.toFixed(0)}%</span>
              </div>
              <Progress value={lossBuyPct} className="h-2 bg-slate-700" />
              <div className="flex items-center justify-between mb-1 mt-3">
                <span className="text-sm text-slate-300">SELL</span>
                <span className="text-sm text-white font-semibold">{(100 - lossBuyPct).toFixed(0)}%</span>
              </div>
              <Progress value={100 - lossBuyPct} className="h-2 bg-slate-700" />
            </div>
          </div>

          {/* Top symbols */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TopItemsCard
              title="Top Symbols in Winners"
              items={topWinSymbols}
              icon={BarChart3}
              accent="emerald"
            />
            <TopItemsCard
              title="Top Symbols in Losers"
              items={topLossSymbols}
              icon={BarChart3}
              accent="red"
            />
          </div>

          {/* Top hours */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TopItemsCard title="Best Hours for Winners" items={topWinHours} icon={Clock} accent="emerald" />
            <TopItemsCard title="Worst Hours for Losers" items={topLossHours} icon={Clock} accent="red" />
          </div>

          {/* Top sessions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TopItemsCard title="Sessions in Winners" items={topWinSessions} icon={Target} accent="emerald" />
            <TopItemsCard title="Sessions in Losers" items={topLossSessions} icon={Target} accent="red" />
          </div>

          {/* Top days of week */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TopItemsCard title="Days of Week in Winners" items={topWinDays} icon={Calendar} accent="emerald" />
            <TopItemsCard title="Days of Week in Losers" items={topLossDays} icon={Calendar} accent="red" />
          </div>
        </CardContent>
      </Card>

      {/* Day-level patterns */}
      <Card className="bg-slate-800/50 border-slate-700">
        <CardHeader>
          <CardTitle className="text-white text-lg flex items-center gap-2">
            <Calendar className="h-5 w-5 text-blue-400" />
            Winning Days vs Losing Days
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <ComparisonTable rows={dayComparisons} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TopItemsCard title="Days of Week on Winning Days" items={winningDayNames} icon={Calendar} accent="emerald" />
            <TopItemsCard title="Days of Week on Losing Days" items={losingDayNames} icon={Calendar} accent="red" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TopItemsCard title="Sessions on Winning Days" items={winningDaySessions} icon={Target} accent="emerald" />
            <TopItemsCard title="Sessions on Losing Days" items={losingDaySessions} icon={Target} accent="red" />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function SummaryCard({ label, value, icon: Icon, color }: { label: string; value: number; icon: React.ElementType; color: 'emerald' | 'red' }) {
  const colorClasses = {
    emerald: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    red: 'text-red-400 bg-red-500/10 border-red-500/20',
  }
  return (
    <Card className={`border ${colorClasses[color]}`}>
      <CardContent className="p-4 flex items-center gap-3">
        <Icon className="h-8 w-8 opacity-80" />
        <div>
          <p className="text-2xl font-bold text-white">{value}</p>
          <p className="text-xs text-slate-400">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function ComparisonTable({ rows }: { rows: ComparisonRow[] }) {
  return (
    <div className="rounded-lg border border-slate-700 overflow-hidden">
      <div className="grid grid-cols-3 bg-slate-900/50 text-xs font-medium text-slate-400 uppercase tracking-wide">
        <div className="p-3">Metric</div>
        <div className="p-3 text-emerald-400">Winners</div>
        <div className="p-3 text-red-400">Losers</div>
      </div>
      {rows.map((row, i) => (
        <div
          key={row.label}
          className={`grid grid-cols-3 ${i % 2 === 0 ? 'bg-slate-800/30' : 'bg-slate-800/50'} text-sm`}
        >
          <div className="p-3 text-slate-300 flex items-center gap-2">
            {row.winnerBetter === true && <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />}
            {row.winnerBetter === false && <TrendingDown className="h-3.5 w-3.5 text-red-500" />}
            {row.winnerBetter === null && <Scale className="h-3.5 w-3.5 text-slate-500" />}
            {row.label}
          </div>
          <div className="p-3 text-emerald-400 font-semibold">{row.winnerValue}</div>
          <div className="p-3 text-red-400 font-semibold">{row.loserValue}</div>
        </div>
      ))}
    </div>
  )
}

function TopItemsCard({
  title,
  items,
  icon: Icon,
  accent,
}: {
  title: string
  items: { key: string; count: number; pct: number }[]
  icon: React.ElementType
  accent: 'emerald' | 'red'
}) {
  const accentText = accent === 'emerald' ? 'text-emerald-400' : 'text-red-400'
  const accentBg = accent === 'emerald' ? 'bg-emerald-500' : 'bg-red-500'
  const accentBorder = accent === 'emerald' ? 'border-emerald-500/20' : 'border-red-500/20'

  return (
    <div className={`p-4 rounded-lg bg-slate-900/30 border ${accentBorder}`}>
      <p className={`text-xs font-medium mb-3 uppercase tracking-wide flex items-center gap-2 ${accentText}`}>
        <Icon className="h-3.5 w-3.5" />
        {title}
      </p>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">No data</p>
      ) : (
        <div className="space-y-3">
          {items.map(item => (
            <div key={item.key}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-slate-200 font-medium">{item.key}</span>
                <span className="text-xs text-slate-400">
                  {item.count} trades ({item.pct.toFixed(0)}%)
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-700 overflow-hidden">
                <div className={`h-full ${accentBg} rounded-full transition-all`} style={{ width: `${item.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
