import { ArrowLeftRight, CalendarDays, Coins, Droplet, Plus, Receipt } from 'lucide-react'
import { Link } from 'react-router-dom'
import { sortRows, useSort } from '../../shared/lib/sorting'
import { SortHeader } from '../../shared/ui/ColumnFilter'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { formatTzs } from '../../shared/lib/money'
import { EmptyState, ErrorState, LoadingState } from '../../shared/ui/controls'
import { TableCard } from '../../shared/ui/console'
import { txLabel } from '../console/transactions/txShared'
import { LiveWithdrawals } from './LiveWithdrawals'
import { WeeklyChart } from './WeeklyChart'

type Amount = number | string
export interface AgentOverview {
  agentProfile: { agentCode: string; businessName: string; status: string }
  summary: { totalFloatBalance: Amount; totalCommissionBalance: Amount; totalTransactions: number; floatHealth: string }
  wallets: { floatAccount: { accountNumber: string; balance: Amount; floatHealth: string }; commissionAccount: { accountNumber: string; balance: Amount } }
  todaySummary: { commissionEarnedToday: Amount; totalTransactionsCount: number; cashInVolume: Amount; cashInCount: number; cashOutVolume: Amount; cashOutCount: number }
  recentTransactions: { internalReference: string; type: string; customerName: string; customerAccount: string; fromName: string; fromAccount: string; toName: string; toAccount: string; amount: Amount; commissionEarned: Amount | null; status: string; createdAt: string }[]
}

const HEALTH_TONE: Record<string, string> = { HEALTHY: 'bg-teal-50 text-teal-800', LOW: 'bg-amber-50 text-amber-800', CRITICAL: 'bg-rose-50 text-rose-800' }
const TYPE_CHIP = (type: string) => (type === 'CASH_IN' || type.endsWith('TOPUP') ? 'bg-teal-100 text-teal-800' : 'bg-slate-100 text-ink')
const TYPE_TEXT = (type: string) => (type === 'CASH_IN' ? 'Cash-in' : type === 'CASH_OUT' ? 'Withdrawal' : txLabel(type))

const BTN_PRIMARY = 'inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-bold text-white no-underline hover:bg-brand-dark focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300'
const BTN_SECONDARY = 'inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-ink no-underline transition-colors hover:border-brand hover:bg-blue-50 hover:text-brand-dark focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200'

const SORT: Record<string, (t: AgentOverview['recentTransactions'][number]) => string | number | null> = {
  time: (t) => Date.parse(t.createdAt), type: (t) => t.type, from: (t) => t.fromName, to: (t) => t.toName, amount: (t) => Number(t.amount),
  commission: (t) => Number(t.commissionEarned ?? 0), ref: (t) => t.internalReference,
}

export default function AgentHome() {
  const state = useApi<AgentOverview>((signal) => api('/agent/dashboard/overview', { signal }), [], 30_000)
  const sort = useSort()
  if (state.loading && !state.data) return <LoadingState label="Loading your dashboard…" />
  if (state.error && !state.data) return <ErrorState error={state.error} onRetry={state.reload} />
  const d = state.data!

  const ICON = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand'
  const CARD = 'flex items-start justify-between gap-3 rounded-2xl border border-line bg-white p-5'
  const rows = sortRows(d.recentTransactions, sort.sort, SORT)

  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-extrabold tracking-tight">Dashboard</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/agent/float" className={BTN_SECONDARY}><Plus aria-hidden="true" size={16} />Top up float</Link>
          <Link to="/agent/cash-in" className={BTN_PRIMARY}><Plus aria-hidden="true" size={16} />New cash-in</Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <section aria-label="Float" className={CARD}>
          <div className="flex min-w-0 flex-col gap-1 self-stretch">
            <span className="flex items-center gap-2 text-[13px] font-semibold text-muted">Float
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${HEALTH_TONE[d.wallets.floatAccount.floatHealth] ?? 'bg-slate-100 text-slate-700'}`}>{d.wallets.floatAccount.floatHealth}</span></span>
            <span className="truncate text-xl font-extrabold">{formatTzs(d.wallets.floatAccount.balance, { symbol: false })} <span className="text-xs font-semibold text-muted">TZS</span></span>
            <span className="mt-auto text-xs text-muted">Alert below 100,000</span>
          </div>
          <span className={ICON}><Droplet aria-hidden="true" size={21} /></span>
        </section>
        <section aria-label="Commission wallet" className={CARD}>
          <div className="flex min-w-0 flex-col gap-1 self-stretch">
            <span className="text-[13px] font-semibold text-muted">Commission wallet</span>
            <span className="truncate text-xl font-extrabold text-teal-700">{formatTzs(d.wallets.commissionAccount.balance, { symbol: false })} <span className="text-xs font-semibold text-muted">TZS</span></span>
            <span className="mt-auto text-xs text-muted">{formatTzs(d.todaySummary.commissionEarnedToday, { symbol: false })} commission today</span>
          </div>
          <span className={ICON}><Coins aria-hidden="true" size={21} /></span>
        </section>
        <section aria-label="Total transactions" className={CARD}>
          <div className="flex min-w-0 flex-col gap-1 self-stretch">
            <span className="text-[13px] font-semibold text-muted">Total transactions</span>
            <span className="text-xl font-extrabold">{d.summary.totalTransactions}</span>
            <span className="mt-auto text-xs text-muted">{d.todaySummary.totalTransactionsCount} today</span>
          </div>
          <span className={ICON}><ArrowLeftRight aria-hidden="true" size={21} /></span>
        </section>
        <section aria-label="Today" className={CARD}>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[13px] font-semibold text-muted">Today</span>
            <div className="flex justify-between text-sm"><span>Cash-in · {d.todaySummary.cashInCount}</span><b>{formatTzs(d.todaySummary.cashInVolume, { symbol: false })}</b></div>
            <div className="flex justify-between text-sm"><span>Withdrawals · {d.todaySummary.cashOutCount}</span><b>{formatTzs(d.todaySummary.cashOutVolume, { symbol: false })}</b></div>
            <div className="flex justify-between text-sm"><span>Commission</span><b className="text-teal-700">{formatTzs(d.todaySummary.commissionEarnedToday, { symbol: false })}</b></div>
          </div>
          <span className={ICON}><CalendarDays aria-hidden="true" size={21} /></span>
        </section>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <WeeklyChart />
        <LiveWithdrawals />
      </div>

      <TableCard title="Recent transactions" icon={Receipt} action={<Link to="/agent/transactions" className="text-[13px] font-semibold text-brand-dark no-underline hover:underline">All transactions</Link>}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead><tr className="text-xs text-muted">
              <th className="px-5 font-semibold">#</th>
              <th className="font-semibold"><SortHeader label="Reference" k="ref" sort={sort.sort} onSort={sort.toggle} /></th>
              <th className="font-semibold"><SortHeader label="Type" k="type" sort={sort.sort} onSort={sort.toggle} /></th>
              <th className="font-semibold"><SortHeader label="From" k="from" sort={sort.sort} onSort={sort.toggle} /></th>
              <th className="font-semibold"><SortHeader label="To" k="to" sort={sort.sort} onSort={sort.toggle} /></th>
              <th className="text-right font-semibold"><SortHeader label="Amount (TZS)" k="amount" sort={sort.sort} onSort={sort.toggle} /></th>
              <th className="px-5 text-right font-semibold"><SortHeader label="Commission" k="commission" sort={sort.sort} onSort={sort.toggle} /></th>
            </tr></thead>
            <tbody>
              {rows.map((t, i) => (
                <tr key={t.internalReference} className="border-t border-line">
                  <td className="px-5 text-xs text-muted">{i + 1}</td>
                  <td className="font-mono text-xs text-slate-600">{t.internalReference}</td>
                  <td><span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${TYPE_CHIP(t.type)}`}>{TYPE_TEXT(t.type)}</span></td>
                  <td><b className="block font-semibold">{t.fromName}</b><span className="font-mono text-xs text-muted">{t.fromAccount}</span></td>
                  <td><b className="block font-semibold">{t.toName}</b><span className="font-mono text-xs text-muted">{t.toAccount}</span></td>
                  <td className="text-right font-bold">{formatTzs(t.amount, { symbol: false })}</td>
                  <td className="px-5 text-right font-bold text-teal-700">{t.commissionEarned ? `+${formatTzs(t.commissionEarned, { symbol: false })}` : '0.00'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState title="No transactions yet" description="Your cash-ins appear here." />}
      </TableCard>
    </div>
  )
}
