import { ArrowDownToLine, ArrowUpFromLine, Coins, Droplet, FileText, History, Landmark, Send, type LucideIcon } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { formatDate, formatTime } from '../../shared/lib/dates'
import { amountOf, formatTzs } from '../../shared/lib/money'
import { ErrorState, LoadingState } from '../../shared/ui/controls'
import { MyStatementButton } from '../../shared/ui/MyStatementButton'
import { PageHeader, TableCard } from '../../shared/ui/console'
import type { MyTransactionList } from '../customer/types'
import type { AgentOverview } from './AgentHome'
import type { FloatBankSummary, FloatRequestRow } from './agentApi'
import { AgentBankMove } from './AgentBankMove'
import { AgentRequestFloat } from './AgentRequestFloat'

type Tab = 'bank' | 'request' | 'send'
const TABS: [Tab, string, LucideIcon][] = [['bank', 'From bank', Landmark], ['request', 'Request float', FileText], ['send', 'Send to bank', Send]]
const HEALTH_TONE: Record<string, string> = { HEALTHY: 'bg-teal-50 text-teal-800', LOW: 'bg-amber-50 text-amber-800', CRITICAL: 'bg-rose-50 text-rose-800' }
const BADGE: Record<string, string> = { Credited: 'bg-teal-100 text-teal-800', Sent: 'bg-blue-100 text-brand-dark', Done: 'bg-teal-100 text-teal-800', Waiting: 'bg-amber-100 text-amber-800', Rejected: 'bg-red-100 text-red-700', Returned: 'bg-red-100 text-red-700' }

/** A colour and an icon per kind of movement: money in is teal, money out is blue, a request is amber. */
function MovementIcon({ title }: { title: string }) {
  const [Icon, tone] = title.startsWith('Top-up') ? [ArrowDownToLine, 'bg-teal-50 text-teal-700'] : title.startsWith('Float request') ? [FileText, 'bg-amber-50 text-amber-700'] : [ArrowUpFromLine, 'bg-blue-50 text-brand']
  return <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon size={18} /></span>
}

interface Movement { id: string; title: string; detail: string; amount: number | string; badge: string; at: string }

/** Float (A03, A03b, A03c): top up from your bank, request float with a slip, or send money back to your bank. */
export default function AgentFloat() {
  const [tab, setTab] = useState<Tab>('bank')
  const [prefill, setPrefill] = useState('')
  const overview = useApi<AgentOverview>((signal) => api('/agent/dashboard/overview', { signal }), [], 30_000)
  const summary = useApi<FloatBankSummary>((signal) => api('/agent/float/bank-summary', { signal }), [])
  const requests = useApi<{ requests: FloatRequestRow[] }>((signal) => api('/treasury/requests', { query: { size: 50 }, signal }), [], 15_000)
  const moves = useApi<MyTransactionList>((signal) => api('/transactions/me', { query: { size: 30 }, signal }), [], 30_000)

  const { reload: reloadOverview } = overview
  const { reload: reloadSummary } = summary
  const { reload: reloadRequests } = requests
  const { reload: reloadMoves } = moves
  const changed = useCallback(() => { reloadOverview(); reloadSummary(); reloadMoves() }, [reloadOverview, reloadSummary, reloadMoves])

  const all = useMemo(() => requests.data?.requests ?? [], [requests.data])
  const open = all.find((r) => r.status === 'PENDING' && r.requestType === 'TOPUP')

  const movements: Movement[] = useMemo(() => {
    const fromBank: Movement[] = (moves.data?.items ?? []).filter((t) => ['FLOAT_BANK_TOPUP', 'FLOAT_BANK_WITHDRAWAL', 'COMMISSION_BANK_WITHDRAWAL'].includes(t.type)).map((t) => ({
      id: t.referenceNo, at: t.createdAt, amount: t.amount, detail: `${t.counterpartyName} · ${t.referenceNo}`,
      title: t.type === 'FLOAT_BANK_TOPUP' ? 'Top-up from bank' : t.type === 'FLOAT_BANK_WITHDRAWAL' ? 'Float sent to bank' : 'Commission sent to bank',
      badge: t.type === 'FLOAT_BANK_TOPUP' ? 'Credited' : t.status === 'PENDING' ? 'Waiting' : t.status === 'FAILED' ? 'Returned' : 'Sent',
    }))
    const fromRequests: Movement[] = all.filter((r) => r.requestType === 'TOPUP').map((r) => ({
      id: r.requestId, at: r.decidedAt ?? r.createdAt, amount: r.amount, title: 'Float request', detail: `${r.requestRef}${r.status === 'REJECTED' && r.decisionNote ? ` · ${r.decisionNote}` : ''}`,
      badge: r.status === 'PENDING' ? 'Waiting' : r.status === 'APPROVED' ? 'Credited' : 'Rejected',
    }))
    return [...fromBank, ...fromRequests].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10)
  }, [moves.data, all])

  if ((overview.loading && !overview.data) || (summary.loading && !summary.data)) return <LoadingState />
  if (overview.error && !overview.data) return <ErrorState error={overview.error} onRetry={overview.reload} />

  const d = overview.data!
  const floatBalance = Number(amountOf(d.wallets.floatAccount.balance))
  const commissionBalance = Number(amountOf(d.wallets.commissionAccount.balance))
  const cap = Number(amountOf(summary.data?.dailyCap ?? 0))
  const used = Number(amountOf(summary.data?.usedToday ?? 0))
  const left = Number(amountOf(summary.data?.leftToday ?? 0))
  const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0

  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <PageHeader title="Float" subtitle="Top up your float, or send money back to your bank." action={<MyStatementButton account="FLOAT" surface="Agent portal" />} />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <section aria-label="Float balance" className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-white p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="flex items-center gap-2 text-[13px] font-semibold text-muted">Float balance
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${HEALTH_TONE[d.wallets.floatAccount.floatHealth] ?? 'bg-slate-100 text-slate-700'}`}>{d.wallets.floatAccount.floatHealth}</span></span>
            <span className="truncate text-xl font-extrabold">{formatTzs(floatBalance, { symbol: false })} <span className="text-xs font-semibold text-muted">TZS</span></span>
            <span className="text-xs text-muted">Alert below 100,000 TZS</span>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand"><Droplet aria-hidden="true" size={21} /></span>
        </section>
        <section aria-label="Bank top-ups today" className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-white p-5">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[13px] font-semibold text-muted">Bank top-ups today</span>
            <span className="truncate text-xl font-extrabold">{formatTzs(used, { symbol: false })} <span className="text-xs font-semibold text-muted">TZS</span></span>
            <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Daily bank top-up limit used" className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
            <span className="text-xs text-muted">{formatTzs(left, { symbol: false })} left of {formatTzs(cap, { symbol: false })} a day</span>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand"><Landmark aria-hidden="true" size={21} /></span>
        </section>
        <section aria-label="Commission wallet" className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-white p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[13px] font-semibold text-muted">Commission wallet</span>
            <span className="truncate text-xl font-extrabold text-teal-700">{formatTzs(commissionBalance, { symbol: false })} <span className="text-xs font-semibold text-muted">TZS</span></span>
            <span className="text-xs text-muted">Send it to your bank from the Send to bank tab</span>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand"><Coins aria-hidden="true" size={21} /></span>
        </section>
      </div>

      <div role="tablist" aria-label="Float actions" className="relative grid w-full grid-cols-3 rounded-full border border-line bg-white p-1 sm:w-[34rem]">
        {/* The blue pill slides to the chosen action. */}
        <span aria-hidden="true" style={{ transform: `translateX(${TABS.findIndex(([id]) => id === tab) * 100}%)` }}
          className="absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-full bg-brand shadow-sm transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none" />
        {TABS.map(([id, label, Icon]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`relative z-10 inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-[13px] font-bold transition-colors duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${tab === id ? 'text-white' : 'text-slate-600 hover:text-ink'}`}>
            <Icon aria-hidden="true" size={16} />{label}
          </button>
        ))}
      </div>

      {tab === 'bank' && (
        <div className="max-w-xl"><AgentBankMove kind="topup" floatBalance={floatBalance} commissionBalance={commissionBalance} summary={summary.data} onChanged={changed}
          onRequestRest={(rest) => { setPrefill(String(Math.round(rest))); setTab('request') }} /></div>
      )}
      {tab === 'request' && <AgentRequestFloat key={prefill} prefillAmount={prefill} openRequest={open} onSent={() => { reloadRequests(); changed() }} />}
      {tab === 'send' && <div className="max-w-xl"><AgentBankMove kind="send" floatBalance={floatBalance} commissionBalance={commissionBalance} onChanged={changed} /></div>}

      <TableCard title="Recent float movements" icon={History}>
        {movements.length === 0 ? <p className="px-5 py-4 text-sm text-muted">No float movements yet. Top-ups, requests and payouts to your bank show here.</p> : (
          <ul className="px-5 pb-2">
            {movements.map((m, i) => (
              <li key={m.id} className={`flex items-center gap-3 py-3 ${i > 0 ? 'border-t border-slate-100' : ''}`}>
                <MovementIcon title={m.title} />
                <span className="flex min-w-0 flex-1 flex-col"><b className="text-[15px]">{m.title}</b><span className="truncate text-[13px] text-slate-600">{formatDate(m.at)} {formatTime(m.at)} · {m.detail}</span></span>
                <b className="text-[15px]">{formatTzs(m.amount, { symbol: false })}</b>
                <span className={`w-[78px] rounded-full px-2.5 py-1 text-center text-xs font-bold ${BADGE[m.badge] ?? 'bg-slate-100 text-slate-700'}`}>{m.badge}</span>
              </li>
            ))}
          </ul>
        )}
      </TableCard>
    </div>
  )
}
