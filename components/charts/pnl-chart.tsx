'use client'

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from 'recharts'
import { ChartDataPoint } from '@/lib/types/trading'

interface PnLChartProps {
  data: ChartDataPoint[]
  title: string
}

export function PnLChart({ data, title }: PnLChartProps) {
  const totalPnL = data.reduce((sum, d) => sum + d.value, 0)
  const positiveCount = data.filter(d => d.value >= 0).length
  const negativeCount = data.length - positiveCount

  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fill: '#64748B', fontSize: 11 }}
            axisLine={{ stroke: '#1E293B' }}
            tickLine={false}
            minTickGap={30}
          />
          <YAxis
            tick={{ fill: '#64748B', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(value) => `$${value >= 1000 || value <= -1000 ? `${(value / 1000).toFixed(1)}K` : value.toFixed(0)}`}
            width={56}
          />
          <ReferenceLine y={0} stroke="#475569" />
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
            formatter={(value: number) => [`$${value.toFixed(2)}`, title]}
            cursor={{ fill: '#1E293B40' }}
          />
          <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={48}>
            {data.map((entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={entry.value >= 0 ? '#00E676' : '#FF5252'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
