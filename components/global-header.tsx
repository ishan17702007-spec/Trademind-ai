'use client'

import { useState } from 'react'
import { useFilters, DateRangeOption } from '@/lib/filters/filter-context'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Calendar } from '@/components/ui/calendar'
import {
  Calendar as CalendarIcon,
  Wallet,
  Sparkles,
  X,
} from 'lucide-react'
import { format } from 'date-fns'

const dateRangeOptions: { value: DateRangeOption; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'this_week', label: 'This Week' },
  { value: 'last_week', label: 'Last Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'last_90_days', label: 'Last 90 Days' },
  { value: 'last_180_days', label: 'Last 180 Days' },
  { value: 'this_year', label: 'This Year' },
  { value: 'all_time', label: 'All Time' },
  { value: 'custom', label: 'Custom Range...' },
]

export function GlobalHeader() {
  const {
    accounts,
    selectedAccount,
    setSelectedAccount,
    selectedDateRange,
    setSelectedDateRange,
    dateRange,
    customDateRange,
    setCustomDateRange,
  } = useFilters()

  const [customPickerOpen, setCustomPickerOpen] = useState(false)
  const [pickerRange, setPickerRange] = useState<{ from: Date | undefined; to: Date | undefined }>({
    from: undefined,
    to: undefined,
  })

  const handleDateRangeChange = (value: DateRangeOption) => {
    if (value === 'custom') {
      // Pre-fill picker with current custom range if set, otherwise last 30 days
      setPickerRange({
        from: customDateRange.start ?? dateRange.start,
        to: customDateRange.end ?? dateRange.end,
      })
      setCustomPickerOpen(true)
    } else {
      setSelectedDateRange(value)
    }
  }

  const applyCustomRange = () => {
    if (pickerRange.from && pickerRange.to) {
      const end = new Date(pickerRange.to)
      end.setHours(23, 59, 59, 999)
      setCustomDateRange({ start: pickerRange.from, end })
      setSelectedDateRange('custom')
      setCustomPickerOpen(false)
    }
  }

  const cancelCustom = () => {
    setCustomPickerOpen(false)
    // If user had never set a custom range, stay on last_30_days
    if (!customDateRange.start) {
      setSelectedDateRange('last_30_days')
    }
  }

  // Display label for the range badge
  const rangeBadgeText = () => {
    if (selectedDateRange === 'all_time') return 'All Time'
    if (selectedDateRange === 'custom' && customDateRange.start && customDateRange.end) {
      return `${format(customDateRange.start, 'MMM d')} - ${format(customDateRange.end, 'MMM d')}`
    }
    return `${format(dateRange.start, 'MMM d')} - ${format(dateRange.end, 'MMM d')}`
  }

  return (
    <header className="h-16 border-b border-[#273449] bg-[#0B0F19]/80 backdrop-blur-xl flex items-center justify-end px-6 sticky top-0 z-50">
      <div className="flex items-center gap-3">
        {/* Account Selector */}
        <Select value={selectedAccount} onValueChange={setSelectedAccount}>
          <SelectTrigger className="w-[180px] h-10 bg-[#161F2E] border-[#273449] hover:bg-[#1E293B] hover:border-[#3B82F6]/30 text-white transition-all duration-200 rounded-lg">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#3B82F6]" />
              <SelectValue placeholder="All Accounts" />
            </div>
          </SelectTrigger>
          <SelectContent className="bg-[#161F2E] border-[#273449] rounded-xl shadow-2xl">
            <SelectItem value="all" className="text-white hover:bg-[#1E293B] focus:bg-[#1E293B] rounded-lg cursor-pointer">
              All Accounts
            </SelectItem>
            {accounts.map(account => (
              <SelectItem key={account.id} value={account.id} className="text-white hover:bg-[#1E293B] focus:bg-[#1E293B] rounded-lg cursor-pointer">
                {account.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Date Range Selector */}
        <Select
          value={selectedDateRange === 'custom' ? 'custom' : selectedDateRange}
          onValueChange={handleDateRangeChange}
        >
          <SelectTrigger className="w-[170px] h-10 bg-[#161F2E] border-[#273449] hover:bg-[#1E293B] hover:border-[#8B5CF6]/30 text-white transition-all duration-200 rounded-lg">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-[#8B5CF6] shrink-0" />
              <SelectValue />
            </div>
          </SelectTrigger>
          <SelectContent className="bg-[#161F2E] border-[#273449] rounded-xl shadow-2xl">
            {dateRangeOptions.map(option => (
              <SelectItem key={option.value} value={option.value} className="text-white hover:bg-[#1E293B] focus:bg-[#1E293B] rounded-lg cursor-pointer">
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Custom date picker — opens as a popover anchored to a hidden trigger */}
        <Popover open={customPickerOpen} onOpenChange={open => { if (!open) cancelCustom() }}>
          {/* Invisible anchor so the popover has a DOM element to attach to */}
          <PopoverTrigger asChild>
            <span className="sr-only" />
          </PopoverTrigger>
          <PopoverContent
            className="w-auto p-0 bg-[#161F2E] border-[#273449] rounded-xl shadow-2xl"
            align="end"
            sideOffset={8}
          >
            <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-[#273449]">
              <span className="text-sm font-semibold text-white">Select Custom Range</span>
              <button onClick={cancelCustom} className="p-1 rounded text-slate-500 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <Calendar
              initialFocus
              mode="range"
              defaultMonth={pickerRange.from}
              selected={pickerRange}
              onSelect={range => {
                if (range) setPickerRange({ from: range.from, to: range.to })
              }}
              numberOfMonths={2}
              className="text-white"
            />
            <div className="flex items-center justify-between gap-2 p-3 border-t border-[#273449]">
              <span className="text-xs text-slate-500">
                {pickerRange.from && pickerRange.to
                  ? `${format(pickerRange.from, 'MMM d, yyyy')} - ${format(pickerRange.to, 'MMM d, yyyy')}`
                  : pickerRange.from
                    ? `From ${format(pickerRange.from, 'MMM d, yyyy')} - pick end date`
                    : 'Pick a start date'}
              </span>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={cancelCustom} className="text-slate-400 hover:text-white hover:bg-white/5 rounded-lg h-8 text-xs">
                  Cancel
                </Button>
                <Button
                  onClick={applyCustomRange}
                  disabled={!pickerRange.from || !pickerRange.to}
                  className="bg-[#00E676] hover:bg-[#00C853] text-[#0B0F19] font-semibold rounded-lg h-8 text-xs disabled:opacity-40"
                >
                  Apply
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        {/* Current range badge */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#8B5CF6]/10 border border-[#8B5CF6]/20">
          <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" />
          <span className="text-xs font-medium text-[#8B5CF6]">{rangeBadgeText()}</span>
        </div>
      </div>
    </header>
  )
}
