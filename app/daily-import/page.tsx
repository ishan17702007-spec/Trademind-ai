'use client'

import { useState, useCallback } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { supabase } from '@/lib/supabase/client'
import { parseCSV } from '@/lib/csv/parser'
import { AppShell } from '@/components/app-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Upload,
  FileSpreadsheet,
  CheckCircle,
  AlertCircle,
  Loader2,
  FilePlus,
  TrendingUp,
  TrendingDown,
  Target,
  AlertTriangle,
  Calendar,
  BarChart3,
  RefreshCw,
} from 'lucide-react'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { DailyReport } from '@/lib/types/trading'

interface ParsedTrade {
  symbol: string
  direction: 'BUY' | 'SELL'
  entry_price: number
  exit_price: number | null
  profit: number
  lot_size: number
  open_time: string
  close_time: string | null
  duration_minutes: number
  commission: number
}

interface ImportResult {
  success: boolean
  tradesUploaded: number
  tradesAdded: number
  duplicatesSkipped: number
  errors: string[]
  accountName: string
  dailyReport?: DailyReport | null
}

export default function DailyImportPage() {
  const { user } = useAuth()
  const { accounts, selectedAccount, setSelectedAccount, triggerRefresh, refreshAccounts } = useFilters()
  const [file, setFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [dragOver, setDragOver] = useState(false)

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)

    const files = e.dataTransfer.files
    if (files.length > 0) {
      const droppedFile = files[0]
      if (droppedFile.name.endsWith('.csv')) {
        setFile(droppedFile)
        setResult(null)
      } else {
        toast.error('Please upload a CSV file')
      }
    }
  }, [])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0]
      setFile(selectedFile)
      setResult(null)
    }
  }

  const checkDuplicate = async (trade: ParsedTrade, accountId: string, userId: string): Promise<boolean> => {
    const openTime = new Date(trade.open_time)
    const timeBuffer = 60000 // 1 minute buffer

    const { data, error } = await supabase
      .from('trades')
      .select('id')
      .eq('user_id', userId)
      .eq('account_id', accountId)
      .eq('symbol', trade.symbol)
      .eq('direction', trade.direction)
      .eq('entry_price', trade.entry_price)
      .eq('profit', trade.profit)
      .gte('open_time', new Date(openTime.getTime() - timeBuffer).toISOString())
      .lte('open_time', new Date(openTime.getTime() + timeBuffer).toISOString())
      .limit(1)

    if (error) {
      console.error('Duplicate check error:', error)
      return false
    }

    return data && data.length > 0
  }

  const generateDailyReport = async (
    userId: string,
    accountId: string,
    trades: ParsedTrade[],
    reportDate: Date
  ): Promise<DailyReport> => {
    const winners = trades.filter(t => t.profit > 0)
    const losers = trades.filter(t => t.profit < 0)
    const netPnL = trades.reduce((sum, t) => sum + t.profit, 0)
    const grossProfit = winners.reduce((sum, t) => sum + t.profit, 0)
    const grossLoss = Math.abs(losers.reduce((sum, t) => sum + t.profit, 0))
    const winRate = trades.length > 0 ? (winners.length / trades.length) * 100 : 0
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 999 : 0
    const avgWinner = winners.length > 0 ? grossProfit / winners.length : 0
    const avgLoser = losers.length > 0 ? grossLoss / losers.length : 0
    const largestWinner = winners.length > 0 ? Math.max(...winners.map(t => t.profit)) : 0
    const largestLoser = losers.length > 0 ? Math.abs(Math.min(...losers.map(t => t.profit))) : 0

    // AI-generated strengths
    const strengths: string[] = []
    if (winRate >= 60) strengths.push('Strong trade selection with above-average win rate')
    if (profitFactor >= 2) strengths.push('Excellent risk-reward management')
    if (trades.length <= 5 && netPnL > 0) strengths.push('Quality over quantity approach paying off')
    if (avgWinner > Math.abs(avgLoser) * 1.5) strengths.push('Winners significantly larger than losers')
    if (trades.length > 0) strengths.push('Maintained trading discipline')

    // AI-generated mistakes
    const mistakes: string[] = []
    if (winRate < 40) mistakes.push('Low win rate indicates entry timing issues')
    if (profitFactor < 1) mistakes.push('Risk-reward ratio needs improvement')
    if (trades.length > 10) mistakes.push('Potential overtrading - too many trades today')
    if (avgLoser > avgWinner) mistakes.push('Losers larger than winners - cut losses faster')
    if (largestLoser > largestWinner) mistakes.push('Largest loss exceeds largest win')

    // Tomorrow's focus
    const tomorrowFocus: string[] = []
    if (winRate < 50) tomorrowFocus.push('Focus on higher quality setups only')
    if (trades.length > 8) tomorrowFocus.push('Reduce trade frequency - max 5 quality trades')
    if (avgLoser > avgWinner * 0.8) tomorrowFocus.push('Tighten stop losses')
    if (mistakes.length === 0 && strengths.length > 2) tomorrowFocus.push('Continue current approach')
    if (netPnL > 0) tomorrowFocus.push('Build on today\'s positive momentum')
    tomorrowFocus.push('Document lessons learned')

    // Calculate grade
    let grade = 'C'
    const score = (winRate * 0.3) + (Math.min(profitFactor, 3) * 10) + (netPnL > 0 ? 30 : 0)
    if (score >= 70) grade = 'A'
    else if (score >= 55) grade = 'B'
    else if (score >= 40) grade = 'C'
    else if (score >= 25) grade = 'D'
    else grade = 'F'

    const reportData = {
      user_id: userId,
      account_id: accountId,
      report_date: format(reportDate, 'yyyy-MM-dd'),
      total_trades: trades.length,
      net_pnl: netPnL,
      win_rate: winRate,
      profit_factor: profitFactor,
      winners: winners.length,
      losers: losers.length,
      gross_profit: grossProfit,
      gross_loss: grossLoss,
      avg_winner: avgWinner,
      avg_loser: avgLoser,
      largest_winner: largestWinner,
      largest_loser: largestLoser,
      strengths,
      mistakes,
      tomorrow_focus: tomorrowFocus,
      overall_grade: grade,
    }

    const { data, error } = await supabase
      .from('daily_reports')
      .upsert(reportData, { onConflict: 'user_id,account_id,report_date' })
      .select()
      .single()

    if (error) {
      console.error('Error saving daily report:', error)
      return reportData as DailyReport
    }

    return data as DailyReport
  }

  const handleImport = async () => {
    if (!file || !user || !selectedAccount || selectedAccount === 'all') return

    setImporting(true)
    setResult(null)

    try {
      const { trades, errors: parseErrors } = await parseCSV(file)

      if (trades.length === 0) {
        setResult({
          success: false,
          tradesUploaded: 0,
          tradesAdded: 0,
          duplicatesSkipped: 0,
          errors: parseErrors.length > 0 ? parseErrors : ['No valid trades found in CSV file'],
          accountName: accounts.find(a => a.id === selectedAccount)?.name || 'Unknown'
        })
        setImporting(false)
        return
      }

      const account = accounts.find(a => a.id === selectedAccount)
      let tradesAdded = 0
      let duplicatesSkipped = 0
      const insertErrors: string[] = []

      // Create import history record
      const { data: importRecord } = await supabase
        .from('import_history')
        .insert({
          user_id: user.id,
          account_id: selectedAccount,
          file_name: file.name,
          trades_uploaded: trades.length,
          status: 'pending'
        })
        .select()
        .single()

      for (const trade of trades) {
        const isDuplicate = await checkDuplicate(trade, selectedAccount, user.id)

        if (isDuplicate) {
          duplicatesSkipped++
        } else {
          const { error: insertError } = await supabase
            .from('trades')
            .insert({
              user_id: user.id,
              account_id: selectedAccount,
              symbol: trade.symbol,
              direction: trade.direction,
              entry_price: trade.entry_price,
              exit_price: trade.exit_price,
              profit: trade.profit,
              lot_size: trade.lot_size,
              open_time: trade.open_time,
              close_time: trade.close_time,
              duration_minutes: trade.duration_minutes,
              commission: trade.commission
            })

          if (insertError) {
            insertErrors.push(`Insert error: ${insertError.message}`)
          } else {
            tradesAdded++
          }
        }
      }

      // Generate daily report
      const reportDate = new Date()
      const dailyReport = await generateDailyReport(user.id, selectedAccount, trades, reportDate)

      // Update import history
      if (importRecord) {
        await supabase
          .from('import_history')
          .update({
            trades_added: tradesAdded,
            duplicates_skipped: duplicatesSkipped,
            status: tradesAdded > 0 ? 'success' : 'partial',
          })
          .eq('id', importRecord.id)
      }

      // Trigger global refresh
      triggerRefresh()
      await refreshAccounts()

      const success = tradesAdded > 0
      setResult({
        success,
        tradesUploaded: trades.length,
        tradesAdded,
        duplicatesSkipped,
        errors: [...parseErrors, ...insertErrors],
        accountName: account?.name || 'Unknown',
        dailyReport
      })

      if (success) {
        toast.success(`Successfully imported ${tradesAdded} trades to ${account?.name}`)
        setFile(null)
      } else {
        toast.error('All trades were duplicates or failed to import')
      }
    } catch (error) {
      console.error('Import error:', error)
      toast.error('An error occurred during import')
      setResult({
        success: false,
        tradesUploaded: 0,
        tradesAdded: 0,
        duplicatesSkipped: 0,
        errors: ['An unexpected error occurred during import'],
        accountName: accounts.find(a => a.id === selectedAccount)?.name || 'Unknown'
      })
    } finally {
      setImporting(false)
    }
  }

  return (
    <AppShell>
      <div className="p-4 md:p-8">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Header */}
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-3">
              <FilePlus className="h-7 w-7 text-emerald-500" />
              Daily Trade Import
            </h1>
            <p className="text-slate-400 mt-1">Quickly add today's trades to an existing account</p>
          </div>

          {/* Account Selection */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white">Select Destination Account</CardTitle>
              <CardDescription className="text-slate-400">
                Trades will be added to the selected account only
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Select value={selectedAccount} onValueChange={setSelectedAccount}>
                <SelectTrigger className="bg-slate-700/50 border-slate-600 text-white">
                  <SelectValue placeholder="Select an account" />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-slate-700">
                  {accounts.map((account) => (
                    <SelectItem
                      key={account.id}
                      value={account.id}
                      className="text-white hover:bg-slate-700 focus:bg-slate-700"
                    >
                      <div className="flex items-center gap-2">
                        <span>{account.name}</span>
                        <span className="text-slate-400 text-xs">({account.broker})</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedAccount === 'all' && (
                <p className="text-amber-400 text-sm mt-2 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  Please select a specific account for daily import
                </p>
              )}
            </CardContent>
          </Card>

          {/* File Upload */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white">Upload Today's Trades</CardTitle>
              <CardDescription className="text-slate-400">
                Upload a CSV file containing today's trades
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div
                className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
                  dragOver
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-slate-600 bg-slate-700/30 hover:border-slate-500'
                }`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
              >
                <div className="flex flex-col items-center gap-4">
                  <div className="bg-emerald-500/10 p-4 rounded-full">
                    <Upload className="h-8 w-8 text-emerald-500" />
                  </div>
                  <div>
                    <p className="text-white font-medium">
                      Drag and drop your CSV file here
                    </p>
                    <p className="text-slate-400 text-sm mt-1">
                      or click to browse
                    </p>
                  </div>
                  <Input
                    type="file"
                    accept=".csv"
                    onChange={handleFileChange}
                    className="hidden"
                    id="daily-file-upload"
                  />
                  <Button
                    variant="outline"
                    className="border-slate-600 text-white hover:bg-slate-700"
                    onClick={() => document.getElementById('daily-file-upload')?.click()}
                  >
                    <FileSpreadsheet className="h-4 w-4 mr-2" />
                    Select File
                  </Button>
                </div>
              </div>

              {file && (
                <div className="bg-slate-700/50 rounded-lg p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <FileSpreadsheet className="h-5 w-5 text-emerald-500" />
                    <div>
                      <p className="text-white font-medium">{file.name}</p>
                      <p className="text-slate-400 text-sm">
                        {(file.size / 1024).toFixed(2)} KB
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-slate-400 hover:text-white"
                    onClick={() => { setFile(null); setResult(null) }}
                  >
                    Remove
                  </Button>
                </div>
              )}

              <Button
                onClick={handleImport}
                disabled={!file || importing || !selectedAccount || selectedAccount === 'all'}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {importing ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Importing...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Import Today's Trades
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* Import Result */}
          {result && (
            <Card className={`bg-slate-800/50 border ${result.success ? 'border-emerald-500/50' : 'border-red-500/50'}`}>
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  {result.success ? (
                    <CheckCircle className="h-5 w-5 text-emerald-500" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-red-500" />
                  )}
                  Import {result.success ? 'Successful' : 'Result'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-slate-700/30 rounded-lg p-4 text-center">
                    <p className="text-2xl font-bold text-white">{result.tradesUploaded}</p>
                    <p className="text-slate-400 text-sm">Uploaded</p>
                  </div>
                  <div className="bg-emerald-500/10 rounded-lg p-4 text-center">
                    <p className="text-2xl font-bold text-emerald-400">{result.tradesAdded}</p>
                    <p className="text-slate-400 text-sm">Added</p>
                  </div>
                  <div className="bg-amber-500/10 rounded-lg p-4 text-center">
                    <p className="text-2xl font-bold text-amber-400">{result.duplicatesSkipped}</p>
                    <p className="text-slate-400 text-sm">Duplicates</p>
                  </div>
                </div>

                {result.errors.length > 0 && (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                    <p className="text-red-400 text-sm font-medium mb-2">Errors:</p>
                    <ul className="text-slate-400 text-sm space-y-1">
                      {result.errors.slice(0, 5).map((error, i) => (
                        <li key={i}>{error}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Daily Analysis */}
          {result?.success && result.dailyReport && (
            <Card className="bg-slate-800/50 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-blue-500" />
                  Daily Analysis - {format(new Date(), 'dd MMMM yyyy')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Stats Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-slate-700/30 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Calendar className="h-4 w-4 text-slate-400" />
                      <span className="text-slate-400 text-sm">Trades</span>
                    </div>
                    <p className="text-2xl font-bold text-white">{result.dailyReport.total_trades}</p>
                  </div>
                  <div className={`rounded-lg p-4 ${result.dailyReport.net_pnl >= 0 ? 'bg-emerald-500/10' : 'bg-red-500/10'}`}>
                    <div className="flex items-center gap-2 mb-2">
                      {result.dailyReport.net_pnl >= 0 ? (
                        <TrendingUp className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <TrendingDown className="h-4 w-4 text-red-400" />
                      )}
                      <span className="text-slate-400 text-sm">Net P&L</span>
                    </div>
                    <p className={`text-2xl font-bold ${result.dailyReport.net_pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {result.dailyReport.net_pnl >= 0 ? '+' : ''}{result.dailyReport.net_pnl.toFixed(2)}
                    </p>
                  </div>
                  <div className="bg-slate-700/30 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Target className="h-4 w-4 text-slate-400" />
                      <span className="text-slate-400 text-sm">Win Rate</span>
                    </div>
                    <p className="text-2xl font-bold text-white">{result.dailyReport.win_rate.toFixed(0)}%</p>
                  </div>
                  <div className="bg-slate-700/30 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <BarChart3 className="h-4 w-4 text-slate-400" />
                      <span className="text-slate-400 text-sm">Profit Factor</span>
                    </div>
                    <p className="text-2xl font-bold text-white">
                      {result.dailyReport.profit_factor >= 999 ? '99+' : result.dailyReport.profit_factor.toFixed(2)}
                    </p>
                  </div>
                </div>

                {/* Grade Badge */}
                <div className="flex items-center justify-center gap-4 p-4 bg-slate-700/30 rounded-lg">
                  <span className="text-slate-400">Today's Grade:</span>
                  <span className={`text-4xl font-bold ${
                    result.dailyReport.overall_grade === 'A' ? 'text-emerald-400' :
                    result.dailyReport.overall_grade === 'B' ? 'text-blue-400' :
                    result.dailyReport.overall_grade === 'C' ? 'text-yellow-400' :
                    result.dailyReport.overall_grade === 'D' ? 'text-orange-400' :
                    'text-red-400'
                  }`}>
                    {result.dailyReport.overall_grade}
                  </span>
                </div>

                {/* Strengths */}
                <div className="bg-emerald-500/5 border border-emerald-500/30 rounded-lg p-4">
                  <h3 className="text-emerald-400 font-medium mb-3 flex items-center gap-2">
                    <CheckCircle className="h-4 w-4" />
                    AI Strengths
                  </h3>
                  <ul className="space-y-2">
                    {result.dailyReport.strengths.length > 0 ? result.dailyReport.strengths.map((s, i) => (
                      <li key={i} className="text-slate-300 text-sm flex items-start gap-2">
                        <TrendingUp className="h-4 w-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                        {s}
                      </li>
                    )) : (
                      <li className="text-slate-500 text-sm">Upload more trades to identify strengths</li>
                    )}
                  </ul>
                </div>

                {/* Mistakes */}
                <div className="bg-red-500/5 border border-red-500/30 rounded-lg p-4">
                  <h3 className="text-red-400 font-medium mb-3 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4" />
                    AI Mistakes
                  </h3>
                  <ul className="space-y-2">
                    {result.dailyReport.mistakes.length > 0 ? result.dailyReport.mistakes.map((m, i) => (
                      <li key={i} className="text-slate-300 text-sm flex items-start gap-2">
                        <TrendingDown className="h-4 w-4 text-red-400 mt-0.5 flex-shrink-0" />
                        {m}
                      </li>
                    )) : (
                      <li className="text-slate-500 text-sm">No significant mistakes identified today</li>
                    )}
                  </ul>
                </div>

                {/* Tomorrow's Focus */}
                <div className="bg-blue-500/5 border border-blue-500/30 rounded-lg p-4">
                  <h3 className="text-blue-400 font-medium mb-3 flex items-center gap-2">
                    <Target className="h-4 w-4" />
                    Tomorrow's Focus
                  </h3>
                  <ul className="space-y-2">
                    {result.dailyReport.tomorrow_focus.map((f, i) => (
                      <li key={i} className="text-slate-300 text-sm flex items-start gap-2">
                        <Target className="h-4 w-4 text-blue-400 mt-0.5 flex-shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Refresh Notice */}
                <div className="flex items-center gap-2 justify-center text-slate-500 text-sm">
                  <RefreshCw className="h-4 w-4" />
                  Dashboard, Calendar, Reports, and AI updated automatically
                </div>
              </CardContent>
            </Card>
          )}

          {/* Quick Tips */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white text-lg">Quick Tips</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-start gap-3 text-slate-300 text-sm">
                <CheckCircle className="h-4 w-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                <span>Duplicate trades are automatically detected using open time, symbol, direction, entry price, and P&L</span>
              </div>
              <div className="flex items-start gap-3 text-slate-300 text-sm">
                <CheckCircle className="h-4 w-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                <span>Supported formats: MT5, Exness, and generic CSV files</span>
              </div>
              <div className="flex items-start gap-3 text-slate-300 text-sm">
                <CheckCircle className="h-4 w-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                <span>All app components update automatically after import - no refresh needed</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}
