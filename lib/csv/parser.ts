'use client'

import { supabase } from '@/lib/supabase/client'
import { Account } from '@/lib/types/trading'
import Papa from 'papaparse'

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

interface CSVParseResult {
  trades: ParsedTrade[]
  errors: string[]
  broker: string
}

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[_\s-]/g, '').trim()
}

function findValue(row: Record<string, string>, patterns: string[]): string | null {
  for (const pattern of patterns) {
    const normalizedPattern = normalizeKey(pattern)
    for (const [key, value] of Object.entries(row)) {
      if (normalizeKey(key) === normalizedPattern && value) {
        return value.trim()
      }
    }
  }
  return null
}

function parseNumber(value: string | null): number {
  if (!value) return NaN
  // Remove currency symbols, commas, spaces
  const cleaned = value.replace(/[$,\s]/g, '').replace(/[()]/g, '')
  const num = parseFloat(cleaned)
  return num
}

function parseDateTime(value: string | null): Date | null {
  if (!value) return null

  // Try various date formats
  const formats = [
    // ISO format
    /^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}/,
    // DD/MM/YYYY HH:MM:SS
    /^\d{2}[\/\-]\d{2}[\/\-]\d{4}\s+\d{2}:\d{2}:\d{2}/,
    // MM/DD/YYYY HH:MM:SS
    /^\d{2}[\/\-]\d{2}[\/\-]\d{4}\s+\d{2}:\d{2}:\d{2}/,
    // DD.MM.YYYY HH:MM:SS
    /^\d{2}\.\d{2}\.\d{4}\s+\d{2}:\d{2}:\d{2}/,
    // YYYY.MM.DD HH:MM:SS
    /^\d{4}\.\d{2}\.\d{2}\s+\d{2}:\d{2}:\d{2}/,
  ]

  for (const format of formats) {
    if (format.test(value)) {
      const date = new Date(value)
      if (!isNaN(date.getTime())) {
        return date
      }
    }
  }

  // Fallback: try to parse directly
  const date = new Date(value)
  if (!isNaN(date.getTime())) {
    return date
  }

  return null
}

function detectBrokerFromHeaders(headers: string[]): string {
  const headerLower = headers.map(h => h.toLowerCase())

  // MT5 patterns
  if (headerLower.some(h => h.includes('symbol')) &&
      headerLower.some(h => h.includes('profit')) &&
      (headerLower.some(h => h.includes('volume')) || headerLower.some(h => h.includes('lots')))) {
    return 'MT5'
  }

  // Exness patterns
  if (headerLower.some(h => h.includes('instrument')) &&
      headerLower.some(h => h.includes('action'))) {
    return 'Exness'
  }

  return 'Generic'
}

function parseTradeRow(row: Record<string, string>, headers: string[]): ParsedTrade | null {
  // Common pattern matching for all formats
  const symbolPatterns = ['symbol', 'instrument', 'pair', 'ticker', 'product', 'currency']
  const directionPatterns = ['type', 'direction', 'action', 'side', 'buy/sell', 'b/s']
  const entryPatterns = ['entry_price', 'entry', 'entry price', 'open price', 'open', 'entryprice', 'openprice', 'price open']
  const exitPatterns = ['closing_price', 'exit_price', 'exit', 'exit price', 'close price', 'close', 'exitprice', 'closeprice', 'price close']
  const profitPatterns = ['profit', 'pnl', 'p/l', 'p&l', 'pl', 'gain', 'result', 'net profit']
  const volumePatterns = ['lots', 'volume', 'lot', 'size', 'lot size', 'quantity', 'qty']
  const openTimePatterns = ['opening_time_utc', 'open_time_utc', 'open time', 'time open', 'opened', 'open date', 'time', 'datetime', 'date open', 'open datetime', 'opentime', 'opening time']
  const closeTimePatterns = ['closing_time_utc', 'close_time_utc', 'close time', 'time close', 'closed', 'close date', 'close datetime', 'closetime', 'date close', 'closing time']
  const commissionPatterns = ['commission', 'comm', 'fee', 'swap', 'commission fee']

  const symbol = findValue(row, symbolPatterns)
  let directionRaw = findValue(row, directionPatterns) || ''
  const entry = parseNumber(findValue(row, entryPatterns))
  const exit = parseNumber(findValue(row, exitPatterns))
  const profit = parseNumber(findValue(row, profitPatterns))
  const lotSize = parseNumber(findValue(row, volumePatterns))
  const openTimeStr = findValue(row, openTimePatterns)
  const closeTimeStr = findValue(row, closeTimePatterns)
  const commission = parseNumber(findValue(row, commissionPatterns)) || 0

  // Determine direction
  let direction: 'BUY' | 'SELL' = 'BUY'
  const dirLower = directionRaw.toLowerCase()
  if (dirLower.includes('sell') || dirLower.includes('short') || dirLower === 's') {
    direction = 'SELL'
  } else if (dirLower.includes('buy') || dirLower.includes('long') || dirLower === 'b') {
    direction = 'BUY'
  }

  // Validate required fields
  if (!symbol) return null
  if (isNaN(entry)) return null
  if (isNaN(profit)) return null
  if (isNaN(lotSize)) return null
  if (!openTimeStr) return null

  const openTime = parseDateTime(openTimeStr)
  if (!openTime) return null

  const closeTime = closeTimeStr ? parseDateTime(closeTimeStr) : null
  const durationMinutes = closeTime && openTime
    ? Math.max(0, Math.round((closeTime.getTime() - openTime.getTime()) / 60000))
    : 0

  return {
    symbol: symbol.toUpperCase(),
    direction,
    entry_price: entry,
    exit_price: isNaN(exit) ? null : exit,
    profit,
    lot_size: lotSize,
    open_time: openTime.toISOString(),
    close_time: closeTime ? closeTime.toISOString() : null,
    duration_minutes: durationMinutes,
    commission: isNaN(commission) ? 0 : commission
  }
}

export function parseCSV(file: File): Promise<CSVParseResult> {
  return new Promise((resolve) => {
    const trades: ParsedTrade[] = []
    const errors: string[] = []

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(),
      complete: (results) => {
        const headers = results.meta.fields || []

        if (headers.length === 0) {
          errors.push('CSV file has no headers')
          resolve({ trades: [], errors, broker: 'Unknown' })
          return
        }

        const broker = detectBrokerFromHeaders(headers)

        if (results.data.length === 0) {
          errors.push('CSV file has no data rows')
          resolve({ trades: [], errors, broker })
          return
        }

        for (let i = 0; i < results.data.length; i++) {
          const row = results.data[i] as Record<string, string>

          // Skip rows that are empty or are subtotals/headers
          const rowValues = Object.values(row).filter(v => v && v.trim())
          if (rowValues.length < 3) continue

          const trade = parseTradeRow(row, headers)

          if (trade) {
            trades.push(trade)
          } else {
            // Provide more specific error info for first few failures
            if (errors.length < 5) {
              const missing: string[] = []
              if (!findValue(row, ['symbol', 'instrument'])) missing.push('symbol')
              if (isNaN(parseNumber(findValue(row, ['entry', 'open price'])))) missing.push('entry price')
              if (isNaN(parseNumber(findValue(row, ['profit', 'pnl'])))) missing.push('profit')
              if (isNaN(parseNumber(findValue(row, ['volume', 'lots'])))) missing.push('lot size')
              if (!findValue(row, ['open time', 'time'])) missing.push('open time')

              if (missing.length > 0) {
                errors.push(`Row ${i + 2}: Missing or invalid: ${missing.join(', ')}`)
              }
            }
          }
        }

        if (trades.length === 0 && errors.length === 0) {
          errors.push('No valid trades found. Please check your CSV format.')
          errors.push(`Detected ${headers.length} columns: ${headers.slice(0, 10).join(', ')}${headers.length > 10 ? '...' : ''}`)
        }

        resolve({ trades, errors, broker })
      },
      error: (error) => {
        errors.push(`CSV parsing error: ${error.message}`)
        resolve({ trades: [], errors, broker: 'Unknown' })
      }
    })
  })
}

export async function importCSVTrades(
  file: File,
  userId: string,
  accountName?: string
): Promise<{ success: boolean; tradesImported: number; errors: string[]; account: Account | null }> {
  const { trades, errors, broker } = await parseCSV(file)

  if (trades.length === 0) {
    return {
      success: false,
      tradesImported: 0,
      errors: errors.length > 0 ? errors : ['No valid trades found in CSV file. Make sure your file has columns for: Symbol, Entry Price, Profit, Lot Size, and Open Time.'],
      account: null
    }
  }

  const accName = accountName || file.name.replace(/\.csv$/i, '').replace(/\.xlsx$/i, '').replace(/[-_]/g, ' ')

  const { data: account, error: accountError } = await supabase
    .from('accounts')
    .insert({
      user_id: userId,
      name: accName,
      broker
    })
    .select()
    .single()

  if (accountError || !account) {
    return {
      success: false,
      tradesImported: 0,
      errors: [`Failed to create account: ${accountError?.message || 'Unknown error'}`],
      account: null
    }
  }

  const tradesToInsert = trades.map(trade => ({
    user_id: userId,
    account_id: account.id,
    ...trade
  }))

  let insertedCount = 0
  const batchSize = 100
  const insertErrors: string[] = []

  for (let i = 0; i < tradesToInsert.length; i += batchSize) {
    const batch = tradesToInsert.slice(i, i + batchSize)
    const { error: insertError } = await supabase
      .from('trades')
      .insert(batch)

    if (insertError) {
      insertErrors.push(`Batch error: ${insertError.message}`)
    } else {
      insertedCount += batch.length
    }
  }

  return {
    success: insertedCount > 0,
    tradesImported: insertedCount,
    errors: [...errors, ...insertErrors],
    account
  }
}
