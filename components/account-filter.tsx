'use client'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Account } from '@/lib/types/trading'

interface AccountFilterProps {
  accounts: Account[]
  selected: string
  onSelect: (value: string) => void
}

export function AccountFilter({ accounts, selected, onSelect }: AccountFilterProps) {
  return (
    <Select value={selected} onValueChange={onSelect}>
      <SelectTrigger className="w-[200px] bg-slate-800/50 border-slate-700 text-white">
        <SelectValue placeholder="Select account" />
      </SelectTrigger>
      <SelectContent className="bg-slate-800 border-slate-700">
        <SelectItem value="all" className="text-white hover:bg-slate-700 focus:bg-slate-700">
          All Accounts
        </SelectItem>
        {accounts.map((account) => (
          <SelectItem
            key={account.id}
            value={account.id}
            className="text-white hover:bg-slate-700 focus:bg-slate-700"
          >
            {account.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
