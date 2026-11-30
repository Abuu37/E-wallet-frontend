import { useState } from 'react'
import { ChartColumn } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { formatTzs } from '../../shared/lib/money'
import { ErrorState, LoadingState } from '../../shared/ui/controls'
import type { WeeklyDay } from './agentApi'

const PERIODS = [{ key: 'today', label: 'Today', days: 1 }, { key: 'week', label: 'Week', days: 7 }, { key: 'month', label: 'Month', days: 30 }] as const
type Period = (typeof PERIODS)[number]['key']

const dayName = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })
const dayDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const compact = (v: number) => (v >= 1_000_000 ? `${v / 1_000_000}M` : v >= 1000 ? `${v / 1000}k` : String(v))

/** The hover shade behind a day: never wider than a month view's bars, so Today and Week do not get one huge block. */
function SlimCursor({ x = 0, y = 0, width = 0, height = 0 }: { x?: number; y?: number; width?: number; height?: number }) {
  const w = Math.min(width, 26)
  return <rect x={x + (width - w) / 2} y={y} width={w} height={height} rx={4} fill="#F1F5F9" />
}

/** Cash-ins next to customer withdrawals, by day. Always draws the chart, even when nothing happened yet. */
export function WeeklyChart() {
  const [period, setPeriod] = useState<Period>('week')
  const days = PERIODS.find((p) => p.key === period)!.days
  const week = useApi<WeeklyDay[]>((signal) => api('/agent/dashboard/weekly', { query: { days }, signal }), [days], 60_000)
  if (week.loading && !week.data) return <LoadingState />
  if (week.error && !week.data) return <ErrorState error={week.error} onRetry={week.reload} />
  const rows = week.data ?? []
  const data = rows.map((d) => ({ day: period === 'week' ? dayName(d.date) : dayDate(d.date), 'Cash-ins': Number(d.cashInAmount), Withdrawals: Number(d.withdrawalAmount), cashIns: d.cashInCount, withdrawals: d.withdrawalCount }))
  const totalIn = data.reduce((s, d) => s + d['Cash-ins'], 0)
  const totalOut = data.reduce((s, d) => s + d.Withdrawals, 0)
  const count = data.reduce((s, d) => s + d.cashIns + d.withdrawals, 0)
  const span = rows.length === 0 ? '' : rows.length === 1 ? dayDate(rows[0].date) : `${dayDate(rows[0].date)} to ${dayDate(rows[rows.length - 1].date)}`

  return (
    <section aria-label="Cash-ins and withdrawals" className="rounded-2xl border border-line bg-white p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <h2 className="flex items-center gap-2.5 text-[17px] font-bold"><span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-brand-dark"><ChartColumn size={16} /></span>Cash-ins and withdrawals</h2>
          <span className="text-[13px] text-muted">{span}</span>
        </div>
        <div role="group" aria-label="Period" className="flex gap-0.5 rounded-full bg-slate-100 p-[3px]">
          {PERIODS.map((p) => (
            <button key={p.key} type="button" aria-pressed={period === p.key} onClick={() => setPeriod(p.key)}
              className={`h-[34px] shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${period === p.key ? 'bg-brand text-white shadow-sm' : 'text-muted hover:text-ink'}`}>{p.label}</button>
          ))}
        </div>
      </div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <span className="text-[26px] font-extrabold tracking-tight tabular-nums">{formatTzs(totalIn + totalOut, { symbol: false })} <span className="text-[13px] font-semibold tracking-normal text-muted">TZS</span></span>
        <span className="text-[13px] text-muted">{count} transactions · {formatTzs(totalIn, { symbol: false })} in · {formatTzs(totalOut, { symbol: false })} out</span>
      </div>
      <div role="img" aria-label={`Bar chart of cash-ins and withdrawals. ${data.map((d) => `${d.day}: ${d.cashIns} cash-ins, ${d.withdrawals} withdrawals`).join('. ')}`} className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={4}>
            <CartesianGrid vertical={false} stroke="#E2E8F0" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" />
            <YAxis tickLine={false} axisLine={false} fontSize={11} width={44} domain={[0, (max: number) => Math.max(max, 100_000)]} tickFormatter={compact} />
            <Tooltip formatter={(value) => `${formatTzs(Number(value), { symbol: false })} TZS`} cursor={<SlimCursor />} />
            <Legend iconType="circle" />
            <Bar dataKey="Cash-ins" fill="#2563EB" radius={[5, 5, 0, 0]} />
            <Bar dataKey="Withdrawals" fill="#14B8A6" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
