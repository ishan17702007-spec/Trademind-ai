'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { supabase } from '@/lib/supabase/client'
import { AppShell } from '@/components/app-shell'
import { Trade } from '@/lib/types/trading'
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths
} from 'date-fns'
import {
  ChevronLeft, ChevronRight, X, Check, Smile, Meh, Frown,
  TrendingUp, TrendingDown, BookOpen, Zap, Brain, Target,
  AlertTriangle, Sun, CloudRain, Cloud
} from 'lucide-react'

interface DayJournalEntry {
  id?: string
  user_id?: string
  entry_date: string
  market_conditions: string
  what_happened: string
  what_went_wrong: string
  what_went_right: string
  emotions: string
  mood: MoodType
  lessons: string
  tomorrow_plan: string
}

type MoodType = 'great' | 'good' | 'neutral' | 'bad' | 'terrible'

const MOOD_CONFIG: Record<MoodType, { label: string; color: string; bg: string; border: string; icon: React.ReactNode; emoji: string }> = {
  great:    { label: 'Great',    color: 'text-[#00E676]', bg: 'bg-[#00E676]/10', border: 'border-[#00E676]/40', icon: <Sun className="h-5 w-5" />,      emoji: '😄' },
  good:     { label: 'Good',     color: 'text-[#3B82F6]', bg: 'bg-[#3B82F6]/10', border: 'border-[#3B82F6]/40', icon: <Smile className="h-5 w-5" />,    emoji: '🙂' },
  neutral:  { label: 'Neutral',  color: 'text-slate-400', bg: 'bg-slate-400/10',  border: 'border-slate-400/40',  icon: <Meh className="h-5 w-5" />,      emoji: '😐' },
  bad:      { label: 'Bad',      color: 'text-[#F59E0B]', bg: 'bg-[#F59E0B]/10', border: 'border-[#F59E0B]/40', icon: <Cloud className="h-5 w-5" />,    emoji: '😕' },
  terrible: { label: 'Terrible', color: 'text-[#FF5252]', bg: 'bg-[#FF5252]/10', border: 'border-[#FF5252]/40', icon: <CloudRain className="h-5 w-5" />, emoji: '😣' },
}

const BLANK_ENTRY = (date: string): DayJournalEntry => ({
  entry_date: date, market_conditions: '', what_happened: '',
  what_went_wrong: '', what_went_right: '', emotions: '',
  mood: 'neutral', lessons: '', tomorrow_plan: ''
})

const FIELDS: { key: keyof DayJournalEntry; label: string; placeholder: string; icon: React.ReactNode; color: string }[] = [
  { key: 'market_conditions', label: 'Market Conditions', placeholder: 'How was the market today? Trending, ranging, volatile, news-driven?', icon: <TrendingUp className="h-4 w-4" />, color: 'text-[#3B82F6]' },
  { key: 'what_happened',     label: 'What Happened',     placeholder: 'Describe your full trading day. What trades did you take? How did they play out?', icon: <BookOpen className="h-4 w-4" />, color: 'text-white' },
  { key: 'what_went_right',   label: 'What Went Right',   placeholder: 'What did you do well today? Good entries, patience, sticking to plan?', icon: <Check className="h-4 w-4" />, color: 'text-[#00E676]' },
  { key: 'what_went_wrong',   label: 'What Went Wrong',   placeholder: 'Mistakes made today. Overtrading, FOMO, breaking rules, poor risk management?', icon: <AlertTriangle className="h-4 w-4" />, color: 'text-[#FF5252]' },
  { key: 'emotions',          label: 'Emotions & Psychology', placeholder: 'How did you feel? Fear, greed, revenge trading, overconfidence, anxiety? Be honest.', icon: <Brain className="h-4 w-4" />, color: 'text-[#F59E0B]' },
  { key: 'lessons',           label: 'Lessons Learned',   placeholder: 'What will you take away from today? What would you do differently?', icon: <Zap className="h-4 w-4" />, color: 'text-[#8B5CF6]' },
  { key: 'tomorrow_plan',     label: "Tomorrow's Plan",   placeholder: "What is your focus for tomorrow? Any setups to watch, rules to reinforce, goals?", icon: <Target className="h-4 w-4" />, color: 'text-[#3B82F6]' },
]

export default function DayJournalPage() {
  const { user } = useAuth()
  const { selectedAccount, dateRange, refreshKey } = useFilters()
  const [trades, setTrades] = useState<Trade[]>([])
  const [entries, setEntries] = useState<Map<string, DayJournalEntry>>(new Map())
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [form, setForm] = useState<DayJournalEntry | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => { if (user) fetchData() }, [user, selectedAccount, dateRange])

  const fetchData = async () => {
    // Fetch trades for PnL overlay
    let q = supabase.from('trades').select('*').eq('user_id', user!.id)
      .gte('open_time', dateRange.start.toISOString())
      .lte('open_time', dateRange.end.toISOString())
    if (selectedAccount !== 'all') q = q.eq('account_id', selectedAccount)
    const { data: tradesData } = await q
    setTrades((tradesData || []) as Trade[])

    // Fetch all journal entries
    const { data: journalData } = await supabase
      .from('day_journal_entries').select('*').eq('user_id', user!.id)
    const map = new Map<string, DayJournalEntry>()
    for (const e of (journalData || [])) map.set(e.entry_date, e)
    setEntries(map)
    setLoading(false)
  }

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth))
    const end = endOfWeek(endOfMonth(currentMonth))
    return eachDayOfInterval({ start, end })
  }, [currentMonth])

  const tradeDayMap = useMemo(() => {
    const map = new Map<string, { pnl: number; count: number }>()
    for (const t of trades) {
      const d = format(new Date(t.open_time), 'yyyy-MM-dd')
      const prev = map.get(d) || { pnl: 0, count: 0 }
      map.set(d, { pnl: prev.pnl + t.profit, count: prev.count + 1 })
    }
    return map
  }, [trades])

  const openDay = (dateStr: string) => {
    setSelectedDate(dateStr)
    const existing = entries.get(dateStr)
    setForm(existing ? { ...existing } : BLANK_ENTRY(dateStr))
  }

  const save = async () => {
    if (!form || !user) return
    setSaving(true)
    const payload = { ...form, user_id: user.id, updated_at: new Date().toISOString() }

    if (form.id) {
      await supabase.from('day_journal_entries').update(payload).eq('id', form.id)
    } else {
      const { data } = await supabase.from('day_journal_entries').insert(payload).select().maybeSingle()
      if (data) setForm(data)
    }

    await fetchData()
    setSaving(false)
    setSelectedDate(null)
    setForm(null)
  }

  const monthEntryCount = useMemo(() =>
    [...entries.values()].filter(e => e.entry_date.startsWith(format(currentMonth, 'yyyy-MM'))).length
  , [entries, currentMonth])

  const monthTradedDays = useMemo(() => {
    const prefix = format(currentMonth, 'yyyy-MM')
    return [...tradeDayMap.keys()].filter(d => d.startsWith(prefix)).length
  }, [tradeDayMap, currentMonth])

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
      <div className="p-6 max-w-[1300px] mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Trading Day Journal</h1>
            <p className="text-slate-400 text-sm mt-1">Click any day to write your daily trading reflection</p>
          </div>
          <div className="flex gap-3">
            <div className="premium-card px-4 py-3 text-center">
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">Entries</p>
              <p className="text-xl font-bold text-[#00E676]">{monthEntryCount}</p>
            </div>
            <div className="premium-card px-4 py-3 text-center">
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">Traded Days</p>
              <p className="text-xl font-bold text-white">{monthTradedDays}</p>
            </div>
          </div>
        </div>

        {/* Calendar */}
        <div className="premium-card p-6">
          {/* Month nav */}
          <div className="flex items-center justify-between mb-6">
            <button onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h2 className="text-xl font-bold text-white">{format(currentMonth, 'MMMM yyyy')}</h2>
            <button onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 mb-2">
            {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => (
              <div key={d} className="text-center text-xs font-semibold text-slate-600 uppercase tracking-wider py-2">{d}</div>
            ))}
          </div>

          {/* Days */}
          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map(day => {
              const dateStr = format(day, 'yyyy-MM-dd')
              const isCurrentMonth = isSameMonth(day, currentMonth)
              const isToday = isSameDay(day, new Date())
              const entry = entries.get(dateStr)
              const tradeDay = tradeDayMap.get(dateStr)
              const moodCfg = entry ? MOOD_CONFIG[entry.mood] : null

              return (
                <button
                  key={dateStr}
                  onClick={() => openDay(dateStr)}
                  className={`relative min-h-[90px] p-2.5 rounded-xl border text-left transition-all duration-200 group
                    ${!isCurrentMonth ? 'opacity-25 pointer-events-none' : ''}
                    ${isToday ? 'ring-2 ring-[#00E676]/50' : ''}
                    ${entry
                      ? `${moodCfg?.bg} ${moodCfg?.border} hover:brightness-110`
                      : tradeDay
                        ? 'bg-[#1A2332] border-[#273449] hover:border-[#3B82F6]/40'
                        : 'bg-[#0F1624] border-[#1A2332] hover:border-[#273449]'
                    }
                  `}
                >
                  {/* Date number */}
                  <div className="flex items-start justify-between mb-1.5">
                    <span className={`text-sm font-bold ${isToday ? 'text-[#00E676]' : 'text-white'}`}>
                      {format(day, 'd')}
                    </span>
                    {entry && (
                      <span className="text-lg leading-none">{MOOD_CONFIG[entry.mood].emoji}</span>
                    )}
                  </div>

                  {/* Trade PnL */}
                  {tradeDay && (
                    <div className={`text-[11px] font-bold mb-1 ${tradeDay.pnl >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>
                      {tradeDay.pnl >= 0 ? '+' : ''}{tradeDay.pnl.toFixed(0)}
                      <span className="text-[9px] font-normal text-slate-500 ml-0.5">({tradeDay.count}t)</span>
                    </div>
                  )}

                  {/* Journal indicator */}
                  {entry ? (
                    <div className={`text-[10px] ${moodCfg?.color} font-medium flex items-center gap-1`}>
                      <BookOpen className="h-2.5 w-2.5" />
                      Journaled
                    </div>
                  ) : (
                    <div className="text-[10px] text-slate-700 group-hover:text-slate-500 transition-colors flex items-center gap-1 mt-1">
                      <span>+ Add entry</span>
                    </div>
                  )}
                </button>
              )
            })}
          </div>

          {/* Legend */}
          <div className="flex items-center justify-center gap-6 mt-6 pt-5 border-t border-[#273449] flex-wrap">
            {(Object.entries(MOOD_CONFIG) as [MoodType, typeof MOOD_CONFIG[MoodType]][]).map(([k, v]) => (
              <div key={k} className="flex items-center gap-1.5">
                <span className="text-base">{v.emoji}</span>
                <span className="text-xs text-slate-500">{v.label}</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-[#1A2332] border border-[#273449]" />
              <span className="text-xs text-slate-500">Has trades, no entry</span>
            </div>
          </div>
        </div>
      </div>

      {/* Side panel */}
      {selectedDate && form && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => { setSelectedDate(null); setForm(null) }} />
          <div className="relative ml-auto w-full max-w-2xl h-full bg-[#0F1624] border-l border-[#273449] flex flex-col shadow-2xl">
            {/* Panel header */}
            <div className="px-6 py-5 border-b border-[#273449] flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {format(new Date(selectedDate + 'T12:00:00'), 'EEEE, MMMM d, yyyy')}
                </h2>
                {tradeDayMap.get(selectedDate) && (
                  <p className={`text-sm font-semibold mt-0.5 ${(tradeDayMap.get(selectedDate)?.pnl ?? 0) >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]'}`}>
                    {(tradeDayMap.get(selectedDate)?.pnl ?? 0) >= 0 ? '+' : ''}
                    {(tradeDayMap.get(selectedDate)?.pnl ?? 0).toFixed(2)} P&L · {tradeDayMap.get(selectedDate)?.count} trades
                  </p>
                )}
              </div>
              <button onClick={() => { setSelectedDate(null); setForm(null) }} className="p-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Mood selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">How was your day?</label>
                <div className="flex gap-2">
                  {(Object.entries(MOOD_CONFIG) as [MoodType, typeof MOOD_CONFIG[MoodType]][]).map(([k, v]) => (
                    <button
                      key={k}
                      onClick={() => setForm(f => f ? { ...f, mood: k } : f)}
                      className={`flex-1 flex flex-col items-center gap-1.5 py-3 rounded-xl border transition-all text-xs font-medium ${
                        form.mood === k ? `${v.bg} ${v.border} ${v.color}` : 'border-[#273449] text-slate-600 hover:border-slate-600'
                      }`}
                    >
                      <span className="text-xl">{v.emoji}</span>
                      <span>{v.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Text fields */}
              {FIELDS.map(field => (
                <div key={field.key}>
                  <label className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-wider mb-2 ${field.color}`}>
                    {field.icon}
                    {field.label}
                  </label>
                  <textarea
                    value={(form[field.key] as string) || ''}
                    onChange={e => setForm(f => f ? { ...f, [field.key]: e.target.value } : f)}
                    placeholder={field.placeholder}
                    rows={3}
                    className="w-full bg-[#1A2332] border border-[#273449] rounded-xl px-4 py-3 text-white text-sm placeholder-slate-700 focus:outline-none focus:border-[#00E676]/40 transition-colors resize-none leading-relaxed"
                  />
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-[#273449] flex gap-3">
              <button onClick={() => { setSelectedDate(null); setForm(null) }} className="flex-1 py-3 rounded-xl border border-[#273449] text-slate-400 text-sm font-medium hover:text-white hover:border-slate-600 transition-colors">
                Cancel
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 py-3 rounded-xl bg-[#00E676] text-[#0B0F19] text-sm font-bold hover:bg-[#00C853] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                {saving
                  ? <div className="animate-spin rounded-full h-4 w-4 border-2 border-[#0B0F19] border-t-transparent" />
                  : <Check className="h-4 w-4" />
                }
                Save Entry
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
