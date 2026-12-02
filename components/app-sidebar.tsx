'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/lib/auth/auth-context'
import {
  TrendingUp,
  LayoutDashboard,
  Upload,
  BookOpen,
  BarChart3,
  Brain,
  MessageCircle,
  Trophy,
  Target,
  LogOut,
  User,
  Shield,
  FileText,
  Flag,
  Sparkles,
  Lightbulb,
  NotebookPen,
  Bot,
  FilePlus,
  History,
  Calculator
} from 'lucide-react'
import { cn } from '@/lib/utils'

const menuItems = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/import', label: 'Import Trades', icon: Upload },
  { href: '/daily-import', label: 'Daily Trade Import', icon: FilePlus },
  { href: '/import-history', label: 'Import History', icon: History },
  { href: '/journal', label: 'Calendar Journal', icon: BookOpen },
  { href: '/dayjournal', label: 'Day Journal', icon: NotebookPen },
  { href: '/strategy', label: 'Strategy Centre', icon: Lightbulb },
  { href: '/autobots', label: 'MT5 Autobots', icon: Bot },
  { href: '/patterns', label: 'Pattern Discovery', icon: Brain },
  { href: '/reports', label: 'Reports Center', icon: FileText },
  { href: '/risk', label: 'Risk Center', icon: Shield },
  { href: '/plans', label: 'Plan Center', icon: Flag },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/coach', label: 'AI Coach', icon: Target },
  { href: '/chat', label: 'AI Chat', icon: MessageCircle },
  { href: '/achievements', label: 'Achievements', icon: Trophy },
  { href: '/calculators', label: 'Calculators', icon: Calculator },
]

export function AppSidebar() {
  const pathname = usePathname()
  const { user, signOut } = useAuth()

  return (
    <div className="flex flex-col h-screen w-64 bg-[#0B0F19] border-r border-[#273449]">
      {/* Logo */}
      <div className="p-5 border-b border-[#273449]">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="relative p-2.5 rounded-xl bg-gradient-to-br from-[#00E676]/20 to-[#00E676]/5 border border-[#00E676]/30 group-hover:from-[#00E676]/30 group-hover:border-[#00E676]/50 transition-all duration-300">
            <TrendingUp className="h-5 w-5 text-[#00E676]" />
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-[#00E676] rounded-full animate-pulse" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white tracking-tight">TradeMind</h1>
            <p className="text-[10px] text-[#8B5CF6] font-medium uppercase tracking-widest">AI Coach</p>
          </div>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto scrollbar-thin">
        {menuItems.map((item) => {
          const Icon = item.icon
          const isActive = pathname === item.href
          const isAI = item.label.includes('AI') || item.label.includes('Coach')

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group',
                isActive
                  ? isAI
                    ? 'text-[#8B5CF6] bg-gradient-to-r from-[#8B5CF6]/20 to-transparent border border-[#8B5CF6]/30'
                    : 'text-[#00E676] bg-gradient-to-r from-[#00E676]/20 to-transparent border border-[#00E676]/30'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              )}
            >
              <Icon className={cn(
                'h-4.5 w-4.5 transition-colors duration-200',
                isActive ? (isAI ? 'text-[#8B5CF6]' : 'text-[#00E676]') : 'text-slate-500 group-hover:text-white'
              )} />
              <span className="text-[13px]">{item.label}</span>
              {isActive && isAI && (
                <Sparkles className="h-3 w-3 text-[#8B5CF6] ml-auto animate-pulse" />
              )}
            </Link>
          )
        })}
      </nav>

      {/* User Section */}
      <div className="p-3 border-t border-[#273449]">
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-white/[0.02] border border-white/5">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#3B82F6]/20 to-[#8B5CF6]/20 flex items-center justify-center border border-[#3B82F6]/30">
            <User className="h-4 w-4 text-[#3B82F6]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-white truncate">
              {user?.email?.split('@')[0] || 'Trader'}
            </p>
            <p className="text-[10px] text-slate-500">Trader Account</p>
          </div>
        </div>

        <button
          onClick={signOut}
          className="w-full mt-2 flex items-center gap-3 px-3 py-2 rounded-lg text-xs text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all duration-200"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  )
}
