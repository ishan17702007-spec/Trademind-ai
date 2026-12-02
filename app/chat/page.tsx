'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { supabase } from '@/lib/supabase/client'
import { AppShell } from '@/components/app-shell'
import { Trade } from '@/lib/types/trading'
import { generateChatResponse } from '@/lib/ai/chat-responder'
import { buildTradingContext } from '@/lib/ai/context-builder'
import {
  Send, Bot, User, Loader2, Sparkles, RefreshCw, Copy, Check,
  Brain, TrendingUp, AlertTriangle, Target, BarChart3, Clock, Zap,
} from 'lucide-react'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

const SUGGESTED_QUESTIONS = [
  { icon: AlertTriangle, text: 'Why am I losing money?',                color: 'text-[#FF5252]' },
  { icon: TrendingUp,   text: 'What is my best trading day?',           color: 'text-[#00E676]' },
  { icon: Target,       text: 'How can I improve my win rate?',         color: 'text-[#3B82F6]' },
  { icon: Brain,        text: 'What is my biggest mistake?',            color: 'text-[#8B5CF6]' },
  { icon: BarChart3,    text: 'Which symbol performs best?',            color: 'text-[#F59E0B]' },
  { icon: AlertTriangle,text: 'What is causing my drawdown?',           color: 'text-[#FF5252]' },
  { icon: TrendingUp,   text: 'Compare my best and worst months',       color: 'text-[#00E676]' },
  { icon: Target,       text: 'What should I focus on next week?',      color: 'text-[#3B82F6]' },
  { icon: Brain,        text: 'Analyze my risk management',             color: 'text-[#8B5CF6]' },
  { icon: BarChart3,    text: 'What happens after 3 consecutive losses?',color: 'text-[#F59E0B]' },
  { icon: Clock,        text: 'What is my best trading session?',       color: 'text-[#00E676]' },
  { icon: Zap,          text: 'How can I improve my profit factor?',    color: 'text-[#3B82F6]' },
]

function MessageContent({ content }: { content: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const renderContent = (text: string) => {
    const lines = text.split('\n')
    const elements: React.ReactNode[] = []
    let listItems: string[] = []

    const flushList = (key: string) => {
      if (!listItems.length) return
      elements.push(
        <ul key={key} className="my-2 space-y-1">
          {listItems.map((item, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#00E676] shrink-0" />
              <span dangerouslySetInnerHTML={{ __html: inlineBold(item.replace(/^[-*•\d.]\s*/, '')) }} />
            </li>
          ))}
        </ul>
      )
      listItems = []
    }

    const inlineBold = (s: string) =>
      s.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white font-semibold">$1</strong>')

    lines.forEach((line, i) => {
      const isList = /^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)
      if (isList) { listItems.push(line); return }
      flushList(`list-${i}`)

      if (line.startsWith('## ')) {
        elements.push(<h3 key={i} className="text-sm font-bold text-white mt-4 mb-2 first:mt-0 border-b border-[#273449] pb-1">{line.slice(3)}</h3>)
      } else if (line.startsWith('# ')) {
        elements.push(<h2 key={i} className="text-base font-bold text-white mt-3 mb-1">{line.slice(2)}</h2>)
      } else if (line.trim() === '') {
        elements.push(<div key={i} className="h-1.5" />)
      } else {
        elements.push(
          <p key={i} className="text-sm text-slate-200 leading-relaxed"
            dangerouslySetInnerHTML={{ __html: inlineBold(line) }} />
        )
      }
    })
    flushList('list-end')
    return elements
  }

  return (
    <div className="relative group">
      <div>{renderContent(content)}</div>
      <button
        onClick={handleCopy}
        className="absolute top-0 right-0 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-500 hover:text-white"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-[#00E676]" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  )
}

function getFollowUpSuggestions(lastQuestion: string): string[] {
  const q = lastQuestion.toLowerCase()
  if (/los|losing/.test(q)) return ['What is my biggest mistake?', 'Analyze my risk management', 'What should I focus on next week?']
  if (/win.?rate/.test(q)) return ['What are my best setups?', 'Which day has the highest win rate?', 'Which symbol performs best?']
  if (/symbol|pair/.test(q)) return ['What is my best trading session?', 'Compare my best and worst months', 'Analyze my risk management']
  if (/day|week|month/.test(q)) return ['What time of day do I perform best?', 'What is my best trading session?', 'What should I focus on next week?']
  if (/risk|position/.test(q)) return ['What is causing my drawdown?', 'Analyze my consecutive losses', 'What is my profit factor?']
  return ['What is my biggest mistake?', 'How is my risk management?', 'What should I focus on this week?']
}

export default function ChatPage() {
  const { user } = useAuth()
  const { selectedAccount, dateRange, accounts, refreshKey } = useFilters()
  const [trades, setTrades] = useState<Trade[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [dataLoading, setDataLoading] = useState(true)
  const [thinking, setThinking] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(true)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (user) loadTrades() }, [user, selectedAccount, dateRange])
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, thinking])

  const loadTrades = async () => {
    setDataLoading(true)
    let q = supabase
      .from('trades').select('*, account:accounts(*)')
      .eq('user_id', user!.id)
      .gte('open_time', dateRange.start.toISOString())
      .lte('open_time', dateRange.end.toISOString())
      .order('open_time', { ascending: false })
    if (selectedAccount !== 'all') q = q.eq('account_id', selectedAccount)
    const { data } = await q
    setTrades((data as Trade[]) || [])
    setDataLoading(false)
  }

  const getAccountName = () => {
    if (selectedAccount === 'all') return 'All Accounts'
    return accounts.find(a => a.id === selectedAccount)?.name || 'Selected Account'
  }

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || thinking) return

    const userMsg: Message = { id: crypto.randomUUID(), role: 'user', content: text.trim(), timestamp: new Date() }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    setThinking(true)
    setShowSuggestions(false)

    let response = ''

    try {
      const tradingContext = buildTradingContext({
        trades,
        accountName: getAccountName(),
        dateRangeLabel: dateRange.label,
      })

      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/ai-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({
          messages: [...messages, { role: 'user', content: text.trim() }].map(m => ({ role: m.role, content: m.content })),
          tradingContext,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        response = data.response || data.error || ''
      } else {
        const data = await res.json().catch(() => ({}))
        response = data.error || ''
      }

      // If the edge function returned an error (e.g. no API key), fall back to local analysis
      if (!response) {
        response = generateChatResponse(text.trim(), {
          trades,
          accountName: getAccountName(),
          dateRangeLabel: dateRange.label,
        })
      }
    } catch {
      // Network or fetch failure — fall back to local rule-based analysis
      response = generateChatResponse(text.trim(), {
        trades,
        accountName: getAccountName(),
        dateRangeLabel: dateRange.label,
      })
    }

    setMessages(prev => [...prev, {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: response,
      timestamp: new Date(),
    }])
    setThinking(false)
    inputRef.current?.focus()
  }, [thinking, trades, selectedAccount, dateRange, accounts, messages])

  const handleSubmit = (e: React.FormEvent) => { e.preventDefault(); sendMessage(input) }
  const clearChat = () => { setMessages([]); setShowSuggestions(true) }
  const isEmpty = messages.length === 0

  return (
    <AppShell>
      <div className="flex h-[calc(100vh-64px)]">
        {/* Main chat */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#273449] bg-[#0B0F19]/60 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00E676]/20 to-[#00E676]/5 border border-[#00E676]/30 flex items-center justify-center">
                  <Brain className="h-5 w-5 text-[#00E676]" />
                </div>
                <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#00E676] border-2 border-[#0B0F19]" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-white">TradeMind AI</h1>
                <p className="text-[11px] text-slate-500">
                  {dataLoading
                    ? 'Loading data...'
                    : `Analyzing ${trades.length} trades . ${getAccountName()} . ${dateRange.label}`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[#00E676] bg-[#00E676]/10 border border-[#00E676]/20 px-2.5 py-1 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00E676] animate-pulse" />
                Live Data Analysis
              </span>
              {messages.length > 0 && (
                <button onClick={clearChat} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-slate-500 hover:text-white hover:bg-white/5 transition-all">
                  <RefreshCw className="h-3.5 w-3.5" /> Clear
                </button>
              )}
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto scrollbar-thin px-4 py-6">
            {isEmpty ? (
              <WelcomeScreen
                tradeCount={trades.length}
                accountName={getAccountName()}
                dateRangeLabel={dateRange.label}
                onQuestion={sendMessage}
              />
            ) : (
              <div className="max-w-3xl mx-auto space-y-6">
                {messages.map(msg => (
                  <div key={msg.id} className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                    <div className={`shrink-0 w-8 h-8 rounded-xl flex items-center justify-center ${
                      msg.role === 'user'
                        ? 'bg-[#3B82F6]/20 border border-[#3B82F6]/30'
                        : 'bg-[#00E676]/10 border border-[#00E676]/20'
                    }`}>
                      {msg.role === 'user'
                        ? <User className="h-4 w-4 text-[#3B82F6]" />
                        : <Sparkles className="h-4 w-4 text-[#00E676]" />}
                    </div>
                    <div className={`flex-1 max-w-[88%] rounded-2xl px-4 py-3 ${
                      msg.role === 'user'
                        ? 'bg-[#3B82F6]/15 border border-[#3B82F6]/20 rounded-tr-sm'
                        : 'bg-[#161F2E] border border-[#273449] rounded-tl-sm'
                    }`}>
                      {msg.role === 'user'
                        ? <p className="text-sm text-white">{msg.content}</p>
                        : <MessageContent content={msg.content} />}
                      <p className="text-[10px] text-slate-600 mt-2">
                        {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                ))}

                {thinking && (
                  <div className="flex items-start gap-3">
                    <div className="shrink-0 w-8 h-8 rounded-xl bg-[#00E676]/10 border border-[#00E676]/20 flex items-center justify-center">
                      <Sparkles className="h-4 w-4 text-[#00E676] animate-pulse" />
                    </div>
                    <div className="bg-[#161F2E] border border-[#273449] rounded-2xl rounded-tl-sm px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00E676]" />
                        <span className="text-xs text-slate-400">Crunching your trade data...</span>
                      </div>
                      <div className="flex gap-1 mt-2">
                        {['-0.3s', '-0.15s', '0s'].map((d, i) => (
                          <span key={i} className={`w-1.5 h-1.5 rounded-full bg-[#00E676]/60 animate-bounce`} style={{ animationDelay: d }} />
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {!thinking && messages.length > 0 && messages[messages.length - 1].role === 'assistant' && (
                  <div className="pl-11">
                    <p className="text-[10px] text-slate-600 mb-2">Continue exploring:</p>
                    <div className="flex flex-wrap gap-2">
                      {getFollowUpSuggestions(messages[messages.length - 2]?.content || '').map((q, i) => (
                        <button key={i} onClick={() => sendMessage(q)}
                          className="text-xs px-3 py-1.5 rounded-full bg-[#161F2E] border border-[#273449] text-slate-400 hover:text-white hover:border-[#00E676]/30 hover:bg-[#00E676]/5 transition-all">
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input */}
          <div className="border-t border-[#273449] px-4 py-4 bg-[#0B0F19]/80 backdrop-blur-sm">
            {isEmpty && showSuggestions && (
              <div className="max-w-3xl mx-auto mb-3 flex flex-wrap gap-2">
                {SUGGESTED_QUESTIONS.slice(0, 6).map((q, i) => {
                  const Icon = q.icon
                  return (
                    <button key={i} onClick={() => sendMessage(q.text)} disabled={thinking || dataLoading}
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-[#161F2E] border border-[#273449] text-slate-400 hover:text-white hover:border-[#273449]/80 hover:bg-[#1E293B] transition-all disabled:opacity-50">
                      <Icon className={`h-3 w-3 ${q.color}`} />
                      {q.text}
                    </button>
                  )
                })}
              </div>
            )}
            <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
              <div className="relative flex items-center gap-3">
                <div className="flex-1 relative">
                  <input
                    ref={inputRef}
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    placeholder={
                      dataLoading ? 'Loading trading data...' :
                      trades.length === 0 ? 'Import trades first to enable AI analysis...' :
                      'Ask anything about your trading performance...'
                    }
                    disabled={thinking || dataLoading}
                    className="w-full h-12 pl-4 pr-4 rounded-xl bg-[#161F2E] border border-[#273449] text-white placeholder:text-slate-600 focus:outline-none focus:border-[#00E676]/40 focus:ring-1 focus:ring-[#00E676]/10 transition-all text-sm disabled:opacity-50"
                  />
                </div>
                <button
                  type="submit"
                  disabled={thinking || !input.trim() || dataLoading}
                  className="h-12 w-12 rounded-xl bg-gradient-to-br from-[#00E676] to-[#00C853] text-[#0B0F19] flex items-center justify-center hover:opacity-90 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-[#00E676]/10"
                >
                  {thinking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-center text-[10px] text-slate-700 mt-2">
                Powered by OpenAI using your actual imported trading data
              </p>
            </form>
          </div>
        </div>

        {/* Right panel */}
        <div className="hidden xl:flex w-72 border-l border-[#273449] flex-col bg-[#0B0F19]">
          <div className="p-4 border-b border-[#273449]">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Quick Stats</h3>
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-3">
            <QuickStatsPanel trades={trades} />
          </div>
          <div className="p-4 border-t border-[#273449]">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">All Questions</h3>
            <div className="space-y-1">
              {SUGGESTED_QUESTIONS.map((q, i) => {
                const Icon = q.icon
                return (
                  <button key={i} onClick={() => sendMessage(q.text)} disabled={thinking || dataLoading}
                    className="w-full flex items-center gap-2 text-left text-xs px-2.5 py-2 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-all disabled:opacity-50">
                    <Icon className={`h-3 w-3 shrink-0 ${q.color}`} />
                    {q.text}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  )
}

function WelcomeScreen({ tradeCount, accountName, dateRangeLabel, onQuestion }: {
  tradeCount: number; accountName: string; dateRangeLabel: string; onQuestion: (q: string) => void
}) {
  if (tradeCount === 0) {
    return (
      <div className="max-w-2xl mx-auto text-center py-16">
        <div className="relative inline-flex items-center justify-center mb-8">
          <div className="absolute w-28 h-28 bg-[#00E676]/10 rounded-full animate-pulse blur-xl" />
          <div className="relative w-20 h-20 rounded-2xl bg-gradient-to-br from-[#00E676]/20 to-[#00E676]/5 border border-[#00E676]/30 flex items-center justify-center">
            <Brain className="h-10 w-10 text-[#00E676]" />
          </div>
        </div>
        <h2 className="text-2xl font-bold text-white mb-3">No trades to analyze</h2>
        <p className="text-slate-400 text-sm max-w-sm mx-auto mb-6">
          Import your trading history first. The AI needs real data to give you personalized insights.
        </p>
        <a href="/import" className="inline-flex items-center gap-2 bg-[#00E676] hover:bg-[#00E676]/90 text-[#0B0F19] px-6 py-3 rounded-xl font-semibold text-sm transition-all">
          Import Trades
        </a>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto py-8">
      <div className="text-center mb-10">
        <div className="relative inline-flex items-center justify-center mb-6">
          <div className="absolute w-24 h-24 bg-[#00E676]/10 rounded-full animate-pulse blur-xl" />
          <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-[#00E676]/20 to-[#00E676]/5 border border-[#00E676]/30 flex items-center justify-center">
            <Sparkles className="h-8 w-8 text-[#00E676]" />
          </div>
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">Your AI Trading Coach</h2>
        <p className="text-slate-400 text-sm">
          Analyzing <span className="text-white font-medium">{tradeCount} trades</span> from{' '}
          <span className="text-white font-medium">{accountName}</span> · {dateRangeLabel}
        </p>
        <p className="text-[11px] text-[#00E676]/70 mt-1">Powered by OpenAI — all analysis uses your real trading data</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {SUGGESTED_QUESTIONS.map((q, i) => {
          const Icon = q.icon
          return (
            <button key={i} onClick={() => onQuestion(q.text)}
              className="flex items-start gap-3 p-4 rounded-xl bg-[#161F2E] border border-[#273449] hover:border-[#273449]/80 hover:bg-[#1E293B] text-left transition-all group">
              <div className="p-1.5 rounded-lg bg-white/5 group-hover:bg-white/10 transition-colors shrink-0">
                <Icon className={`h-3.5 w-3.5 ${q.color}`} />
              </div>
              <span className="text-xs text-slate-400 group-hover:text-white transition-colors leading-relaxed">{q.text}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function QuickStatsPanel({ trades }: { trades: Trade[] }) {
  if (!trades.length) return <p className="text-xs text-slate-600 text-center py-4">No data available</p>
  const winners = trades.filter(t => t.profit > 0)
  const losers = trades.filter(t => t.profit < 0)
  const netProfit = trades.reduce((s, t) => s + t.profit, 0)
  const grossProfit = winners.reduce((s, t) => s + t.profit, 0)
  const grossLoss = Math.abs(losers.reduce((s, t) => s + t.profit, 0))
  const winRate = (winners.length / trades.length) * 100
  const pf = grossLoss > 0 ? grossProfit / grossLoss : Infinity
  const avgW = winners.length ? grossProfit / winners.length : 0
  const avgL = losers.length ? grossLoss / losers.length : 0

  const stats = [
    { label: 'Net P&L',       value: `$${netProfit.toFixed(0)}`, color: netProfit >= 0 ? 'text-[#00E676]' : 'text-[#FF5252]' },
    { label: 'Win Rate',      value: `${winRate.toFixed(1)}%`,   color: winRate >= 50 ? 'text-[#00E676]' : 'text-[#FF5252]' },
    { label: 'Profit Factor', value: pf === Infinity ? '∞' : pf.toFixed(2), color: pf >= 1 ? 'text-[#00E676]' : 'text-[#FF5252]' },
    { label: 'Total Trades',  value: trades.length.toString(),   color: 'text-white' },
    { label: 'Avg Winner',    value: `$${avgW.toFixed(2)}`,      color: 'text-[#00E676]' },
    { label: 'Avg Loser',     value: `-$${avgL.toFixed(2)}`,     color: 'text-[#FF5252]' },
    { label: 'Winners',       value: winners.length.toString(),  color: 'text-[#00E676]' },
    { label: 'Losers',        value: losers.length.toString(),   color: 'text-[#FF5252]' },
  ]

  return (
    <>
      {stats.map((s, i) => (
        <div key={i} className="flex items-center justify-between py-2 border-b border-[#273449]/50 last:border-0">
          <span className="text-xs text-slate-500">{s.label}</span>
          <span className={`text-sm font-semibold ${s.color}`}>{s.value}</span>
        </div>
      ))}
    </>
  )
}
