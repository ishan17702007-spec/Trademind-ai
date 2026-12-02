'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { useFilters } from '@/lib/filters/filter-context'
import { supabase } from '@/lib/supabase/client'
import { ImportHistory, Account } from '@/lib/types/trading'
import { AppShell } from '@/components/app-shell'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import {
  History,
  CheckCircle,
  AlertCircle,
  Clock,
  FileSpreadsheet,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Loader2,
  Wallet,
} from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'

export default function ImportHistoryPage() {
  const { user } = useAuth()
  const { refreshKey, triggerRefresh, refreshAccounts, accounts, selectedAccount, setSelectedAccount } = useFilters()
  const [imports, setImports] = useState<ImportHistory[]>([])
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deletingAccountId, setDeletingAccountId] = useState<string | null>(null)
  const [accountTradeCounts, setAccountTradeCounts] = useState<Record<string, number>>({})

  useEffect(() => {
    if (user) {
      fetchImports()
    }
  }, [user, refreshKey])

  const fetchImports = async () => {
    try {
      const { data, error } = await supabase
        .from('import_history')
        .select(`
          *,
          account:accounts(*)
        `)
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(50)

      if (error) throw error
      setImports(data || [])
    } catch (error) {
      console.error('Error fetching import history:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchAccountTradeCounts = async () => {
    if (!user) return
    try {
      const { data, error } = await supabase
        .from('trades')
        .select('account_id')
        .eq('user_id', user.id)

      if (error) throw error

      const counts: Record<string, number> = {}
      for (const row of data || []) {
        counts[row.account_id] = (counts[row.account_id] || 0) + 1
      }
      setAccountTradeCounts(counts)
    } catch (error) {
      console.error('Error fetching trade counts:', error)
    }
  }

  useEffect(() => {
    if (user) {
      fetchAccountTradeCounts()
    }
  }, [user, refreshKey])

  const handleDeleteImport = async (imp: ImportHistory) => {
    if (!user) return

    setDeletingId(imp.id)

    try {
      // Delete trades that were added during this import
      // Find trades created after the import started, limited to trades_added count
      const importTime = new Date(imp.created_at)

      const { data: tradesToDelete, error: fetchError } = await supabase
        .from('trades')
        .select('id')
        .eq('user_id', user.id)
        .eq('account_id', imp.account_id)
        .gte('created_at', importTime.toISOString())
        .order('created_at', { ascending: false })
        .limit(imp.trades_added)

      if (fetchError) throw fetchError

      // Delete the trades
      if (tradesToDelete && tradesToDelete.length > 0) {
        const tradeIds = tradesToDelete.map(t => t.id)
        const { error: deleteError } = await supabase
          .from('trades')
          .delete()
          .in('id', tradeIds)

        if (deleteError) throw deleteError
      }

      // Delete the import history record
      const { error: historyError } = await supabase
        .from('import_history')
        .delete()
        .eq('id', imp.id)

      if (historyError) throw historyError

      // Delete associated daily report if exists
      await supabase
        .from('daily_reports')
        .delete()
        .eq('user_id', user.id)
        .eq('account_id', imp.account_id)
        .eq('report_date', format(importTime, 'yyyy-MM-dd'))

      toast.success(`Deleted import: ${imp.file_name}`)
      triggerRefresh()
      await fetchImports()
    } catch (error) {
      console.error('Error deleting import:', error)
      toast.error('Failed to delete import')
    } finally {
      setDeletingId(null)
    }
  }

  const handleDeleteAccount = async (account: Account) => {
    if (!user) return

    setDeletingAccountId(account.id)

    try {
      // Delete the account — cascades to trades, trade_notes, trade_tags, import_history, daily_reports
      const { error } = await supabase
        .from('accounts')
        .delete()
        .eq('id', account.id)
        .eq('user_id', user.id)

      if (error) throw error

      // If the deleted account was selected, reset to "all"
      if (selectedAccount === account.id) {
        setSelectedAccount('all')
      }

      toast.success(`Deleted account "${account.name}" and all its trades`)
      triggerRefresh()
      await refreshAccounts()
      await fetchImports()
      await fetchAccountTradeCounts()
    } catch (error) {
      console.error('Error deleting account:', error)
      toast.error('Failed to delete account')
    } finally {
      setDeletingAccountId(null)
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="h-4 w-4 text-emerald-400" />
      case 'failed':
        return <AlertCircle className="h-4 w-4 text-red-400" />
      case 'partial':
        return <AlertTriangle className="h-4 w-4 text-amber-400" />
      default:
        return <Clock className="h-4 w-4 text-slate-400" />
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'success':
        return <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/50">Success</Badge>
      case 'failed':
        return <Badge className="bg-red-500/20 text-red-400 border-red-500/50">Failed</Badge>
      case 'partial':
        return <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/50">Partial</Badge>
      default:
        return <Badge className="bg-slate-500/20 text-slate-400 border-slate-500/50">Pending</Badge>
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <div className="p-4 md:p-8">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Header */}
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-3">
              <History className="h-7 w-7 text-blue-500" />
              Import History
            </h1>
            <p className="text-slate-400 mt-1">Track your daily trade imports and see import statistics</p>
          </div>

          {/* Summary Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-emerald-500/10">
                    <CheckCircle className="h-5 w-5 text-emerald-500" />
                  </div>
                  <div>
                    <p className="text-slate-400 text-sm">Successful Imports</p>
                    <p className="text-2xl font-bold text-white">
                      {imports.filter(i => i.status === 'success').length}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-blue-500/10">
                    <TrendingUp className="h-5 w-5 text-blue-500" />
                  </div>
                  <div>
                    <p className="text-slate-400 text-sm">Total Trades Added</p>
                    <p className="text-2xl font-bold text-white">
                      {imports.reduce((sum, i) => sum + i.trades_added, 0)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-amber-500/10">
                    <RefreshCw className="h-5 w-5 text-amber-500" />
                  </div>
                  <div>
                    <p className="text-slate-400 text-sm">Duplicates Skipped</p>
                    <p className="text-2xl font-bold text-white">
                      {imports.reduce((sum, i) => sum + i.duplicates_skipped, 0)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-slate-500/10">
                    <FileSpreadsheet className="h-5 w-5 text-slate-400" />
                  </div>
                  <div>
                    <p className="text-slate-400 text-sm">Total Imports</p>
                    <p className="text-2xl font-bold text-white">{imports.length}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Manage Accounts */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Wallet className="h-5 w-5 text-blue-500" />
                Manage Accounts
              </CardTitle>
            </CardHeader>
            <CardContent>
              {accounts.length === 0 ? (
                <div className="text-center py-8">
                  <Wallet className="h-10 w-10 text-slate-600 mx-auto mb-3" />
                  <p className="text-slate-400">No accounts yet</p>
                  <p className="text-slate-500 text-sm mt-1">
                    Import a CSV file to create your first account
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {accounts.map((account) => {
                    const tradeCount = accountTradeCounts[account.id] || 0
                    const isDeleting = deletingAccountId === account.id
                    return (
                      <div
                        key={account.id}
                        className="flex items-center justify-between bg-slate-700/30 rounded-lg p-4 border border-slate-700/50 hover:border-slate-600 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-blue-500/10">
                            <Wallet className="h-4 w-4 text-blue-500" />
                          </div>
                          <div>
                            <p className="text-white font-medium">{account.name}</p>
                            <p className="text-slate-400 text-sm">
                              {account.broker} · {tradeCount} {tradeCount === 1 ? 'trade' : 'trades'} · Created {format(new Date(account.created_at), 'dd MMM yyyy')}
                            </p>
                          </div>
                        </div>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-slate-400 hover:text-red-400 hover:bg-red-500/10"
                              disabled={isDeleting}
                            >
                              {isDeleting ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="bg-slate-800 border-slate-700">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-white">Delete Account</AlertDialogTitle>
                              <AlertDialogDescription className="text-slate-400">
                                This will permanently delete the account <span className="text-white font-medium">{account.name}</span> along with <span className="text-white font-medium">{tradeCount} {tradeCount === 1 ? 'trade' : 'trades'}</span>, all notes, tags, and import history tied to it. This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel className="bg-slate-700 border-slate-600 text-white hover:bg-slate-600">
                                Cancel
                              </AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-red-600 hover:bg-red-700 text-white"
                                onClick={() => handleDeleteAccount(account)}
                              >
                                Delete Account
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Import List */}
          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white">Recent Imports</CardTitle>
            </CardHeader>
            <CardContent>
              {imports.length === 0 ? (
                <div className="text-center py-12">
                  <History className="h-12 w-12 text-slate-600 mx-auto mb-4" />
                  <p className="text-slate-400">No import history yet</p>
                  <p className="text-slate-500 text-sm mt-1">
                    Use Daily Trade Import to add trades to an existing account
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {imports.map((imp) => (
                    <div
                      key={imp.id}
                      className="bg-slate-700/30 rounded-lg p-4 border border-slate-700/50 hover:border-slate-600 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          {getStatusIcon(imp.status)}
                          <div>
                            <p className="text-white font-medium">{imp.file_name}</p>
                            <p className="text-slate-400 text-sm">
                              {imp.account?.name || 'Unknown Account'} - {format(new Date(imp.created_at), 'dd MMM yyyy, HH:mm')}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          {getStatusBadge(imp.status)}
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-slate-400 hover:text-red-400 hover:bg-red-500/10"
                                disabled={deletingId === imp.id}
                              >
                                {deletingId === imp.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Trash2 className="h-4 w-4" />
                                )}
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="bg-slate-800 border-slate-700">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="text-white">Delete Import</AlertDialogTitle>
                                <AlertDialogDescription className="text-slate-400">
                                  This will permanently delete <span className="text-white font-medium">{imp.trades_added} trades</span> from the file "{imp.file_name}" and remove this import record. This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel className="bg-slate-700 border-slate-600 text-white hover:bg-slate-600">
                                  Cancel
                                </AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-red-600 hover:bg-red-700 text-white"
                                  onClick={() => handleDeleteImport(imp)}
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>

                      <div className="mt-3 pt-3 border-t border-slate-700/50 grid grid-cols-3 gap-4">
                        <div>
                          <p className="text-slate-500 text-xs">Uploaded</p>
                          <p className="text-white font-medium">{imp.trades_uploaded}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 text-xs">Added</p>
                          <p className="text-emerald-400 font-medium">{imp.trades_added}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 text-xs">Skipped</p>
                          <p className="text-amber-400 font-medium">{imp.duplicates_skipped}</p>
                        </div>
                      </div>

                      {imp.error_message && (
                        <div className="mt-3 p-2 bg-red-500/10 rounded border border-red-500/30">
                          <p className="text-red-400 text-sm">{imp.error_message}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}
