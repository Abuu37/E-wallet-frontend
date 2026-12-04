import { ArrowDownToLine, ArrowUpFromLine, ChartColumn, Coins, Hash, TrendingUp, Wallet } from 'lucide-react'
import { sortRows, useSort } from '../../shared/lib/sorting'
import { SortHeader } from '../../shared/ui/ColumnFilter'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SlimCursor } from '../../shared/ui/SlimCursor'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { downloadCsv } from '../../shared/lib/csv'
import { dayInDar, formatDate, formatDateTime, formatTime, lastDays, todayInDar } from '../../shared/lib/dates'
import { amountOf, formatCompact, formatTzs, sumAmounts } from '../../shared/lib/money'
import { Button, EmptyState, ErrorState, LoadingState } from '../../shared/ui/controls'
import { MyStatementButton } from '../../shared/ui/MyStatementButton'
import { DateField, ExportButton, FilterBar, KpiRow, PageHeader, PersonCell, SearchField, SelectField, TableCard } from '../../shared/ui/console'
import { rowProps } from '../../shared/ui/rowProps'
import { counterparty, typeLabel, useAgentTransactions, type AgentTx } from './agentTx'
import { TransactionPanel } from './AgentTransactions'
import type { AgentOverview } from './AgentHome'

const PAGE = 10
const RANGES = [7, 14, 30]

export default function AgentCommission() {
  const txs = useAgentTransactions()
  const overview = useApi<AgentOverview>((signal) => api('/agent/dashboard/overview', { signal }), [], 30_000)
  const [days, setDays] = useState(14)
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const [date, setDate] = useState('')
  const [page, setPage] = useState(0)
  const sort = useSort()
  const [openRef, setOpenRef] = useState<string | null>(null)
  const reset = (set: (v: string) => void) => (v: string) => { set(v); setPage(0) }

  const own = useMemo(() => overview.data ? [overview.data.wallets.floatAccount.accountNumber, overview.data.wallets.commissionAccount.accountNumber] : [], [overview.data])
  // Rows that earned commission, completed only. The server returns the agent's own transactions.
  const earning = useMemo(() => (txs.data?.transactions ?? []).filter((t) => t.status === 'COMPLETED' && Number(amountOf(t.commission)) > 0), [txs.data])

  const chart = useMemo(() => {
    const byDay = new Map<string, string[]>()
    earning.forEach((t) => { const k = dayInDar(t.createdAt); byDay.set(k, [...(byDay.get(k) ?? []), amountOf(t.commission)]) })
    return lastDays(days).map((d) => ({ day: d, label: d.slice(8), commission: Number(sumAmounts(byDay.get(d) ?? [])) }))
  }, [earning, days])

  const month = todayInDar().slice(0, 7)
  const thisMonth = earning.filter((t) => dayInDar(t.createdAt).startsWith(month))
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return earning.filter((t) => {
      const c = counterparty(t, own)
      return (!type || t.type === type) && (!date || dayInDar(t.createdAt) === date) && (!q || [t.reference, c.name, c.account].some((v) => v.toLowerCase().includes(q)))
    })
  }, [earning, own, search, type, date])
  const SORT: Record<string, (t: (typeof earning)[number]) => string | number | null> = {
    ref: (t) => t.reference, type: (t) => typeLabel(t.type), customer: (t) => counterparty(t, own).name,
    amount: (t) => Number(amountOf(t.amount)), earned: (t) => Number(amountOf(t.commission)), date: (t) => Date.parse(t.createdAt),
  }
  const sorted = sortRows(rows, sort.sort, SORT)
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const shown = sorted.slice(page * PAGE, page * PAGE + PAGE)

  if ((txs.loading && !txs.data) || (overview.loading && !overview.data)) return <LoadingState />
  if (overview.error && !overview.data) return <ErrorState error={overview.error} onRetry={overview.reload} />
  if (txs.error && !txs.data) return <ErrorState error={txs.error} onRetry={txs.reload} />
  const o = overview.data!
  const chartTotal = sumAmounts(chart.map((c) => c.commission))

  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <PageHeader title="Commission" subtitle="What you earn for every cash-in and withdrawal you serve." action={<MyStatementButton account="COMMISSION" surface="Agent portal" />} />

      <KpiRow items={[
        { label: 'Commission wallet', value: formatTzs(o.wallets.commissionAccount.balance, { symbol: false }), unit: 'TZS', sub: 'Available balance', icon: Wallet },
        { label: 'Earned today', value: formatTzs(o.todaySummary.commissionEarnedToday, { symbol: false }), unit: 'TZS', sub: `${o.todaySummary.totalTransactionsCount} transactions today`, icon: Coins },
        { label: 'Earned this month', value: formatTzs(sumAmounts(thisMonth.map((t) => t.commission)), { symbol: false }), unit: 'TZS', sub: 'From your latest transactions', icon: TrendingUp },
        { label: 'Transactions that paid', value: String(earning.length), sub: 'In your latest transactions', icon: Hash },
      ]} />

      <section aria-label="Commission per day" className="rounded-2xl border border-line bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="flex items-center gap-2.5 text-[17px] font-bold"><span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-brand-dark"><ChartColumn size={16} /></span>Commission per day</h2><span className="text-[13px] text-muted">Last {days} days · {formatTzs(chartTotal)}</span></div>
          <div role="group" aria-label="Range" className="relative grid w-60 grid-cols-3 rounded-full border border-line bg-white p-1">
            <span aria-hidden="true" style={{ transform: `translateX(${Math.max(0, RANGES.indexOf(days)) * 100}%)` }}
              className="absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-full bg-brand shadow-sm transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none" />
            {RANGES.map((r) => (
              <button key={r} type="button" aria-pressed={days === r} onClick={() => setDays(r)}
                className={`relative z-10 h-8 rounded-full text-[13px] font-bold transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${days === r ? 'text-white' : 'text-slate-600 hover:text-ink'}`}>{r} days</button>
            ))}
          </div>
        </div>
        <div role="img" aria-label={`Bar chart of commission per day for the last ${days} days`} className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart}>
              <CartesianGrid vertical={false} stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={formatCompact} width={40} domain={[0, (max: number) => Math.max(max, 1000)]} />
              <Tooltip labelFormatter={(_, p) => p?.[0]?.payload?.day ?? ''} formatter={(v) => [formatTzs(String(v)), 'Commission']} cursor={<SlimCursor />} />
              <Bar dataKey="commission" fill="#2563EB" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <FilterBar label="Filter commission" active={Boolean(search || type || date)} onClear={() => { setPage(0); setSearch(''); setType(''); setDate('') }}>
        <SearchField id="f-q" value={search} onChange={reset(setSearch)} placeholder="Search by reference or customer" />
        <SelectField id="f-type" label="Type" value={type} onChange={reset(setType)} options={[['', 'All types'], ['CASH_IN', 'Cash-in'], ['CASH_OUT', 'Withdrawal']]} />
        <DateField id="f-date" label="Date" value={date} onChange={reset(setDate)} />
      </FilterBar>

      <TableCard title="Commission history" icon={Coins} action={<ExportButton disabled={rows.length === 0} onClick={() => exportCsv(rows, own)} />}>
        {(
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">#</th><th className="font-semibold"><SortHeader label="Reference" k="ref" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Type" k="type" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Customer" k="customer" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Amount (TZS)" k="amount" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Commission" k="earned" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-5 font-semibold"><SortHeader label="Date" k="date" sort={sort.sort} onSort={sort.toggle} /></th></tr></thead>
                <tbody>
                  {shown.map((t, i) => (
                    <tr key={t.reference} {...rowProps(() => setOpenRef(t.reference), `Open transaction ${t.reference}`)}>
                      <td className="px-5 py-3 text-muted">{page * PAGE + i + 1}</td>
                      <td className="font-mono text-xs">{t.reference}</td>
                      <td><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${t.type === 'CASH_IN' ? 'bg-teal-50 text-teal-800' : 'bg-blue-50 text-brand-dark'}`}>{t.type === 'CASH_IN' ? <ArrowDownToLine aria-hidden="true" size={13} /> : <ArrowUpFromLine aria-hidden="true" size={13} />}{typeLabel(t.type)}</span></td>
                      <td><PersonCell name={counterparty(t, own).name} sub={counterparty(t, own).account} /></td>
                      <td className="text-right">{formatTzs(t.amount, { symbol: false })}</td>
                      <td className="text-right"><span className="rounded-full bg-blue-50 px-2.5 py-1 font-bold text-brand-dark">+{formatTzs(t.commission, { symbol: false })}</span></td>
                      <td className="px-5 text-xs">{formatDate(t.createdAt)}<br /><span className="text-muted">{formatTime(t.createdAt)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 0 && (earning.length === 0 ? <EmptyState title="No commission yet" description="Commission appears here as you serve customers." /> : <EmptyState title="No commission matches these filters." />)}
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm">
              <span className="text-muted">Page {page + 1} of {pages}</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button variant="secondary" size="sm" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          </>
        )}
      </TableCard>

      {openRef && <TransactionPanel reference={openRef} onClose={() => setOpenRef(null)} />}
    </div>
  )
}

function exportCsv(rows: AgentTx[], own: string[]) {
  downloadCsv('my-commission.csv', ['Reference', 'Type', 'Customer', 'Amount (TZS)', 'Commission (TZS)', 'Date'],
    rows.map((t) => [t.reference, typeLabel(t.type), counterparty(t, own).name, amountOf(t.amount), amountOf(t.commission), formatDateTime(t.createdAt)]))
}
