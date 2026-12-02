'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { supabase } from '@/lib/supabase/client'
import { useFilters } from '@/lib/filters/filter-context'
import { AppShell } from '@/components/app-shell'
import { calculateStats } from '@/lib/analytics/calculations'
import { Trade } from '@/lib/types/trading'
import { StrategyBacktestCharts } from '@/components/charts/strategy-backtest-chart'
import {
  Plus, Pencil, Trash2, X, Check, ChevronDown, ChevronUp,
  Lightbulb, TrendingUp, Target, BookOpen, Tag, Clock,
  CheckCircle, TestTube, Archive, Layers, Zap, Shield,
  BarChart3, FileText, ClipboardList, FlaskConical,
  TrendingDown, Award, AlertTriangle, Calendar,
} from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

interface Strategy {
  id: string
  user_id: string
  name: string
  description: string
  rules: string
  timeframes: string[]
  symbols: string[]
  tags: string[]
  status: 'active' | 'testing' | 'retired'
  win_rate_target: number
  rr_target: number
  notes: string
  created_at: string
  updated_at: string
  risk_per_trade: number
  market_session: string
  confluence_factors: string[]
  max_daily_trades: number
  checklist: string[]
  color: string
}

export interface BacktestRun {
  id: string
  strategy_id: string
  period: string
  total_trades: number
  win_rate: number
  profit_factor: number
  net_profit: number
  max_drawdown: number
  avg_rr: number
  notes: string
  created_at: string
}

type StrategyStatus = 'active' | 'testing' | 'retired'

const TIMEFRAME_OPTIONS = ['M1','M5','M15','M30','H1','H4','D1','W1']
const SESSION_OPTIONS = [
  { value: 'asian', label: 'Asian' },
  { value: 'london', label: 'London' },
  { value: 'new_york', label: 'New York' },
  { value: 'overlap', label: 'London/NY Overlap' },
]
const COLOR_OPTIONS = ['#3B82F6', '#00E676', '#F59E0B', '#FF5252', '#8B5CF6', '#EC4899', '#06B6D4', '#10B981']

const STATUS_CONFIG: Record<StrategyStatus, { label: string; color: string; bg: string; icon: React.ReactNode }> = {
  active:  { label: 'Active',   color: 'text-[#00E676]', bg: 'bg-[#00E676]/10 border-[#00E676]/30', icon: <CheckCircle className="h-3.5 w-3.5" /> },
  testing: { label: 'Testing',  color: 'text-[#F59E0B]', bg: 'bg-[#F59E0B]/10 border-[#F59E0B]/30', icon: <TestTube className="h-3.5 w-3.5" /> },
  retired: { label: 'Retired',  color: 'text-slate-500',  bg: 'bg-slate-500/10 border-slate-500/30',  icon: <Archive className="h-3.5 w-3.5" /> },
}

interface Template {
  name: string
  description: string
  rules: string
  timeframes: string[]
  symbols: string[]
  tags: string[]
  win_rate_target: number
  rr_target: number
  risk_per_trade: number
  market_session: string
  confluence_factors: string[]
  max_daily_trades: number
  checklist: string[]
  color: string
}

const TEMPLATES: Template[] = [
  {
    name: 'London Breakout',
    description: 'Trade the London open breakout on major pairs',
    rules: 'Entry: Wait for London open (08:00 GMT). Mark Asian session high/low. Enter on breakout with candle close outside range.\nStop Loss: Opposite side of Asian range or 20 pips.\nTake Profit: 1:2 minimum, or trail stop after 1R.',
    timeframes: ['M15', 'H1'],
    symbols: ['EURUSD', 'GBPUSD'],
    tags: ['breakout', 'session'],
    win_rate_target: 55,
    rr_target: 2,
    risk_per_trade: 1,
    market_session: 'london',
    confluence_factors: ['Asian range compression', 'No major news pending', 'Trend alignment on H1/H4'],
    max_daily_trades: 2,
    checklist: ['Check economic calendar', 'Mark Asian session range', 'Confirm no spread widening', 'Set alerts at range highs/lows'],
    color: '#00E676',
  },
  {
    name: 'ICT OTE Reversal',
    description: 'Optimal Trade Entry reversal from Fibonacci confluence',
    rules: 'Entry: Wait for price to reach 0.62-0.79 OTE zone on higher timeframe.\nConfirm with displacement leg and liquidity sweep.\nEntry on lower timeframe confirmation.\nStop Loss: Beyond the swing high/low of the sweep.\nTake Profit: Previous high/low (draw on liquidity).',
    timeframes: ['M5', 'M15', 'H1', 'H4'],
    symbols: ['NAS100', 'US30', 'EURUSD'],
    tags: ['ict', 'reversal', 'fibonacci'],
    win_rate_target: 60,
    rr_target: 3,
    risk_per_trade: 0.5,
    market_session: 'new_york',
    confluence_factors: ['Liquidity sweep completed', 'Displacement leg visible', 'OTE zone 0.62-0.79', 'Higher timeframe draw on liquidity'],
    max_daily_trades: 3,
    checklist: ['Identify HTF bias', 'Mark draw on liquidity', 'Wait for liquidity sweep', 'Confirm OTE zone', 'Check for displacement'],
    color: '#8B5CF6',
  },
  {
    name: 'Trend Following Pullback',
    description: 'Enter on pullbacks to moving average in established trends',
    rules: 'Entry: Identify trend on H4 (higher highs/higher lows).\nWait for pullback to 20 or 50 EMA on H1.\nEnter on bullish/bearish engulfing or pin bar.\nStop Loss: Below the pullback swing.\nTake Profit: Next swing high or trail with EMA.',
    timeframes: ['H1', 'H4'],
    symbols: ['EURUSD', 'GBPUSD', 'XAUUSD'],
    tags: ['trend', 'pullback', 'ema'],
    win_rate_target: 50,
    rr_target: 2.5,
    risk_per_trade: 1,
    market_session: 'london,new_york',
    confluence_factors: ['H4 trend confirmed', 'Price at EMA', 'Candle confirmation pattern', 'RSI divergence on pullback'],
    max_daily_trades: 2,
    checklist: ['Confirm H4 trend direction', 'Mark key EMAs on H1', 'Wait for price to reach EMA', 'Identify candle pattern', 'Set stop beyond swing'],
    color: '#3B82F6',
  },
]

const BLANK = {
  name: '', description: '', rules: '', timeframes: [] as string[], symbols: [] as string[],
  tags: [] as string[], status: 'testing' as StrategyStatus, win_rate_target: 0, rr_target: 0,
  notes: '', risk_per_trade: 0, market_session: '', confluence_factors: [] as string[],
  max_daily_trades: 0, checklist: [] as string[], color: '#3B82F6',
}

export default function StrategyPage() {
  const { user } = useAuth()
  const { refreshKey } = useFilters()
  const [strategies, setStrategies] = useState<Strategy[]>([])
  const [trades, setTrades] = useState<Trade[]>([])
  const [backtestRuns, setBacktestRuns] = useState<Record<string, BacktestRun[]>>({})
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState({ ...BLANK })
  const [saving, setSaving] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [filterStatus, setFilterStatus] = useState<StrategyStatus | 'all'>('all')
  const [symbolInput, setSymbolInput] = useState('')
  const [tagInput, setTagInput] = useState('')
  const [confluenceInput, setConfluenceInput] = useState('')
  const [checklistInput, setChecklistInput] = useState('')
  const [showBacktestForm, setShowBacktestForm] = useState<string | null>(null)
  const [backtestForm, setBacktestForm] = useState({
    period: '', total_trades: 0, win_rate: 0, profit_factor: 0,
    net_profit: 0, max_drawdown: 0, avg_rr: 0, notes: '',
  })

  useEffect(() => { if (user) fetchStrategies() }, [user, refreshKey])

  const fetchStrategies = async () => {
    const { data: stratData } = await supabase
      .from('strategies')
      .select('*')
      .eq('user_id', user!.id)
      .order('created_at', { ascending: false })
    const strats = (stratData || []) as Strategy[]
    setStrategies(strats)

    const { data: tradesData } = await supabase
      .from('trades')
      .select('id, user_id, account_id, symbol, direction, entry_price, exit_price, profit, lot_size, open_time, close_time, duration_minutes, commission, created_at')
      .eq('user_id', user!.id)
    setTrades((tradesData || []) as Trade[])

    const { data: btData } = await supabase
      .from('strategy_backtest_runs')
      .select('*')
      .eq('user_id', user!.id)
      .order('created_at', { ascending: false })
    const btMap: Record<string, BacktestRun[]> = {}
    for (const bt of (btData || []) as BacktestRun[]) {
      if (!btMap[bt.strategy_id]) btMap[bt.strategy_id] = []
      btMap[bt.strategy_id].push(bt)
    }
    setBacktestRuns(btMap)
    setLoading(false)
  }

  const strategyPerformance = useMemo(() => {
    const map: Record<string, { trades: number; winRate: number; netProfit: number; profitFactor: number }> = {}
    for (const s of strategies) {
      const matching = trades.filter(t => {
        const tradeSymbol = t.symbol.toUpperCase()
        return s.symbols.some(sym => sym.toUpperCase() === tradeSymbol)
      })
      if (matching.length > 0) {
        const stats = calculateStats(matching)
        map[s.id] = {
          trades: stats.totalTrades,
          winRate: stats.winRate,
          netProfit: stats.netProfit,
          profitFactor: stats.profitFactor,
        }
      }
    }
    return map
  }, [strategies, trades])

  const strategyTradesMap = useMemo(() => {
    const map: Record<string, Trade[]> = {}
    for (const s of strategies) {
      const matching = trades.filter(t => {
        const tradeSymbol = t.symbol.toUpperCase()
        return s.symbols.some(sym => sym.toUpperCase() === tradeSymbol)
      })
      map[s.id] = matching
    }
    return map
  }, [strategies, trades])

  const openCreate = () => {
    setEditId(null)
    setForm({ ...BLANK })
    setSymbolInput('')
    setTagInput('')
    setConfluenceInput('')
    setChecklistInput('')
    setShowForm(true)
  }

  const applyTemplate = (tpl: Template) => {
    setEditId(null)
    setForm({
      ...tpl,
      status: 'testing',
      notes: '',
    })
    setSymbolInput('')
    setTagInput('')
    setConfluenceInput('')
    setChecklistInput('')
    setShowTemplates(false)
    setShowForm(true)
  }

  const openEdit = (s: Strategy) => {
    setEditId(s.id)
    setForm({
      name: s.name, description: s.description, rules: s.rules,
      timeframes: [...s.timeframes], symbols: [...s.symbols], tags: [...s.tags],
      status: s.status, win_rate_target: s.win_rate_target, rr_target: s.rr_target, notes: s.notes,
      risk_per_trade: s.risk_per_trade || 0, market_session: s.market_session || '',
      confluence_factors: s.confluence_factors || [], max_daily_trades: s.max_daily_trades || 0,
      checklist: s.checklist || [], color: s.color || '#3B82F6',
    })
    setSymbolInput('')
    setTagInput('')
    setConfluenceInput('')
    setChecklistInput('')
    setShowForm(true)
  }

  const save = async () => {
    if (!form.name.trim()) return
    setSaving(true)
    const payload = { ...form, user_id: user!.id, updated_at: new Date().toISOString() }
    if (editId) {
      await supabase.from('strategies').update(payload).eq('id', editId)
    } else {
      await supabase.from('strategies').insert(payload)
    }
    await fetchStrategies()
    setSaving(false)
    setShowForm(false)
  }

  const deleteStrategy = async (id: string) => {
    await supabase.from('strategies').delete().eq('id', id)
    setStrategies(prev => prev.filter(s => s.id !== id))
    setExpandedId(null)
  }

  const saveBacktest = async (strategyId: string) => {
    if (!backtestForm.period.trim()) return
    const payload = {
      ...backtestForm,
      strategy_id: strategyId,
      user_id: user!.id,
    }
    await supabase.from('strategy_backtest_runs').insert(payload)
    setShowBacktestForm(null)
    setBacktestForm({ period: '', total_trades: 0, win_rate: 0, profit_factor: 0, net_profit: 0, max_drawdown: 0, avg_rr: 0, notes: '' })
    await fetchStrategies()
  }

  const deleteBacktest = async (id: string, strategyId: string) => {
    await supabase.from('strategy_backtest_runs').delete().eq('id', id)
    setBacktestRuns(prev => ({
      ...prev,
      [strategyId]: (prev[strategyId] || []).filter(bt => bt.id !== id),
    }))
  }

  const toggleTimeframe = (tf: string) => {
    setForm(f => ({
      ...f,
      timeframes: f.timeframes.includes(tf)
        ? f.timeframes.filter(t => t !== tf)
        : [...f.timeframes, tf]
    }))
  }

  const toggleSession = (session: string) => {
    setForm(f => {
      const sessions = f.market_session ? f.market_session.split(',') : []
      const updated = sessions.includes(session)
        ? sessions.filter(s => s !== session)
        : [...sessions, session]
      return { ...f, market_session: updated.join(',') }
    })
  }

  const addSymbol = () => {
    const v = symbolInput.trim().toUpperCase()
    if (v && !form.symbols.includes(v)) setForm(f => ({ ...f, symbols: [...f.symbols, v] }))
    setSymbolInput('')
  }

  const addTag = () => {
    const v = tagInput.trim().toLowerCase()
    if (v && !form.tags.includes(v)) setForm(f => ({ ...f, tags: [...f.tags, v] }))
    setTagInput('')
  }

  const addConfluence = () => {
    const v = confluenceInput.trim()
    if (v && !form.confluence_factors.includes(v)) setForm(f => ({ ...f, confluence_factors: [...f.confluence_factors, v] }))
    setConfluenceInput('')
  }

  const addChecklist = () => {
    const v = checklistInput.trim()
    if (v && !form.checklist.includes(v)) setForm(f => ({ ...f, checklist: [...f.checklist, v] }))
    setChecklistInput('')
  }

  const filtered = filterStatus === 'all' ? strategies : strategies.filter(s => s.status === filterStatus)
  const counts = { all: strategies.length, active: 0, testing: 0, retired: 0 }
  strategies.forEach(s => counts[s.status]++)

  const getSessionLabel = (sessionStr: string) => {
    if (!sessionStr) return ''
    const sessions = sessionStr.split(',')
    return sessions.map(s => {
      const opt = SESSION_OPTIONS.find(o => o.value === s)
      return opt ? opt.label : s
    }).join(', ')
  }

  if (loading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-12 w-12 border-2 border-[#273449] border-t-[#00E676]" />
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className="p-4 md:p-6 max-w-[1200px] mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white">Strategy Centre</h1>
            <p className="text-slate-400 text-sm mt-1">Document, backtest, and refine your trading strategies</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowTemplates(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#273449] text-slate-300 text-sm font-medium hover:border-slate-600 hover:text-white transition-colors"
            >
              <Layers className="h-4 w-4" />
              Templates
            </button>
            <button
              onClick={openCreate}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00E676] text-[#0B0F19] text-sm font-bold hover:bg-[#00C853] transition-colors"
            >
              <Plus className="h-4 w-4" />
              New Strategy
            </button>
          </div>
        </div>

        {/* Summary bar */}
        <div className="grid grid-cols-4 gap-3">
          {(['all', 'active', 'testing', 'retired'] as const).map(s => {
            const cfg = s === 'all' ? null : STATUS_CONFIG[s]
            const isActive = filterStatus === s
            return (
              <button
                key={s}
                onClick={() => setFilterStatus(s)}
                className={`premium-card p-4 text-left transition-all ${isActive ? 'ring-1 ring-[#00E676]/50' : 'opacity-70 hover:opacity-100'}`}
              >
                <div className="flex items-center gap-2 mb-1">
                  {cfg ? <span className={cfg.color}>{cfg.icon}</span> : <Layers className="h-3.5 w-3.5 text-slate-400" />}
                  <span className="text-xs text-slate-400 capitalize">{s === 'all' ? 'All' : cfg!.label}</span>
                </div>
                <p className="text-2xl font-bold text-white">{counts[s]}</p>
              </button>
            )
          })}
        </div>

        {/* Strategy cards */}
        {filtered.length === 0 ? (
          <div className="premium-card p-16 text-center">
            <Lightbulb className="h-14 w-14 text-slate-700 mx-auto mb-4" />
            <p className="text-slate-400 font-medium">No strategies yet</p>
            <p className="text-slate-600 text-sm mt-1">Create a new strategy or start from a template</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(s => {
              const cfg = STATUS_CONFIG[s.status]
              const isExpanded = expandedId === s.id
              const perf = strategyPerformance[s.id]
              const runs = backtestRuns[s.id] || []
              const sessionLabel = getSessionLabel(s.market_session)
              return (
                <div key={s.id} className="premium-card overflow-hidden">
                  {/* Card header */}
                  <div
                    className="flex items-center gap-4 p-5 cursor-pointer"
                    onClick={() => setExpandedId(isExpanded ? null : s.id)}
                  >
                    <div className="w-1 h-12 rounded-full shrink-0" style={{ backgroundColor: s.color || '#3B82F6' }} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h3 className="text-white font-semibold text-base">{s.name}</h3>
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.color}`}>
                          {cfg.icon}{cfg.label}
                        </span>
                        {s.timeframes.map(tf => (
                          <span key={tf} className="text-[11px] px-1.5 py-0.5 rounded bg-[#273449] text-slate-400">{tf}</span>
                        ))}
                        {s.max_daily_trades > 0 && (
                          <span className="text-[11px] text-slate-500 flex items-center gap-1">
                            <Zap className="h-3 w-3" /> {s.max_daily_trades} max/day
                          </span>
                        )}
                      </div>
                      {s.description && (
                        <p className="text-slate-500 text-sm mt-1 truncate">{s.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      {perf && (
                        <div className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[#0B0F19] border border-[#273449]">
                          <div className="text-center">
                            <p className="text-[9px] text-slate-600 uppercase">Trades</p>
                            <p className="text-xs font-bold text-white">{perf.trades}</p>
                          </div>
                          <div className="text-center">
                            <p className="text-[9px] text-slate-600 uppercase">Win</p>
                            <p className={`text-xs font-bold ${perf.winRate >= (s.win_rate_target || 50) ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>{perf.winRate.toFixed(0)}%</p>
                          </div>
                          <div className="text-center">
                            <p className="text-[9px] text-slate-600 uppercase">Net</p>
                            <p className={`text-xs font-bold ${perf.netProfit >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>{perf.netProfit >= 0 ? '+' : ''}${perf.netProfit.toFixed(0)}</p>
                          </div>
                        </div>
                      )}
                      {s.win_rate_target > 0 && (
                        <div className="text-center hidden sm:block">
                          <p className="text-[10px] text-slate-600">Win Target</p>
                          <p className="text-sm font-bold text-[#00E676]">{s.win_rate_target}%</p>
                        </div>
                      )}
                      {s.rr_target > 0 && (
                        <div className="text-center hidden sm:block">
                          <p className="text-[10px] text-slate-600">R:R Target</p>
                          <p className="text-sm font-bold text-[#3B82F6]">1:{s.rr_target}</p>
                        </div>
                      )}
                      <button
                        onClick={e => { e.stopPropagation(); openEdit(s) }}
                        className="p-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <button
                            onClick={e => e.stopPropagation()}
                            className="p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="bg-[#0F1624] border-[#273449]">
                          <AlertDialogHeader>
                            <AlertDialogTitle className="text-white">Delete Strategy</AlertDialogTitle>
                            <AlertDialogDescription className="text-slate-400">
                              Delete &quot;{s.name}&quot;? All backtest runs for this strategy will also be removed. This cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel className="bg-[#1A2332] border-[#273449] text-slate-300 hover:bg-[#273449]">Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              className="bg-red-600 hover:bg-red-700 text-white"
                              onClick={() => deleteStrategy(s.id)}
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                      {isExpanded ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
                    </div>
                  </div>

                  {/* Expanded content */}
                  {isExpanded && (
                    <div className="border-t border-[#273449] p-5 space-y-5">
                      {/* Performance vs Target gauges */}
                      {perf && (
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <PerformanceGauge
                            label="Win Rate"
                            actual={perf.winRate}
                            target={s.win_rate_target}
                            unit="%"
                          />
                          <PerformanceGauge
                            label="Profit Factor"
                            actual={perf.profitFactor === Infinity ? 0 : perf.profitFactor}
                            target={s.rr_target}
                            unit=""
                          />
                          <div className="bg-[#0B0F19] rounded-xl p-3 border border-[#273449]">
                            <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-1">Net P&L</p>
                            <p className={`text-lg font-bold ${perf.netProfit >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>
                              {perf.netProfit >= 0 ? '+' : ''}${perf.netProfit.toFixed(2)}
                            </p>
                            <p className="text-[10px] text-slate-600 mt-0.5">From {perf.trades} matched trades</p>
                          </div>
                          <div className="bg-[#0B0F19] rounded-xl p-3 border border-[#273449]">
                            <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-1">Risk / Trade</p>
                            <p className="text-lg font-bold text-[#F59E0B]">{s.risk_per_trade > 0 ? `${s.risk_per_trade}%` : '—'}</p>
                            <p className="text-[10px] text-slate-600 mt-0.5">{s.max_daily_trades > 0 ? `${s.max_daily_trades} max trades/day` : 'No daily limit'}</p>
                          </div>
                        </div>
                      )}

                      {/* Backtest charts */}
                      <div>
                        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                          <BarChart3 className="h-3.5 w-3.5" /> Backtest Analytics
                        </p>
                        <StrategyBacktestCharts
                          trades={strategyTradesMap[s.id] || []}
                          runs={runs}
                          winRateTarget={s.win_rate_target}
                          strategyColor={s.color || '#3B82F6'}
                        />
                      </div>

                      {/* Rules and Notes */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {s.rules && (
                          <div>
                            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                              <BookOpen className="h-3.5 w-3.5" /> Entry / Exit Rules
                            </p>
                            <p className="text-slate-300 text-sm whitespace-pre-wrap leading-relaxed">{s.rules}</p>
                          </div>
                        )}
                        {s.notes && (
                          <div>
                            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                              <Lightbulb className="h-3.5 w-3.5" /> Notes
                            </p>
                            <p className="text-slate-300 text-sm whitespace-pre-wrap leading-relaxed">{s.notes}</p>
                          </div>
                        )}
                      </div>

                      {/* Confluence factors */}
                      {s.confluence_factors && s.confluence_factors.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                            <Target className="h-3.5 w-3.5" /> Confluence Factors
                          </p>
                          <div className="flex gap-2 flex-wrap">
                            {s.confluence_factors.map((cf, i) => (
                              <span key={i} className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-[#0B0F19] border border-[#273449] text-slate-300">
                                <CheckCircle className="h-3 w-3 text-[#00E676]" /> {cf}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Checklist */}
                      {s.checklist && s.checklist.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                            <ClipboardList className="h-3.5 w-3.5" /> Pre-Trade Checklist
                          </p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                            {s.checklist.map((item, i) => (
                              <div key={i} className="flex items-center gap-2 text-sm text-slate-300">
                                <div className="w-4 h-4 rounded border border-[#273449] flex items-center justify-center shrink-0">
                                  <Check className="h-3 w-3 text-slate-600" />
                                </div>
                                {item}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Meta row */}
                      <div className="flex flex-wrap gap-4 pt-3 border-t border-[#273449]">
                        {s.symbols.length > 0 && (
                          <div>
                            <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-1.5">Symbols</p>
                            <div className="flex gap-1.5 flex-wrap">
                              {s.symbols.map(sym => (
                                <span key={sym} className="text-xs px-2 py-0.5 rounded bg-[#3B82F6]/10 border border-[#3B82F6]/20 text-[#3B82F6]">{sym}</span>
                              ))}
                            </div>
                          </div>
                        )}
                        {s.tags.length > 0 && (
                          <div>
                            <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-1.5">Tags</p>
                            <div className="flex gap-1.5 flex-wrap">
                              {s.tags.map(tag => (
                                <span key={tag} className="text-xs px-2 py-0.5 rounded bg-[#273449] text-slate-400">#{tag}</span>
                              ))}
                            </div>
                          </div>
                        )}
                        {sessionLabel && (
                          <div>
                            <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-1.5">Session</p>
                            <span className="text-xs px-2 py-0.5 rounded bg-[#F59E0B]/10 border border-[#F59E0B]/20 text-[#F59E0B]">{sessionLabel}</span>
                          </div>
                        )}
                      </div>

                      {/* Backtest runs */}
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                            <FlaskConical className="h-3.5 w-3.5" /> Backtest Runs
                          </p>
                          <button
                            onClick={e => {
                              e.stopPropagation()
                              setShowBacktestForm(showBacktestForm === s.id ? null : s.id)
                              setBacktestForm({ period: '', total_trades: 0, win_rate: 0, profit_factor: 0, net_profit: 0, max_drawdown: 0, avg_rr: 0, notes: '' })
                            }}
                            className="text-xs text-[#3B82F6] hover:underline flex items-center gap-1"
                          >
                            <Plus className="h-3 w-3" /> Add Run
                          </button>
                        </div>

                        {showBacktestForm === s.id && (
                          <div className="mb-3 p-4 rounded-xl bg-[#0B0F19] border border-[#273449] space-y-3">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                              <div>
                                <label className="block text-[10px] text-slate-500 uppercase mb-1">Period</label>
                                <input
                                  value={backtestForm.period}
                                  onChange={e => setBacktestForm(f => ({ ...f, period: e.target.value }))}
                                  placeholder="e.g. Jan 2026"
                                  className="w-full bg-[#1A2332] border border-[#273449] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#00E676]/50"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500 uppercase mb-1">Trades</label>
                                <input
                                  type="number"
                                  value={backtestForm.total_trades || ''}
                                  onChange={e => setBacktestForm(f => ({ ...f, total_trades: parseInt(e.target.value) || 0 }))}
                                  placeholder="100"
                                  className="w-full bg-[#1A2332] border border-[#273449] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#00E676]/50"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500 uppercase mb-1">Win Rate %</label>
                                <input
                                  type="number"
                                  value={backtestForm.win_rate || ''}
                                  onChange={e => setBacktestForm(f => ({ ...f, win_rate: parseFloat(e.target.value) || 0 }))}
                                  placeholder="55"
                                  className="w-full bg-[#1A2332] border border-[#273449] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#00E676]/50"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500 uppercase mb-1">Profit Factor</label>
                                <input
                                  type="number"
                                  value={backtestForm.profit_factor || ''}
                                  onChange={e => setBacktestForm(f => ({ ...f, profit_factor: parseFloat(e.target.value) || 0 }))}
                                  placeholder="1.5"
                                  className="w-full bg-[#1A2332] border border-[#273449] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#00E676]/50"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500 uppercase mb-1">Net P&L</label>
                                <input
                                  type="number"
                                  value={backtestForm.net_profit || ''}
                                  onChange={e => setBacktestForm(f => ({ ...f, net_profit: parseFloat(e.target.value) || 0 }))}
                                  placeholder="500"
                                  className="w-full bg-[#1A2332] border border-[#273449] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#00E676]/50"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500 uppercase mb-1">Max DD %</label>
                                <input
                                  type="number"
                                  value={backtestForm.max_drawdown || ''}
                                  onChange={e => setBacktestForm(f => ({ ...f, max_drawdown: parseFloat(e.target.value) || 0 }))}
                                  placeholder="15"
                                  className="w-full bg-[#1A2332] border border-[#273449] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#00E676]/50"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500 uppercase mb-1">Avg R:R</label>
                                <input
                                  type="number"
                                  value={backtestForm.avg_rr || ''}
                                  onChange={e => setBacktestForm(f => ({ ...f, avg_rr: parseFloat(e.target.value) || 0 }))}
                                  placeholder="2.0"
                                  className="w-full bg-[#1A2332] border border-[#273449] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#00E676]/50"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-500 uppercase mb-1">Notes</label>
                              <input
                                value={backtestForm.notes}
                                onChange={e => setBacktestForm(f => ({ ...f, notes: e.target.value }))}
                                placeholder="Observations, tweaks needed..."
                                className="w-full bg-[#1A2332] border border-[#273449] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[#00E676]/50"
                              />
                            </div>
                            <div className="flex gap-2">
                              <button onClick={() => setShowBacktestForm(null)} className="px-3 py-2 rounded-lg text-xs text-slate-400 hover:text-white bg-white/5 transition-colors">Cancel</button>
                              <button
                                onClick={() => saveBacktest(s.id)}
                                disabled={!backtestForm.period.trim()}
                                className="px-4 py-2 rounded-lg text-xs font-medium bg-[#00E676] text-[#0B0F19] hover:bg-[#00C853] disabled:opacity-50 transition-colors"
                              >
                                Save Run
                              </button>
                            </div>
                          </div>
                        )}

                        {runs.length === 0 ? (
                          <p className="text-xs text-slate-600">No backtest runs recorded yet</p>
                        ) : (
                          <div className="space-y-2">
                            {runs.map(run => (
                              <div key={run.id} className="flex items-center gap-4 p-3 rounded-lg bg-[#0B0F19] border border-[#273449]">
                                <div className="flex items-center gap-2 shrink-0">
                                  <Calendar className="h-3.5 w-3.5 text-slate-500" />
                                  <span className="text-sm text-white font-medium">{run.period}</span>
                                </div>
                                <div className="flex items-center gap-4 flex-1 flex-wrap text-xs">
                                  <span className="text-slate-400"><span className="text-slate-600">Trades:</span> <span className="text-white font-medium">{run.total_trades}</span></span>
                                  <span className="text-slate-400"><span className="text-slate-600">Win:</span> <span className={`font-medium ${run.win_rate >= (s.win_rate_target || 50) ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>{run.win_rate}%</span></span>
                                  <span className="text-slate-400"><span className="text-slate-600">PF:</span> <span className="text-white font-medium">{run.profit_factor.toFixed(2)}</span></span>
                                  <span className="text-slate-400"><span className="text-slate-600">Net:</span> <span className={`font-medium ${run.net_profit >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>{run.net_profit >= 0 ? '+' : ''}${run.net_profit.toFixed(0)}</span></span>
                                  {run.max_drawdown > 0 && <span className="text-slate-400"><span className="text-slate-600">DD:</span> <span className="text-[#FF5252] font-medium">{run.max_drawdown}%</span></span>}
                                  {run.avg_rr > 0 && <span className="text-slate-400"><span className="text-slate-600">R:R:</span> <span className="text-white font-medium">1:{run.avg_rr}</span></span>}
                                </div>
                                {run.notes && <span className="text-xs text-slate-500 truncate max-w-[200px]">{run.notes}</span>}
                                <button
                                  onClick={e => { e.stopPropagation(); deleteBacktest(run.id, s.id) }}
                                  className="p-1.5 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Templates modal */}
      {showTemplates && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowTemplates(false)} />
          <div className="relative w-full max-w-2xl bg-[#0F1624] border border-[#273449] rounded-2xl shadow-2xl flex flex-col max-h-[80vh]">
            <div className="flex items-center justify-between px-6 py-5 border-b border-[#273449]">
              <h2 className="text-lg font-bold text-white">Strategy Templates</h2>
              <button onClick={() => setShowTemplates(false)} className="p-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-6 space-y-3">
              {TEMPLATES.map(tpl => (
                <button
                  key={tpl.name}
                  onClick={() => applyTemplate(tpl)}
                  className="w-full text-left p-5 rounded-xl bg-[#1A2332] border border-[#273449] hover:border-slate-600 transition-all group"
                >
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-1 h-8 rounded-full" style={{ backgroundColor: tpl.color }} />
                    <div className="flex-1">
                      <h3 className="text-white font-semibold text-base group-hover:text-[#00E676] transition-colors">{tpl.name}</h3>
                      <p className="text-slate-500 text-sm">{tpl.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap ml-4">
                    {tpl.timeframes.map(tf => (
                      <span key={tf} className="text-[10px] px-1.5 py-0.5 rounded bg-[#273449] text-slate-400">{tf}</span>
                    ))}
                    {tpl.symbols.slice(0, 3).map(sym => (
                      <span key={sym} className="text-[10px] px-1.5 py-0.5 rounded bg-[#3B82F6]/10 text-[#3B82F6]">{sym}</span>
                    ))}
                    <span className="text-[10px] text-slate-600">·</span>
                    <span className="text-[10px] text-[#00E676]">Target: {tpl.win_rate_target}% win · 1:{tpl.rr_target} R:R</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Form drawer */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative ml-auto w-full max-w-2xl h-full bg-[#0F1624] border-l border-[#273449] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-6 py-5 border-b border-[#273449]">
              <h2 className="text-lg font-bold text-white">{editId ? 'Edit Strategy' : 'New Strategy'}</h2>
              <button onClick={() => setShowForm(false)} className="p-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Name + Color */}
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Strategy Name *</label>
                  <input
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. London Breakout, ICT OTE, Trend Following"
                    className="w-full bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Color</label>
                  <div className="flex gap-1.5 pt-1">
                    {COLOR_OPTIONS.map(c => (
                      <button
                        key={c}
                        onClick={() => setForm(f => ({ ...f, color: c }))}
                        className={`w-7 h-7 rounded-lg transition-all ${form.color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0F1624]' : ''}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Description</label>
                <input
                  value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="Short summary of the strategy"
                  className="w-full bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors"
                />
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Status</label>
                <div className="flex gap-2">
                  {(['testing', 'active', 'retired'] as StrategyStatus[]).map(s => {
                    const cfg = STATUS_CONFIG[s]
                    return (
                      <button
                        key={s}
                        onClick={() => setForm(f => ({ ...f, status: s }))}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-medium transition-all ${
                          form.status === s ? `${cfg.bg} ${cfg.color}` : 'border-[#273449] text-slate-500 hover:border-slate-600'
                        }`}
                      >
                        {cfg.icon} {cfg.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Timeframes */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Timeframes</label>
                <div className="flex gap-2 flex-wrap">
                  {TIMEFRAME_OPTIONS.map(tf => (
                    <button
                      key={tf}
                      onClick={() => toggleTimeframe(tf)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                        form.timeframes.includes(tf)
                          ? 'bg-[#00E676]/10 border-[#00E676]/40 text-[#00E676]'
                          : 'border-[#273449] text-slate-500 hover:border-slate-600'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>

              {/* Market Sessions */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Market Sessions</label>
                <div className="flex gap-2 flex-wrap">
                  {SESSION_OPTIONS.map(opt => {
                    const sessions = form.market_session ? form.market_session.split(',') : []
                    const active = sessions.includes(opt.value)
                    return (
                      <button
                        key={opt.value}
                        onClick={() => toggleSession(opt.value)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                          active
                            ? 'bg-[#F59E0B]/10 border-[#F59E0B]/40 text-[#F59E0B]'
                            : 'border-[#273449] text-slate-500 hover:border-slate-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Symbols */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Symbols / Markets</label>
                <div className="flex gap-2 mb-2">
                  <input
                    value={symbolInput}
                    onChange={e => setSymbolInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addSymbol())}
                    placeholder="e.g. EURUSD, NAS100"
                    className="flex-1 bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-2.5 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors"
                  />
                  <button onClick={addSymbol} className="px-4 py-2.5 rounded-xl bg-[#273449] text-white text-sm hover:bg-[#2d3d54] transition-colors">Add</button>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {form.symbols.map(sym => (
                    <span key={sym} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-[#3B82F6]/10 border border-[#3B82F6]/20 text-[#3B82F6]">
                      {sym}
                      <button onClick={() => setForm(f => ({ ...f, symbols: f.symbols.filter(s => s !== sym) }))} className="hover:text-white">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Entry/Exit Rules */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Entry / Exit Rules</label>
                <textarea
                  value={form.rules}
                  onChange={e => setForm(f => ({ ...f, rules: e.target.value }))}
                  placeholder="Describe your entry conditions, exit rules, stop loss placement, take profit levels..."
                  rows={5}
                  className="w-full bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors resize-none"
                />
              </div>

              {/* Targets */}
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Win Rate %</label>
                  <input
                    type="number"
                    value={form.win_rate_target || ''}
                    onChange={e => setForm(f => ({ ...f, win_rate_target: parseFloat(e.target.value) || 0 }))}
                    placeholder="60"
                    className="w-full bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">R:R Target</label>
                  <input
                    type="number"
                    value={form.rr_target || ''}
                    onChange={e => setForm(f => ({ ...f, rr_target: parseFloat(e.target.value) || 0 }))}
                    placeholder="2"
                    className="w-full bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Risk / Trade %</label>
                  <input
                    type="number"
                    value={form.risk_per_trade || ''}
                    onChange={e => setForm(f => ({ ...f, risk_per_trade: parseFloat(e.target.value) || 0 }))}
                    placeholder="1"
                    className="w-full bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors"
                  />
                </div>
              </div>

              {/* Max daily trades */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Max Trades Per Day</label>
                <input
                  type="number"
                  value={form.max_daily_trades || ''}
                  onChange={e => setForm(f => ({ ...f, max_daily_trades: parseInt(e.target.value) || 0 }))}
                  placeholder="0 = unlimited"
                  className="w-full bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors"
                />
              </div>

              {/* Confluence factors */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Confluence Factors</label>
                <div className="flex gap-2 mb-2">
                  <input
                    value={confluenceInput}
                    onChange={e => setConfluenceInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addConfluence())}
                    placeholder="e.g. Trend alignment, liquidity sweep, RSI divergence"
                    className="flex-1 bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-2.5 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors"
                  />
                  <button onClick={addConfluence} className="px-4 py-2.5 rounded-xl bg-[#273449] text-white text-sm hover:bg-[#2d3d54] transition-colors">Add</button>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {form.confluence_factors.map((cf, i) => (
                    <span key={i} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-[#0B0F19] border border-[#273449] text-slate-300">
                      {cf}
                      <button onClick={() => setForm(f => ({ ...f, confluence_factors: f.confluence_factors.filter((_, idx) => idx !== i) }))} className="hover:text-white">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Checklist */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Pre-Trade Checklist</label>
                <div className="flex gap-2 mb-2">
                  <input
                    value={checklistInput}
                    onChange={e => setChecklistInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addChecklist())}
                    placeholder="e.g. Check economic calendar, confirm trend direction"
                    className="flex-1 bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-2.5 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors"
                  />
                  <button onClick={addChecklist} className="px-4 py-2.5 rounded-xl bg-[#273449] text-white text-sm hover:bg-[#2d3d54] transition-colors">Add</button>
                </div>
                <div className="space-y-1.5">
                  {form.checklist.map((item, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm text-slate-300 group">
                      <div className="w-4 h-4 rounded border border-[#273449] flex items-center justify-center shrink-0">
                        <Check className="h-3 w-3 text-slate-600" />
                      </div>
                      <span className="flex-1">{item}</span>
                      <button
                        onClick={() => setForm(f => ({ ...f, checklist: f.checklist.filter((_, idx) => idx !== i) }))}
                        className="text-slate-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tags */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Tags</label>
                <div className="flex gap-2 mb-2">
                  <input
                    value={tagInput}
                    onChange={e => setTagInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addTag())}
                    placeholder="e.g. breakout, momentum, reversal"
                    className="flex-1 bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-2.5 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors"
                  />
                  <button onClick={addTag} className="px-4 py-2.5 rounded-xl bg-[#273449] text-white text-sm hover:bg-[#2d3d54] transition-colors">Add</button>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {form.tags.map(tag => (
                    <span key={tag} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-[#273449] text-slate-400">
                      #{tag}
                      <button onClick={() => setForm(f => ({ ...f, tags: f.tags.filter(t => t !== tag) }))} className="hover:text-white">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Additional Notes</label>
                <textarea
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="Market conditions where this works best, psychology tips, backtesting results..."
                  rows={4}
                  className="w-full bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-[#00E676]/50 transition-colors resize-none"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#273449] flex gap-3">
              <button onClick={() => setShowForm(false)} className="flex-1 py-3 rounded-xl border border-[#273449] text-slate-400 text-sm font-medium hover:text-white hover:border-slate-600 transition-colors">
                Cancel
              </button>
              <button
                onClick={save}
                disabled={saving || !form.name.trim()}
                className="flex-1 py-3 rounded-xl bg-[#00E676] text-[#0B0F19] text-sm font-bold hover:bg-[#00C853] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {saving ? <div className="animate-spin rounded-full h-4 w-4 border-2 border-[#0B0F19] border-t-transparent" /> : <Check className="h-4 w-4" />}
                {editId ? 'Save Changes' : 'Create Strategy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}

function PerformanceGauge({ label, actual, target, unit }: { label: string; actual: number; target: number; unit: string }) {
  const pct = target > 0 ? Math.min(100, (actual / target) * 100) : 0
  const isGood = target > 0 ? actual >= target : actual > 0
  return (
    <div className="bg-[#0B0F19] rounded-xl p-3 border border-[#273449]">
      <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-1">{label}</p>
      <div className="flex items-baseline gap-2 mb-2">
        <p className={`text-lg font-bold ${isGood ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>
          {actual.toFixed(unit === '%' ? 0 : 2)}{unit}
        </p>
        {target > 0 && <p className="text-[10px] text-slate-600">/ {target}{unit}</p>}
      </div>
      {target > 0 && (
        <div className="h-1.5 bg-[#273449] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${isGood ? 'bg-[#00E676]' : 'bg-[#FF5252]'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  )
}
