'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { supabase } from '@/lib/supabase/client'
import { AppShell } from '@/components/app-shell'
import {
  Bot, Plus, X, Check, Pencil, Trash2, Share2, Copy, Download,
  ChevronDown, ChevronUp, Globe, Lock, Heart, Code2, Layers,
  TrendingUp, Shield, Clock, Zap, AlertTriangle, Eye, EyeOff,
  BarChart3, Settings2, ArrowRight, FileCode2,
} from 'lucide-react'

// ─── Types ────────────────────────────────────────────────────────────────────

interface EntryCondition {
  id: string
  type: 'indicator' | 'candle' | 'price' | 'custom'
  indicator: string
  operator: string
  value: string
  description: string
}

interface Autobot {
  id: string
  user_id: string
  name: string
  description: string
  version: string
  symbols: string[]
  timeframe: string
  direction: string
  entry_conditions: EntryCondition[]
  stop_loss_type: string
  stop_loss_value: number
  take_profit_type: string
  take_profit_value: number
  lot_type: string
  lot_value: number
  max_trades_per_day: number
  max_drawdown_pct: number
  trade_sessions: string[]
  min_atr: number
  trend_filter: string
  news_filter: boolean
  is_published: boolean
  published_at: string | null
  likes: number
  copies: number
  tags: string[]
  created_at: string
  updated_at: string
}

// ─── Constants ────────────────────────────────────────────────────────────────

const TIMEFRAMES = ['M1','M5','M15','M30','H1','H4','D1','W1']
const SESSIONS = ['london','new_york','asian','overlap']
const SESSION_LABELS: Record<string, string> = { london:'London', new_york:'New York', asian:'Asian', overlap:'NY/London Overlap' }
const TREND_FILTERS = ['none','ema50','ema200','adx']
const TREND_FILTER_LABELS: Record<string, string> = { none:'None', ema50:'EMA 50 Trend Filter', ema200:'EMA 200 Trend Filter', adx:'ADX Strength Filter' }

const INDICATOR_OPTIONS = [
  'Moving Average (MA)', 'Exponential MA (EMA)', 'RSI', 'MACD', 'Bollinger Bands',
  'Stochastic', 'ATR', 'ADX', 'CCI', 'Williams %R', 'Ichimoku Cloud',
  'Parabolic SAR', 'Support/Resistance Level', 'Candlestick Pattern', 'Price Action',
]

const OPERATOR_OPTIONS: Record<string, string[]> = {
  indicator: ['crosses above', 'crosses below', 'is above', 'is below', 'equals'],
  candle: ['is bullish', 'is bearish', 'is doji', 'is engulfing bullish', 'is engulfing bearish', 'is hammer', 'is shooting star'],
  price: ['breaks above', 'breaks below', 'bounces from', 'touches'],
  custom: ['custom condition'],
}

const BLANK_BOT: Omit<Autobot, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'likes' | 'copies' | 'published_at'> = {
  name: '', description: '', version: '1.0',
  symbols: [], timeframe: 'H1', direction: 'both',
  entry_conditions: [],
  stop_loss_type: 'pips', stop_loss_value: 20,
  take_profit_type: 'rr', take_profit_value: 2,
  lot_type: 'fixed', lot_value: 0.1,
  max_trades_per_day: 3, max_drawdown_pct: 5,
  trade_sessions: [], min_atr: 0, trend_filter: 'none',
  news_filter: false, is_published: false, tags: [],
}

// ─── MQL5 Code Generator ─────────────────────────────────────────────────────

function generateMQL5(bot: Autobot): string {
  const sym = bot.symbols.length > 0 ? bot.symbols[0] : 'Symbol()'
  const condComments = bot.entry_conditions.length > 0
    ? bot.entry_conditions.map(c => `//   - ${c.description || `${c.indicator} ${c.operator} ${c.value}`}`).join('\n')
    : '//   - No conditions defined (manual entry logic required)'

  const sessionCheck = bot.trade_sessions.length > 0
    ? `
   // Session filter: ${bot.trade_sessions.join(', ')}
   datetime now = TimeCurrent();
   MqlDateTime dt; TimeToStruct(now, dt);
   int hour = dt.hour;
   bool inSession = false;
   ${bot.trade_sessions.includes('asian')    ? 'if(hour >= 0  && hour < 9)  inSession = true;' : ''}
   ${bot.trade_sessions.includes('london')   ? 'if(hour >= 8  && hour < 17) inSession = true;' : ''}
   ${bot.trade_sessions.includes('new_york') ? 'if(hour >= 13 && hour < 22) inSession = true;' : ''}
   ${bot.trade_sessions.includes('overlap')  ? 'if(hour >= 13 && hour < 17) inSession = true;' : ''}
   if(!inSession) return;`
    : ''

  const trendCheck = bot.trend_filter !== 'none'
    ? `
   // Trend filter: ${bot.trend_filter}
   ${bot.trend_filter === 'ema50'  ? 'double ema50  = iMA(NULL,0,50,0,MODE_EMA,PRICE_CLOSE,1);\n   if(Close[1] < ema50)  return; // only longs above EMA50' : ''}
   ${bot.trend_filter === 'ema200' ? 'double ema200 = iMA(NULL,0,200,0,MODE_EMA,PRICE_CLOSE,1);\n   if(Close[1] < ema200) return; // only longs above EMA200' : ''}
   ${bot.trend_filter === 'adx'    ? 'double adx    = iADX(NULL,0,14,PRICE_CLOSE,MODE_MAIN,1);\n   if(adx < 20) return; // only trade when ADX > 20' : ''}`
    : ''

  const slPips = bot.stop_loss_type === 'pips' ? bot.stop_loss_value : 20
  const tpValue = bot.take_profit_type === 'rr'
    ? `slPips * ${bot.take_profit_value}`
    : bot.take_profit_value.toString()

  return `//+------------------------------------------------------------------+
//|  ${bot.name} v${bot.version}                                     |
//|  Generated by TradeMind AI Autobot Builder                     |
//|  https://trademind.ai                                           |
//+------------------------------------------------------------------+
#property copyright "TradeMind AI"
#property version   "${bot.version}"
#property strict

//--- Input parameters
input double   LotSize          = ${bot.lot_value};   // Lot size${bot.lot_type === 'risk_pct' ? ' (% of balance)' : ''}
input double   StopLossPips     = ${slPips};            // Stop loss in pips
input double   TakeProfitRR    = ${bot.take_profit_value}; // Take profit (${bot.take_profit_type === 'rr' ? 'R:R ratio' : 'pips'})
input int      MaxTradesPerDay  = ${bot.max_trades_per_day}; // Max trades per day
input double   MaxDrawdownPct   = ${bot.max_drawdown_pct}; // Max drawdown %
input int      MagicNumber      = ${Math.floor(Math.random() * 90000) + 10000}; // EA magic number

//--- Global variables
int    g_tradesToday = 0;
datetime g_lastTradeDay = 0;
double g_startBalance = 0;

//+------------------------------------------------------------------+
//| Expert initialization                                            |
//+------------------------------------------------------------------+
int OnInit() {
   g_startBalance = AccountBalance();
   Print("${bot.name} initialized. Balance: ", g_startBalance);
   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
//| Expert deinitialization                                          |
//+------------------------------------------------------------------+
void OnDeinit(const int reason) {
   Print("${bot.name} stopped. Reason: ", reason);
}

//+------------------------------------------------------------------+
//| Expert tick function                                             |
//+------------------------------------------------------------------+
void OnTick() {
   // -- Daily trade counter reset --
   datetime today = StringToTime(TimeToString(TimeCurrent(), TIME_DATE));
   if(g_lastTradeDay != today) {
      g_tradesToday = 0;
      g_lastTradeDay = today;
   }

   // -- Max trades per day check --
   if(g_tradesToday >= MaxTradesPerDay) return;

   // -- Max drawdown check --
   double currentBalance = AccountBalance();
   double drawdownPct = (g_startBalance - currentBalance) / g_startBalance * 100;
   if(drawdownPct >= MaxDrawdownPct) {
      Print("Max drawdown reached: ", drawdownPct, "%. Trading halted.");
      return;
   }

   // -- Only trade on new bar --
   static datetime lastBar = 0;
   if(Time[0] == lastBar) return;
   lastBar = Time[0];
   ${sessionCheck}
   ${trendCheck}

   // -- Entry conditions --
   // TODO: Implement your specific entry logic below.
   // Configured conditions:
${condComments}

   bool buySignal  = false; // <- set to true when your buy conditions are met
   bool sellSignal = false; // <- set to true when your sell conditions are met

   ${bot.direction === 'buy'  ? '// Direction: BUY only\n   sellSignal = false;' : ''}
   ${bot.direction === 'sell' ? '// Direction: SELL only\n   buySignal  = false;' : ''}

   // -- Calculate lot size --
   double lots = LotSize;
   ${bot.lot_type === 'risk_pct' ? `// Risk % lot calculation
   double riskAmount = AccountBalance() * (LotSize / 100.0);
   double pipValue   = MarketInfo(Symbol(), MODE_TICKVALUE);
   lots = NormalizeDouble(riskAmount / (StopLossPips * pipValue * 10), 2);
   lots = MathMax(MarketInfo(Symbol(), MODE_MINLOT), MathMin(lots, MarketInfo(Symbol(), MODE_MAXLOT)));` : ''}

   // -- Calculate SL/TP --
   double point   = MarketInfo(Symbol(), MODE_POINT);
   int    digits  = (int)MarketInfo(Symbol(), MODE_DIGITS);
   double slPips  = StopLossPips * point * (digits == 3 || digits == 5 ? 10 : 1);
   double tpPips  = ${tpValue} * point * (digits == 3 || digits == 5 ? 10 : 1);

   // -- Open BUY trade --
   if(buySignal && !HasOpenTrade(OP_BUY)) {
      double ask = Ask;
      double sl  = NormalizeDouble(ask - slPips, digits);
      double tp  = NormalizeDouble(ask + tpPips, digits);
      int ticket = OrderSend(Symbol(), OP_BUY, lots, ask, 3, sl, tp,
                             "${bot.name}", MagicNumber, 0, clrGreen);
      if(ticket > 0) { g_tradesToday++; Print("BUY order opened: ticket ", ticket); }
      else           { Print("BUY order failed: error ", GetLastError()); }
   }

   // -- Open SELL trade --
   if(sellSignal && !HasOpenTrade(OP_SELL)) {
      double bid = Bid;
      double sl  = NormalizeDouble(bid + slPips, digits);
      double tp  = NormalizeDouble(bid - tpPips, digits);
      int ticket = OrderSend(Symbol(), OP_SELL, lots, bid, 3, sl, tp,
                             "${bot.name}", MagicNumber, 0, clrRed);
      if(ticket > 0) { g_tradesToday++; Print("SELL order opened: ticket ", ticket); }
      else           { Print("SELL order failed: error ", GetLastError()); }
   }
}

//+------------------------------------------------------------------+
//| Check if there is already an open trade of given type            |
//+------------------------------------------------------------------+
bool HasOpenTrade(int orderType) {
   for(int i = OrdersTotal() - 1; i >= 0; i--) {
      if(OrderSelect(i, SELECT_BY_POS, MODE_TRADES))
         if(OrderSymbol() == Symbol() && OrderMagicNumber() == MagicNumber && OrderType() == orderType)
            return true;
   }
   return false;
}
//+------------------------------------------------------------------+`
}

// ─── Main Page Component ──────────────────────────────────────────────────────

type Tab = 'my_bots' | 'builder'

export default function AutobotsPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>('my_bots')
  const [bots, setBots] = useState<Autobot[]>([])
    const [loading, setLoading] = useState(true)

  // Builder state
  const [builderOpen, setBuilderOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState({ ...BLANK_BOT })
  const [saving, setSaving] = useState(false)
  const [builderStep, setBuilderStep] = useState(0)

  // UI helpers
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [codeViewId, setCodeViewId] = useState<string | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  const [symbolInput, setSymbolInput] = useState('')
  const [tagInput, setTagInput] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => { if (user) fetchData() }, [user])

  const fetchData = async () => {
    const myRes = await supabase
      .from('autobots')
      .select('*')
      .eq('user_id', user!.id)
      .order('created_at', { ascending: false })
    setBots((myRes.data || []) as Autobot[])
    setLoading(false)
  }

  const openCreate = () => {
    setEditId(null)
    setForm({ ...BLANK_BOT })
    setSymbolInput('')
    setTagInput('')
    setBuilderStep(0)
    setBuilderOpen(true)
    setTab('builder')
  }

  const openEdit = (bot: Autobot) => {
    setEditId(bot.id)
    setForm({
      name: bot.name, description: bot.description, version: bot.version,
      symbols: [...bot.symbols], timeframe: bot.timeframe, direction: bot.direction,
      entry_conditions: bot.entry_conditions ? [...bot.entry_conditions] : [],
      stop_loss_type: bot.stop_loss_type, stop_loss_value: bot.stop_loss_value,
      take_profit_type: bot.take_profit_type, take_profit_value: bot.take_profit_value,
      lot_type: bot.lot_type, lot_value: bot.lot_value,
      max_trades_per_day: bot.max_trades_per_day, max_drawdown_pct: bot.max_drawdown_pct,
      trade_sessions: [...bot.trade_sessions], min_atr: bot.min_atr,
      trend_filter: bot.trend_filter, news_filter: bot.news_filter,
      is_published: bot.is_published, tags: [...bot.tags],
    })
    setBuilderStep(0)
    setBuilderOpen(true)
    setTab('builder')
  }

  const save = async () => {
    if (!form.name.trim()) return
    setSaving(true)
    const payload = { ...form, user_id: user!.id, updated_at: new Date().toISOString() }
    if (editId) {
      await supabase.from('autobots').update(payload).eq('id', editId)
    } else {
      await supabase.from('autobots').insert(payload)
    }
    await fetchData()
    setSaving(false)
    setBuilderOpen(false)
    setTab('my_bots')
  }

  const deleteBot = async (id: string) => {
    await supabase.from('autobots').delete().eq('id', id)
    setBots(prev => prev.filter(b => b.id !== id))
    setDeleteConfirm(null)
  }



  const copyCode = async (bot: Autobot) => {
    const code = generateMQL5(bot)
    await navigator.clipboard.writeText(code)
    setCopiedId(bot.id)

    setTimeout(() => setCopiedId(null), 2000)
  }

  const downloadMQL5 = (bot: Autobot) => {
    const code = generateMQL5(bot)
    const blob = new Blob([code], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${bot.name.replace(/\s+/g, '_')}_v${bot.version}.mq5`
    a.click()
    URL.revokeObjectURL(url)
  }

  const addCondition = () => {
    const cond: EntryCondition = { id: crypto.randomUUID(), type: 'indicator', indicator: 'RSI', operator: 'is above', value: '70', description: '' }
    setForm(f => ({ ...f, entry_conditions: [...f.entry_conditions, cond] }))
  }

  const updateCondition = (id: string, field: keyof EntryCondition, value: string) => {
    setForm(f => ({
      ...f,
      entry_conditions: f.entry_conditions.map(c => c.id === id ? { ...c, [field]: value } : c),
    }))
  }

  const removeCondition = (id: string) => {
    setForm(f => ({ ...f, entry_conditions: f.entry_conditions.filter(c => c.id !== id) }))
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
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">MT5 Autobot Builder</h1>
            <p className="text-slate-400 text-sm mt-1">Configure & generate MT5 Expert Advisors from your trading setups</p>
          </div>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00E676] text-[#0B0F19] text-sm font-bold hover:bg-[#00C853] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Build New Bot
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-[#161F2E] p-1 rounded-xl border border-[#273449] w-fit">
          {([
            { key: 'my_bots', label: 'My Bots', icon: Bot },
            { key: 'builder', label: 'Bot Builder', icon: Settings2, hidden: !builderOpen },
          ] as { key: Tab; label: string; icon: React.ElementType; hidden?: boolean }[]).filter(t => !t.hidden).map(t => {
            const Icon = t.icon
            return (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === t.key ? 'bg-[#273449] text-white' : 'text-slate-500 hover:text-white'}`}>
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            )
          })}
        </div>

        {/* ── MY BOTS TAB ── */}
        {tab === 'my_bots' && (
          <>
            {bots.length === 0 ? (
              <div className="premium-card p-16 text-center">
                <Bot className="h-16 w-16 text-slate-700 mx-auto mb-4" />
                <p className="text-slate-400 font-medium text-lg">No autobots yet</p>
                <p className="text-slate-600 text-sm mt-1 mb-6">Build your first MT5 Expert Advisor from your trading setup</p>
                <button onClick={openCreate} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00E676] text-[#0B0F19] text-sm font-bold hover:bg-[#00C853] transition-colors">
                  <Plus className="h-4 w-4" /> Build First Bot
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {bots.map(bot => <BotCard key={bot.id} bot={bot} isOwner
                  expanded={expandedId === bot.id} codeOpen={codeViewId === bot.id}
                  onToggle={() => setExpandedId(expandedId === bot.id ? null : bot.id)}
                  onCode={() => setCodeViewId(codeViewId === bot.id ? null : bot.id)}
                  onEdit={() => openEdit(bot)}
                  onDelete={() => setDeleteConfirm(bot.id)}
                  onCopy={() => copyCode(bot)}
                  onDownload={() => downloadMQL5(bot)}
                  copied={copiedId === bot.id}
                  deleteConfirm={deleteConfirm === bot.id}
                  onDeleteConfirm={() => deleteBot(bot.id)}
                  onDeleteCancel={() => setDeleteConfirm(null)}
                />)}
              </div>
            )}
          </>
        )}



        {/* ── BUILDER TAB ── */}
        {tab === 'builder' && builderOpen && (
          <div className="premium-card overflow-hidden">
            {/* Step progress bar */}
            <BuilderStepper step={builderStep} />

            <div className="p-6 space-y-6">
              {builderStep === 0 && <StepBasics form={form} setForm={setForm} symbolInput={symbolInput} setSymbolInput={setSymbolInput} addSymbol={addSymbol} tagInput={tagInput} setTagInput={setTagInput} addTag={addTag} />}
              {builderStep === 1 && <StepEntryConditions form={form} addCondition={addCondition} updateCondition={updateCondition} removeCondition={removeCondition} />}
              {builderStep === 2 && <StepRiskManagement form={form} setForm={setForm} />}
              {builderStep === 3 && <StepFilters form={form} setForm={setForm} />}
              {builderStep === 4 && <StepPreview form={form} />}

              {/* Navigation */}
              <div className="flex items-center justify-between pt-4 border-t border-[#273449]">
                <button
                  onClick={() => builderStep === 0 ? (setBuilderOpen(false), setTab('my_bots')) : setBuilderStep(s => s - 1)}
                  className="px-5 py-2.5 rounded-xl border border-[#273449] text-slate-400 text-sm font-medium hover:text-white hover:border-slate-600 transition-colors"
                >
                  {builderStep === 0 ? 'Cancel' : '← Back'}
                </button>
                {builderStep < 4 ? (
                  <button
                    onClick={() => setBuilderStep(s => s + 1)}
                    disabled={builderStep === 0 && !form.name.trim()}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3B82F6] text-white text-sm font-bold hover:bg-[#3B82F6]/90 disabled:opacity-40 transition-colors"
                  >
                    Next <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button onClick={save} disabled={saving}
                    className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#00E676] text-[#0B0F19] text-sm font-bold hover:bg-[#00C853] disabled:opacity-50 transition-colors">
                    {saving ? <div className="animate-spin rounded-full h-4 w-4 border-2 border-[#0B0F19] border-t-transparent" /> : <Check className="h-4 w-4" />}
                    {editId ? 'Save Changes' : 'Create Bot'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Builder CTA when no builder open */}
        {tab === 'builder' && !builderOpen && (
          <div className="premium-card p-16 text-center">
            <Settings2 className="h-16 w-16 text-slate-700 mx-auto mb-4" />
            <p className="text-slate-400 font-medium text-lg">No bot in builder</p>
            <button onClick={openCreate} className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00E676] text-[#0B0F19] text-sm font-bold hover:bg-[#00C853] transition-colors">
              <Plus className="h-4 w-4" /> Start Building
            </button>
          </div>
        )}
      </div>
    </AppShell>
  )
}

// ─── Builder Steps ────────────────────────────────────────────────────────────

const STEPS = ['Basics', 'Entry Logic', 'Risk & Exits', 'Filters', 'Preview & Export']

function BuilderStepper({ step }: { step: number }) {
  return (
    <div className="px-6 py-4 border-b border-[#273449] bg-[#0F1624]">
      <div className="flex items-center gap-0">
        {STEPS.map((s, i) => (
          <div key={i} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                i < step ? 'bg-[#00E676] text-[#0B0F19]' :
                i === step ? 'bg-[#3B82F6] text-white ring-2 ring-[#3B82F6]/30' :
                'bg-[#273449] text-slate-500'
              }`}>
                {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </div>
              <span className={`text-[10px] mt-1 font-medium whitespace-nowrap ${i === step ? 'text-white' : 'text-slate-600'}`}>{s}</span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`flex-1 h-px mx-2 mb-4 ${i < step ? 'bg-[#00E676]/40' : 'bg-[#273449]'}`} />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function StepBasics({ form, setForm, symbolInput, setSymbolInput, addSymbol, tagInput, setTagInput, addTag }: any) {
  return (
    <div className="space-y-5">
      <h3 className="text-base font-bold text-white">Basic Setup</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="field-label">Bot Name *</label>
          <input value={form.name} onChange={e => setForm((f: any) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. London Breakout EA" className="field-input" />
        </div>
        <div>
          <label className="field-label">Version</label>
          <input value={form.version} onChange={e => setForm((f: any) => ({ ...f, version: e.target.value }))}
            placeholder="1.0" className="field-input" />
        </div>
      </div>
      <div>
        <label className="field-label">Description</label>
        <textarea value={form.description} onChange={e => setForm((f: any) => ({ ...f, description: e.target.value }))}
          placeholder="What does this bot do? When does it trade?" rows={2} className="field-input resize-none" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="field-label">Timeframe</label>
          <select value={form.timeframe} onChange={e => setForm((f: any) => ({ ...f, timeframe: e.target.value }))} className="field-input">
            {TIMEFRAMES.map(tf => <option key={tf} value={tf}>{tf}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">Trade Direction</label>
          <select value={form.direction} onChange={e => setForm((f: any) => ({ ...f, direction: e.target.value }))} className="field-input">
            <option value="both">Buy & Sell</option>
            <option value="buy">Buy Only</option>
            <option value="sell">Sell Only</option>
          </select>
        </div>
        <div>
          <label className="field-label">Symbols / Markets</label>
          <div className="flex gap-2">
            <input value={symbolInput} onChange={e => setSymbolInput(e.target.value)}
              onKeyDown={(e: any) => e.key === 'Enter' && (e.preventDefault(), addSymbol())}
              placeholder="EURUSD" className="flex-1 field-input" />
            <button onClick={addSymbol} className="px-3 rounded-xl bg-[#273449] text-white text-sm hover:bg-[#2d3d54]">Add</button>
          </div>
          <div className="flex gap-1.5 flex-wrap mt-2">
            {form.symbols.map((s: string) => (
              <span key={s} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-[#3B82F6]/10 border border-[#3B82F6]/20 text-[#3B82F6]">
                {s} <button onClick={() => setForm((f: any) => ({ ...f, symbols: f.symbols.filter((x: string) => x !== s) }))}><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div>
        <label className="field-label">Tags</label>
        <div className="flex gap-2">
          <input value={tagInput} onChange={e => setTagInput(e.target.value)}
            onKeyDown={(e: any) => e.key === 'Enter' && (e.preventDefault(), addTag())}
            placeholder="e.g. breakout, scalping, trend" className="flex-1 field-input" />
          <button onClick={addTag} className="px-3 rounded-xl bg-[#273449] text-white text-sm hover:bg-[#2d3d54]">Add</button>
        </div>
        <div className="flex gap-1.5 flex-wrap mt-2">
          {form.tags.map((t: string) => (
            <span key={t} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-[#273449] text-slate-400">
              #{t} <button onClick={() => setForm((f: any) => ({ ...f, tags: f.tags.filter((x: string) => x !== t) }))}><X className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function StepEntryConditions({ form, addCondition, updateCondition, removeCondition }: any) {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-white">Entry Conditions</h3>
          <p className="text-slate-500 text-xs mt-0.5">Define when your bot should enter a trade. All conditions are generated as code comments with placeholders.</p>
        </div>
        <button onClick={addCondition} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#273449] text-white text-xs font-medium hover:bg-[#2d3d54] transition-colors">
          <Plus className="h-3.5 w-3.5" /> Add Condition
        </button>
      </div>

      {form.entry_conditions.length === 0 ? (
        <div className="border-2 border-dashed border-[#273449] rounded-xl p-10 text-center">
          <Zap className="h-10 w-10 text-slate-700 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">No conditions yet</p>
          <p className="text-slate-700 text-xs mt-1">Add indicator, candle, or price conditions for your entry signal</p>
        </div>
      ) : (
        <div className="space-y-3">
          {form.entry_conditions.map((cond: EntryCondition, idx: number) => (
            <div key={cond.id} className="bg-[#1A2332] border border-[#273449] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Condition {idx + 1}</span>
                <button onClick={() => removeCondition(cond.id)} className="p-1 rounded text-slate-600 hover:text-red-400 transition-colors">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="field-label">Type</label>
                  <select value={cond.type} onChange={e => updateCondition(cond.id, 'type', e.target.value)} className="field-input">
                    <option value="indicator">Indicator</option>
                    <option value="candle">Candle Pattern</option>
                    <option value="price">Price Level</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Indicator / Signal</label>
                  {cond.type === 'custom' ? (
                    <input value={cond.indicator} onChange={e => updateCondition(cond.id, 'indicator', e.target.value)}
                      placeholder="Custom signal name" className="field-input" />
                  ) : (
                    <select value={cond.indicator} onChange={e => updateCondition(cond.id, 'indicator', e.target.value)} className="field-input">
                      {INDICATOR_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  )}
                </div>
                <div>
                  <label className="field-label">Operator</label>
                  <select value={cond.operator} onChange={e => updateCondition(cond.id, 'operator', e.target.value)} className="field-input">
                    {(OPERATOR_OPTIONS[cond.type] || OPERATOR_OPTIONS.indicator).map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
                <div>
                  <label className="field-label">Value</label>
                  <input value={cond.value} onChange={e => updateCondition(cond.id, 'value', e.target.value)}
                    placeholder="e.g. 70, 1.1250" className="field-input" />
                </div>
              </div>
              <div>
                <label className="field-label">Human Description (optional)</label>
                <input value={cond.description} onChange={e => updateCondition(cond.id, 'description', e.target.value)}
                  placeholder="e.g. RSI crossed above 70 on H1 indicating overbought reversal zone" className="field-input" />
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="bg-[#3B82F6]/5 border border-[#3B82F6]/20 rounded-xl p-4">
        <p className="text-xs text-[#3B82F6] font-medium flex items-center gap-2 mb-1"><AlertTriangle className="h-3.5 w-3.5" /> Important</p>
        <p className="text-xs text-slate-400">The generated MQL5 code creates commented placeholders for each condition. You will need to fill in the actual MQL5 implementation for each condition in MetaEditor. This builder gives you the structure — you add the logic.</p>
      </div>
    </div>
  )
}

function StepRiskManagement({ form, setForm }: any) {
  return (
    <div className="space-y-6">
      <h3 className="text-base font-bold text-white">Risk Management & Exits</h3>

      {/* Stop Loss */}
      <div className="premium-card p-5 space-y-4">
        <p className="text-sm font-semibold text-white flex items-center gap-2"><Shield className="h-4 w-4 text-[#00E676]" /> Stop Loss</p>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="field-label">Stop Loss Type</label>
            <select value={form.stop_loss_type} onChange={e => setForm((f: any) => ({ ...f, stop_loss_type: e.target.value }))} className="field-input">
              <option value="pips">Fixed Pips</option>
              <option value="atr">ATR Multiple</option>
              <option value="fixed">Fixed Price Distance</option>
            </select>
          </div>
          <div>
            <label className="field-label">Value {form.stop_loss_type === 'pips' ? '(pips)' : form.stop_loss_type === 'atr' ? '(ATR multiplier)' : '(points)'}</label>
            <input type="number" value={form.stop_loss_value} onChange={e => setForm((f: any) => ({ ...f, stop_loss_value: parseFloat(e.target.value) || 0 }))} className="field-input" />
          </div>
        </div>
      </div>

      {/* Take Profit */}
      <div className="premium-card p-5 space-y-4">
        <p className="text-sm font-semibold text-white flex items-center gap-2"><TrendingUp className="h-4 w-4 text-[#3B82F6]" /> Take Profit</p>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="field-label">Take Profit Type</label>
            <select value={form.take_profit_type} onChange={e => setForm((f: any) => ({ ...f, take_profit_type: e.target.value }))} className="field-input">
              <option value="rr">Risk:Reward Ratio</option>
              <option value="pips">Fixed Pips</option>
              <option value="fixed">Fixed Price Distance</option>
            </select>
          </div>
          <div>
            <label className="field-label">Value {form.take_profit_type === 'rr' ? '(e.g. 2 = 1:2 R:R)' : '(pips)'}</label>
            <input type="number" value={form.take_profit_value} onChange={e => setForm((f: any) => ({ ...f, take_profit_value: parseFloat(e.target.value) || 0 }))} className="field-input" />
          </div>
        </div>
      </div>

      {/* Position Sizing */}
      <div className="premium-card p-5 space-y-4">
        <p className="text-sm font-semibold text-white flex items-center gap-2"><BarChart3 className="h-4 w-4 text-[#F59E0B]" /> Position Sizing</p>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="field-label">Lot Size Method</label>
            <select value={form.lot_type} onChange={e => setForm((f: any) => ({ ...f, lot_type: e.target.value }))} className="field-input">
              <option value="fixed">Fixed Lot Size</option>
              <option value="risk_pct">% of Balance Risk</option>
            </select>
          </div>
          <div>
            <label className="field-label">{form.lot_type === 'fixed' ? 'Lot Size' : 'Risk % per Trade'}</label>
            <input type="number" step="0.01" value={form.lot_value} onChange={e => setForm((f: any) => ({ ...f, lot_value: parseFloat(e.target.value) || 0 }))} className="field-input" />
          </div>
        </div>
      </div>

      {/* Limits */}
      <div className="premium-card p-5 space-y-4">
        <p className="text-sm font-semibold text-white flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-[#FF5252]" /> Safety Limits</p>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="field-label">Max Trades Per Day</label>
            <input type="number" value={form.max_trades_per_day} onChange={e => setForm((f: any) => ({ ...f, max_trades_per_day: parseInt(e.target.value) || 1 }))} className="field-input" />
          </div>
          <div>
            <label className="field-label">Max Daily Drawdown (%)</label>
            <input type="number" value={form.max_drawdown_pct} onChange={e => setForm((f: any) => ({ ...f, max_drawdown_pct: parseFloat(e.target.value) || 0 }))} className="field-input" />
          </div>
        </div>
      </div>
    </div>
  )
}

function StepFilters({ form, setForm }: any) {
  const toggleSession = (s: string) => setForm((f: any) => ({
    ...f, trade_sessions: f.trade_sessions.includes(s)
      ? f.trade_sessions.filter((x: string) => x !== s)
      : [...f.trade_sessions, s]
  }))

  return (
    <div className="space-y-6">
      <h3 className="text-base font-bold text-white">Filters & Conditions</h3>

      {/* Session filter */}
      <div className="premium-card p-5 space-y-3">
        <p className="text-sm font-semibold text-white flex items-center gap-2"><Clock className="h-4 w-4 text-[#3B82F6]" /> Trading Sessions</p>
        <p className="text-xs text-slate-500">Only trade during selected sessions. Leave all unchecked to trade 24/5.</p>
        <div className="grid grid-cols-2 gap-2">
          {SESSIONS.map(s => (
            <button key={s} onClick={() => toggleSession(s)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                form.trade_sessions.includes(s)
                  ? 'bg-[#3B82F6]/10 border-[#3B82F6]/40 text-[#3B82F6]'
                  : 'border-[#273449] text-slate-500 hover:border-slate-600'
              }`}>
              {form.trade_sessions.includes(s) ? <Check className="h-3.5 w-3.5" /> : <div className="h-3.5 w-3.5 rounded border border-current" />}
              {SESSION_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      {/* Trend filter */}
      <div className="premium-card p-5 space-y-3">
        <p className="text-sm font-semibold text-white flex items-center gap-2"><TrendingUp className="h-4 w-4 text-[#00E676]" /> Trend Filter</p>
        <div className="grid grid-cols-2 gap-2">
          {TREND_FILTERS.map(tf => (
            <button key={tf} onClick={() => setForm((f: any) => ({ ...f, trend_filter: tf }))}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all text-left ${
                form.trend_filter === tf
                  ? 'bg-[#00E676]/10 border-[#00E676]/40 text-[#00E676]'
                  : 'border-[#273449] text-slate-500 hover:border-slate-600'
              }`}>
              {form.trend_filter === tf ? <Check className="h-3.5 w-3.5" /> : <div className="h-3.5 w-3.5 rounded border border-current" />}
              {TREND_FILTER_LABELS[tf]}
            </button>
          ))}
        </div>
      </div>

      {/* News filter */}
      <div className="premium-card p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-white flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-[#F59E0B]" /> News Filter</p>
            <p className="text-xs text-slate-500 mt-1">Add a comment in code to pause trading 30min before/after high-impact news</p>
          </div>
          <button onClick={() => setForm((f: any) => ({ ...f, news_filter: !f.news_filter }))}
            className={`w-12 h-6 rounded-full transition-all relative ${form.news_filter ? 'bg-[#F59E0B]' : 'bg-[#273449]'}`}>
            <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${form.news_filter ? 'right-1' : 'left-1'}`} />
          </button>
        </div>
      </div>

      {/* ATR filter */}
      <div className="premium-card p-5 space-y-3">
        <p className="text-sm font-semibold text-white flex items-center gap-2"><BarChart3 className="h-4 w-4 text-[#8B5CF6]" /> Minimum ATR Volatility Filter</p>
        <p className="text-xs text-slate-500">Skip trades when ATR is below this value (0 = disabled)</p>
        <input type="number" step="0.0001" value={form.min_atr}
          onChange={e => setForm((f: any) => ({ ...f, min_atr: parseFloat(e.target.value) || 0 }))}
          placeholder="0 = disabled" className="field-input w-48" />
      </div>
    </div>
  )
}

function StepPreview({ form }: { form: typeof BLANK_BOT }) {
  const fakeBot = { ...form, id: 'preview', user_id: '', created_at: '', updated_at: '', likes: 0, copies: 0, published_at: null } as Autobot
  const code = generateMQL5(fakeBot)
  const [show, setShow] = useState(false)

  return (
    <div className="space-y-5">
      <h3 className="text-base font-bold text-white">Preview & Export</h3>

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Timeframe', value: form.timeframe, color: 'text-[#3B82F6]' },
          { label: 'Direction', value: form.direction === 'both' ? 'Buy & Sell' : form.direction === 'buy' ? 'Buy Only' : 'Sell Only', color: 'text-[#00E676]' },
          { label: 'Stop Loss', value: `${form.stop_loss_value} ${form.stop_loss_type === 'pips' ? 'pips' : form.stop_loss_type === 'atr' ? 'x ATR' : 'pts'}`, color: 'text-[#FF5252]' },
          { label: 'Take Profit', value: form.take_profit_type === 'rr' ? `1:${form.take_profit_value} R:R` : `${form.take_profit_value} pips`, color: 'text-[#00E676]' },
          { label: 'Lot Size', value: form.lot_type === 'fixed' ? `${form.lot_value} lots` : `${form.lot_value}% risk`, color: 'text-[#F59E0B]' },
          { label: 'Max Trades/Day', value: form.max_trades_per_day.toString(), color: 'text-white' },
          { label: 'Max Drawdown', value: `${form.max_drawdown_pct}%`, color: 'text-[#FF5252]' },
          { label: 'Entry Conditions', value: form.entry_conditions.length.toString(), color: 'text-[#8B5CF6]' },
        ].map(s => (
          <div key={s.label} className="bg-[#1A2332] border border-[#273449] rounded-xl p-3">
            <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-1">{s.label}</p>
            <p className={`text-sm font-bold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Symbols & sessions */}
      {(form.symbols.length > 0 || form.trade_sessions.length > 0) && (
        <div className="flex flex-wrap gap-4">
          {form.symbols.length > 0 && (
            <div>
              <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-1.5">Symbols</p>
              <div className="flex gap-1.5 flex-wrap">{form.symbols.map(s => <span key={s} className="text-xs px-2 py-0.5 rounded bg-[#3B82F6]/10 border border-[#3B82F6]/20 text-[#3B82F6]">{s}</span>)}</div>
            </div>
          )}
          {form.trade_sessions.length > 0 && (
            <div>
              <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-1.5">Sessions</p>
              <div className="flex gap-1.5 flex-wrap">{form.trade_sessions.map(s => <span key={s} className="text-xs px-2 py-0.5 rounded bg-[#3B82F6]/10 border border-[#3B82F6]/20 text-[#3B82F6]">{SESSION_LABELS[s]}</span>)}</div>
            </div>
          )}
        </div>
      )}

      {/* Code preview toggle */}
      <div>
        <button onClick={() => setShow(v => !v)} className="flex items-center gap-2 text-sm text-[#3B82F6] hover:text-[#3B82F6]/80 transition-colors">
          <FileCode2 className="h-4 w-4" />
          {show ? 'Hide' : 'Preview'} generated MQL5 code
          {show ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {show && (
          <div className="mt-3 relative">
            <pre className="bg-[#0A0F1A] border border-[#273449] rounded-xl p-4 text-xs text-[#00E676] overflow-auto max-h-[400px] font-mono leading-relaxed whitespace-pre">{code}</pre>
          </div>
        )}
      </div>

      <div className="bg-[#00E676]/5 border border-[#00E676]/20 rounded-xl p-4">
        <p className="text-xs text-[#00E676] font-medium mb-1">After saving:</p>
        <p className="text-xs text-slate-400">Click "Download MQL5" on your bot card to get the <code>.mq5</code> file. Open it in MetaEditor (inside MT5), fill in your indicator logic, compile, and drag onto a chart.</p>
      </div>
    </div>
  )
}

// ─── Bot Card (My Bots) ────────────────────────────────────────────────────────

function BotCard({ bot, isOwner, expanded, codeOpen, onToggle, onCode, onEdit, onDelete, onCopy, onDownload, copied, deleteConfirm, onDeleteConfirm, onDeleteCancel }: {
  bot: Autobot; isOwner: boolean; expanded: boolean; codeOpen: boolean
  onToggle(): void; onCode(): void; onEdit(): void; onDelete(): void
  onCopy(): void; onDownload(): void; copied: boolean
  deleteConfirm: boolean; onDeleteConfirm(): void; onDeleteCancel(): void
}) {
  const code = generateMQL5(bot)
  return (
    <div className="premium-card overflow-hidden">
      <div className="flex items-center gap-4 p-5 cursor-pointer" onClick={onToggle}>
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00E676]/20 to-[#00E676]/5 border border-[#00E676]/20 flex items-center justify-center shrink-0">
          <Bot className="h-5 w-5 text-[#00E676]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-white font-semibold">{bot.name}</h3>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#273449] text-slate-400">v{bot.version}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#3B82F6]/10 text-[#3B82F6]">{bot.timeframe}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#273449] text-slate-400">{bot.direction === 'both' ? 'B&S' : bot.direction.toUpperCase()}</span>

          </div>
          {bot.description && <p className="text-slate-500 text-xs mt-0.5 truncate">{bot.description}</p>}
        </div>
        <div className="flex items-center gap-2 shrink-0" onClick={e => e.stopPropagation()}>
          <button onClick={onCode} className={`p-2 rounded-lg text-xs transition-colors ${codeOpen ? 'text-[#00E676] bg-[#00E676]/10' : 'text-slate-500 hover:text-white hover:bg-white/5'}`} title="View code">
            <Code2 className="h-4 w-4" />
          </button>
          <button onClick={onCopy} className="p-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors" title="Copy code">
            {copied ? <Check className="h-4 w-4 text-[#00E676]" /> : <Copy className="h-4 w-4" />}
          </button>
          <button onClick={onDownload} className="p-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors" title="Download .mq5">
            <Download className="h-4 w-4" />
          </button>

          <button onClick={onEdit} className="p-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors">
            <Pencil className="h-4 w-4" />
          </button>
          <button onClick={onDelete} className="p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors">
            <Trash2 className="h-4 w-4" />
          </button>
          {expanded ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
        </div>
      </div>

      {/* Code view */}
      {codeOpen && (
        <div className="border-t border-[#273449] p-4">
          <pre className="bg-[#0A0F1A] border border-[#273449] rounded-xl p-4 text-xs text-[#00E676] overflow-auto max-h-[400px] font-mono leading-relaxed whitespace-pre">{code}</pre>
        </div>
      )}

      {/* Expanded details */}
      {expanded && (
        <div className="border-t border-[#273449] p-5 space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Stop Loss', value: `${bot.stop_loss_value} ${bot.stop_loss_type}` },
              { label: 'Take Profit', value: bot.take_profit_type === 'rr' ? `1:${bot.take_profit_value} R:R` : `${bot.take_profit_value} pips` },
              { label: 'Lot Size', value: bot.lot_type === 'fixed' ? `${bot.lot_value} lots` : `${bot.lot_value}% risk` },
              { label: 'Max/Day', value: `${bot.max_trades_per_day} trades` },
            ].map(s => (
              <div key={s.label} className="bg-[#1A2332] rounded-lg p-3">
                <p className="text-[10px] text-slate-600">{s.label}</p>
                <p className="text-sm font-semibold text-white mt-0.5">{s.value}</p>
              </div>
            ))}
          </div>
          {bot.entry_conditions?.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Entry Conditions</p>
              <div className="space-y-1.5">
                {bot.entry_conditions.map((c, i) => (
                  <div key={c.id} className="flex items-center gap-2 text-xs text-slate-300 bg-[#1A2332] rounded-lg px-3 py-2">
                    <Zap className="h-3 w-3 text-[#F59E0B] shrink-0" />
                    {c.description || `${c.indicator} ${c.operator} ${c.value}`}
                  </div>
                ))}
              </div>
            </div>
          )}
          {bot.tags.length > 0 && (
            <div className="flex gap-1.5 flex-wrap">
              {bot.tags.map(t => <span key={t} className="text-xs px-2 py-0.5 rounded bg-[#273449] text-slate-400">#{t}</span>)}
            </div>
          )}
        </div>
      )}

      {/* Delete confirm */}
      {deleteConfirm && (
        <div className="border-t border-red-500/20 bg-red-500/5 px-5 py-4 flex items-center justify-between">
          <p className="text-sm text-red-400">Delete "{bot.name}"? This cannot be undone.</p>
          <div className="flex gap-2">
            <button onClick={onDeleteCancel} className="px-3 py-1.5 rounded-lg text-xs text-slate-400 bg-white/5 hover:text-white transition-colors">Cancel</button>
            <button onClick={onDeleteConfirm} className="px-3 py-1.5 rounded-lg text-xs text-white bg-red-600 hover:bg-red-700 transition-colors">Delete</button>
          </div>
        </div>
      )}
    </div>
  )
}
