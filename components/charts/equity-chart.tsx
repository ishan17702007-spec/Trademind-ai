'use client'

import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts'
import { ChartDataPoint } from '@/lib/types/trading'

interface EquityChartProps {
  data: ChartDataPoint[]
}

export function EquityChart({ data }: EquityChartProps) {
  const isPositive = data.length > 0 && data[data.length - 1]?.value >= 0
  const strokeColor = isPositive ? '#00E676' : '#FF5252'

  return (
    <div className="h-[340px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="equityGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={0.35} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fill: '#64748B', fontSize: 11 }}
            axisLine={{ stroke: '#1E293B' }}
            tickLine={false}
            minTickGap={40}
          />
          <YAxis
            tick={{ fill: '#64748B', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(value) => `$${value >= 1000 ? `${(value / 1000).toFixed(1)}K` : value.toFixed(0)}`}
            width={56}
          />
          <ReferenceLine y={0} stroke="#334155" strokeDasharray="2 2" />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0F172A',
              border: '1px solid #334155',
              borderRadius: '10px',
              color: '#F1F5F9',
              fontSize: '13px',
              boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
            }}
            labelStyle={{ color: '#94A3B8', fontSize: '11px', marginBottom: '4px' }}
            formatter={(value: number) => [`$${value.toFixed(2)}`, 'Equity']}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={strokeColor}
            strokeWidth={2.5}
            fillOpacity={1}
            fill="url(#equityGradient)"
            dot={false}
            activeDot={{ r: 5, strokeWidth: 0, fill: strokeColor }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
