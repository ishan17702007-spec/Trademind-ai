'use client'

import { useState, useCallback } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { AppShell } from '@/components/app-shell'
import { importCSVTrades } from '@/lib/csv/parser'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Upload, FileSpreadsheet, CheckCircle, AlertCircle, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

interface ImportResult {
  success: boolean
  tradesImported: number
  errors: string[]
  accountName: string
}

export default function ImportPage() {
  const { user } = useAuth()
  const [file, setFile] = useState<File | null>(null)
  const [accountName, setAccountName] = useState('')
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
        setAccountName(droppedFile.name.replace('.csv', '').replace(/[-_]/g, ' '))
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
      setAccountName(selectedFile.name.replace('.csv', '').replace(/[-_]/g, ' '))
      setResult(null)
    }
  }

  const handleImport = async () => {
    if (!file || !user) return

    setImporting(true)
    setResult(null)

    try {
      const importResult = await importCSVTrades(file, user.id, accountName)

      setResult({
        success: importResult.success,
        tradesImported: importResult.tradesImported,
        errors: importResult.errors,
        accountName: importResult.account?.name || 'Unknown'
      })

      if (importResult.success) {
        toast.success(`Successfully imported ${importResult.tradesImported} trades`)
        setFile(null)
        setAccountName('')
      } else {
        toast.error('Import failed. Check the errors below.')
      }
    } catch (error) {
      toast.error('An error occurred during import')
    } finally {
      setImporting(false)
    }
  }

  return (
    <AppShell>
      <div className="p-6">
        <div className="max-w-3xl mx-auto space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-white">Import Trades</h1>
            <p className="text-slate-400 text-sm mt-1">
              Upload your trading history from MT5, Exness, or generic CSV files
            </p>
          </div>

          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white">Upload CSV File</CardTitle>
              <CardDescription className="text-slate-400">
                Supports MT5, Exness, and generic CSV formats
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
                      Drag & drop your CSV file here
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
                    id="file-upload"
                  />
                  <Button
                    variant="outline"
                    className="border-slate-600 text-white hover:bg-slate-700"
                    onClick={() => document.getElementById('file-upload')?.click()}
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

              {file && (
                <div className="space-y-2">
                  <Label htmlFor="account-name" className="text-slate-200">
                    Account Name
                  </Label>
                  <Input
                    id="account-name"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Enter account name"
                    className="bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-400"
                  />
                </div>
              )}

              <Button
                onClick={handleImport}
                disabled={!file || importing}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {importing ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Importing...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4 mr-2" />
                    Import Trades
                  </>
                )}
              </Button>

              {result && (
                <div className={`rounded-lg p-4 ${
                  result.success
                    ? 'bg-emerald-500/10 border border-emerald-500/50'
                    : 'bg-red-500/10 border border-red-500/50'
                }`}>
                  <div className="flex items-start gap-3">
                    {result.success ? (
                      <CheckCircle className="h-5 w-5 text-emerald-500 mt-0.5" />
                    ) : (
                      <AlertCircle className="h-5 w-5 text-red-500 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <p className={`font-medium ${
                        result.success ? 'text-emerald-400' : 'text-red-400'
                      }`}>
                        {result.success ? 'Import Successful!' : 'Import Failed'}
                      </p>
                      {result.success && (
                        <p className="text-slate-300 text-sm mt-1">
                          {result.tradesImported} trades imported to account "{result.accountName}"
                        </p>
                      )}
                      {result.errors.length > 0 && (
                        <ul className="text-slate-400 text-sm mt-2 space-y-1">
                          {result.errors.slice(0, 5).map((error, index) => (
                            <li key={index}>{error}</li>
                          ))}
                          {result.errors.length > 5 && (
                            <li>...and {result.errors.length - 5} more errors</li>
                          )}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-slate-800/50 border-slate-700">
            <CardHeader>
              <CardTitle className="text-white text-lg">Supported Formats</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3 text-slate-300">
                <CheckCircle className="h-4 w-4 text-emerald-500" />
                <span className="text-sm">MetaTrader 5 (MT5) exports</span>
              </div>
              <div className="flex items-center gap-3 text-slate-300">
                <CheckCircle className="h-4 w-4 text-emerald-500" />
                <span className="text-sm">Exness trade history</span>
              </div>
              <div className="flex items-center gap-3 text-slate-300">
                <CheckCircle className="h-4 w-4 text-emerald-500" />
                <span className="text-sm">Generic CSV with standard columns</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}
