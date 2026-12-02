'use client'

import { cn } from '@/lib/utils'
import { LucideIcon } from 'lucide-react'

interface StatsCardProps {
  label: string
  value: number
  type: 'currency' | 'percentage' | 'number' | 'ratio' | 'duration'
  icon?: LucideIcon
  variant?: 'default' | 'success' | 'danger' | 'info'
  size?: 'sm' | 'md' | 'lg'
  showTrend?: boolean
  trend?: 'up' | 'down' | 'neutral'
}

export function StatsCard({
  label,
  value,
  type,
  icon: Icon,
  variant = 'default',
  size = 'md',
  showTrend = false,
  trend = 'neutral'
}: StatsCardProps) {
  const formatValue = () => {
    switch (type) {
      case 'currency':
        const absValue = Math.abs(value)
        const prefix = value < 0 ? '-' : ''
        if (absValue >= 1000000) {
          return `${prefix}$${(absValue / 1000000).toFixed(2)}M`
        }
        if (absValue >= 1000) {
          return `${prefix}$${(absValue / 1000).toFixed(1)}K`
        }
        return `${prefix}$${absValue.toFixed(2)}`
      case 'percentage':
        return `${value.toFixed(1)}%`
      case 'ratio':
        return value === Infinity || value === -Infinity ? '∞' : value.toFixed(2)
      case 'duration':
        const hours = Math.floor(value / 60)
        const minutes = Math.round(value % 60)
        if (hours > 0) {
          return `${hours}h ${minutes}m`
        }
        return `${minutes}m`
      case 'number':
      default:
        if (value >= 1000) {
          return `${(value / 1000).toFixed(1)}K`
        }
        return value.toString()
    }
  }

  const variantStyles = {
    default: 'text-white',
    success: 'text-[#00E676]',
    danger: 'text-[#FF5252]',
    info: 'text-[#3B82F6]'
  }

  const iconBgStyles = {
    default: 'bg-white/5 border-white/10',
    success: 'bg-[#00E676]/10 border-[#00E676]/30',
    danger: 'bg-[#FF5252]/10 border-[#FF5252]/30',
    info: 'bg-[#3B82F6]/10 border-[#3B82F6]/30'
  }

  const iconStyles = {
    default: 'text-slate-400',
    success: 'text-[#00E676]',
    danger: 'text-[#FF5252]',
    info: 'text-[#3B82F6]'
  }

  const sizeStyles = {
    sm: {
      value: 'text-xl font-bold',
      label: 'text-xs',
      icon: 'h-4 w-4',
      padding: 'p-4'
    },
    md: {
      value: 'text-2xl font-bold',
      label: 'text-xs',
      icon: 'h-4 w-4',
      padding: 'p-5'
    },
    lg: {
      value: 'text-4xl font-bold number-large',
      label: 'text-sm font-medium',
      icon: 'h-5 w-5',
      padding: 'p-6'
    }
  }

  return (
    <div className={cn(
      'premium-card',
      sizeStyles[size].padding,
      'group'
    )}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className={cn(
            'text-slate-400 uppercase tracking-wide mb-2',
            sizeStyles[size].label
          )}>
            {label}
          </p>
          <div className="flex items-baseline gap-2">
            <p className={cn(
              sizeStyles[size].value,
              variantStyles[variant]
            )}>
              {formatValue()}
            </p>
            {showTrend && trend !== 'neutral' && (
              <span className={cn(
                'text-xs font-semibold',
                trend === 'up' ? 'text-[#00E676]' : 'text-[#FF5252]'
              )}>
                {trend === 'up' ? '↑' : '↓'}
              </span>
            )}
          </div>
        </div>
        {Icon && (
          <div className={cn(
            'p-2.5 rounded-lg border transition-all duration-200',
            iconBgStyles[variant],
            'group-hover:scale-110'
          )}>
            <Icon className={cn(
              sizeStyles[size].icon,
              iconStyles[variant]
            )} />
          </div>
        )}
      </div>
    </div>
  )
}
