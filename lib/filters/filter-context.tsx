'use client'

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import { useAuth } from '@/lib/auth/auth-context'
import { supabase } from '@/lib/supabase/client'
import { Account } from '@/lib/types/trading'

export type DateRangeOption =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'last_30_days'
  | 'last_90_days'
  | 'last_180_days'
  | 'this_year'
  | 'all_time'
  | 'custom'

export interface DateRange {
  start: Date
  end: Date
  label: string
}

interface FilterContextType {
  // Account filter
  accounts: Account[]
  selectedAccount: string
  setSelectedAccount: (accountId: string) => void
  accountsLoading: boolean

  // Date range filter
  selectedDateRange: DateRangeOption
  setSelectedDateRange: (range: DateRangeOption) => void
  dateRange: DateRange
  customDateRange: { start: Date | null; end: Date | null }
  setCustomDateRange: (range: { start: Date | null; end: Date | null }) => void

  // Refresh system
  refreshKey: number
  triggerRefresh: () => void
  refreshAccounts: () => Promise<void>
}

const FilterContext = createContext<FilterContextType | undefined>(undefined)

export function FilterProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [selectedAccount, setSelectedAccount] = useState<string>('all')
  const [accountsLoading, setAccountsLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)

  const [selectedDateRange, setSelectedDateRange] = useState<DateRangeOption>('all_time')
  const [customDateRange, setCustomDateRange] = useState<{ start: Date | null; end: Date | null }>({ start: null, end: null })

  const fetchAccounts = useCallback(async () => {
    if (!user) return
    try {
      const { data, error } = await supabase
        .from('accounts')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (error) throw error
      setAccounts(data || [])
    } catch (error) {
      console.error('Error fetching accounts:', error)
    } finally {
      setAccountsLoading(false)
    }
  }, [user])

  // Fetch accounts
  useEffect(() => {
    if (user) {
      fetchAccounts()
    }
  }, [user, fetchAccounts])

  // Refresh trigger
  const triggerRefresh = useCallback(() => {
    setRefreshKey(k => k + 1)
  }, [])

  // Calculate date range based on selection
  const dateRange = getDateRangeFromOption(selectedDateRange, customDateRange)

  return (
    <FilterContext.Provider
      value={{
        accounts,
        selectedAccount,
        setSelectedAccount,
        accountsLoading,
        selectedDateRange,
        setSelectedDateRange,
        dateRange,
        customDateRange,
        setCustomDateRange,
        refreshKey,
        triggerRefresh,
        refreshAccounts: fetchAccounts,
      }}
    >
      {children}
    </FilterContext.Provider>
  )
}

export function useFilters() {
  const context = useContext(FilterContext)
  if (context === undefined) {
    throw new Error('useFilters must be used within a FilterProvider')
  }
  return context
}

function getDateRangeFromOption(option: DateRangeOption, customRange: { start: Date | null; end: Date | null }): DateRange {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  switch (option) {
    case 'today':
      return {
        start: today,
        end: new Date(today.getTime() + 24 * 60 * 60 * 1000 - 1),
        label: 'Today'
      }
    case 'yesterday':
      const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000)
      return {
        start: yesterday,
        end: new Date(yesterday.getTime() + 24 * 60 * 60 * 1000 - 1),
        label: 'Yesterday'
      }
    case 'this_week':
      const weekStart = new Date(today)
      weekStart.setDate(today.getDate() - today.getDay())
      return {
        start: weekStart,
        end: new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1),
        label: 'This Week'
      }
    case 'last_week':
      const lastWeekStart = new Date(today)
      lastWeekStart.setDate(today.getDate() - today.getDay() - 7)
      return {
        start: lastWeekStart,
        end: new Date(lastWeekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1),
        label: 'Last Week'
      }
    case 'this_month':
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
      return {
        start: monthStart,
        end: new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59),
        label: 'This Month'
      }
    case 'last_month':
      const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1)
      return {
        start: lastMonthStart,
        end: new Date(today.getFullYear(), today.getMonth(), 0, 23, 59, 59),
        label: 'Last Month'
      }
    case 'last_30_days':
      const thirtyDaysAgo = new Date(today)
      thirtyDaysAgo.setDate(today.getDate() - 30)
      return {
        start: thirtyDaysAgo,
        end: new Date(today.getTime() + 24 * 60 * 60 * 1000 - 1),
        label: 'Last 30 Days'
      }
    case 'last_90_days':
      const ninetyDaysAgo = new Date(today)
      ninetyDaysAgo.setDate(today.getDate() - 90)
      return {
        start: ninetyDaysAgo,
        end: new Date(today.getTime() + 24 * 60 * 60 * 1000 - 1),
        label: 'Last 90 Days'
      }
    case 'last_180_days':
      const hundredEightyDaysAgo = new Date(today)
      hundredEightyDaysAgo.setDate(today.getDate() - 180)
      return {
        start: hundredEightyDaysAgo,
        end: new Date(today.getTime() + 24 * 60 * 60 * 1000 - 1),
        label: 'Last 180 Days'
      }
    case 'this_year':
      const yearStart = new Date(today.getFullYear(), 0, 1)
      return {
        start: yearStart,
        end: new Date(today.getFullYear(), 11, 31, 23, 59, 59),
        label: 'This Year'
      }
    case 'all_time':
      return {
        start: new Date(0),
        end: new Date('2099-12-31'),
        label: 'All Time'
      }
    case 'custom':
      if (customRange.start && customRange.end) {
        return {
          start: customRange.start,
          end: customRange.end,
          label: 'Custom Range'
        }
      }
      return {
        start: new Date(0),
        end: new Date('2099-12-31'),
        label: 'All Time'
      }
    default:
      return {
        start: new Date(0),
        end: new Date('2099-12-31'),
        label: 'All Time'
      }
  }
}
