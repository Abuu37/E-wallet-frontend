import { ArrowDown, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Banknote, CalendarDays, Clock, Coins, Copy, Download, Droplet, Hash, Landmark, Phone, Receipt, Send, Store, User, type LucideIcon } from 'lucide-react'
import { sortRows, useSort } from '../../shared/lib/sorting'
import { SortHeader } from '../../shared/ui/ColumnFilter'
import { RowMenu } from '../../shared/ui/RowMenu'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { formatDate, formatDateTime, formatTime } from '../../shared/lib/dates'
import { formatTzs } from '../../shared/lib/money'
import { Button, EmptyState, ErrorState, LoadingState } from '../../shared/ui/controls'
import { DateField, FilterBar, KpiRow, PageHeader, SearchField, SelectField, TableCard } from '../../shared/ui/console'
import { rowProps } from '../../shared/ui/rowProps'
import { SidePanel, StatusBadge } from '../../shared/ui/SidePanel'
import { toast } from '../../shared/ui/toast'
import { txLabel } from '../console/transactions/txShared'
import { TILL_TYPE_LABEL, type TillTx, type TillTxPage } from './agentApi'
import { downloadReceiptPdf, type ReceiptAgent } from './receiptPdf'

const PAGE = 10
const CHIP = (type: string) => (type === 'CASH_IN' || type.endsWith('TOPUP') ? 'bg-teal-100 text-teal-800' : 'bg-slate-100')
const typeText = (type: string) => TILL_TYPE_LABEL[type] ?? txLabel(type)

/** Transactions (A06): every cash-in the agent made and every withdrawal paid at their till. */
const SORT: Record<string, (t: TillTx) => string | number | null> = {
  ref: (t) => t.reference, type: (t) => t.type, from: (t) => t.fromName, to: (t) => t.toName,
  amount: (t) => Number(t.amount), earned: (t) => Number(t.commission), status: (t) => t.status, date: (t) => Date.parse(t.createdAt),
}

export default function AgentTransactions() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const sort = useSort()
  const [type, setType] = useState('')
  const [date, setDate] = useState('')
  const [page, setPage] = useState(0)
  const openRef = params.get('ref')

  // Wait a moment after typing before asking the server.
  useEffect(() => { const t = window.setTimeout(() => { setQ(search.trim()); setPage(0) }, 300); return () => window.clearTimeout(t) }, [search])

  const list = useApi<TillTxPage>((signal) => api('/agent/transactions', { query: { type, from: date, to: date, q, page, size: PAGE }, signal }), [type, date, q, page], 30_000)
  const reset = (set: (v: string) => void) => (v: string) => { set(v); setPage(0) }

  if (list.loading && !list.data) return <LoadingState />
  if (list.error && !list.data) return <ErrorState error={list.error} onRetry={list.reload} />
  const data = list.data!
  const total = data.totalElements
  const pages = Math.max(1, Math.ceil(total / PAGE))
  const k = data.kpis

  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <PageHeader title="Transactions" subtitle="Cash-ins, withdrawals, float top-ups and money sent to your bank."
        action={<Link to="/agent/cash-in" className="inline-flex h-9 items-center rounded-full bg-brand px-4 text-sm font-bold text-white no-underline hover:bg-brand-dark">New cash-in</Link>} />

      <KpiRow items={[
        { label: 'Total transactions', value: String(k.totalCount), sub: 'all time', icon: ArrowLeftRight },
        { label: 'Total cash-ins', value: String(k.cashIns), sub: 'customers served', icon: ArrowDownToLine },
        { label: 'Total withdrawals', value: String(k.withdrawals), sub: 'paid at your till', icon: ArrowUpFromLine },
        { label: 'Pending transactions', value: String(k.pending), sub: k.pending ? 'waiting' : 'none waiting', icon: Clock },
      ]} />

      <FilterBar label="Filter transactions" active={Boolean(search || type || date)} onClear={() => { setPage(0); setSearch(''); setQ(''); setType(''); setDate('') }}>
        <SearchField id="f-q" value={search} onChange={setSearch} placeholder="Search by reference, customer or account" />
        <SelectField id="f-type" label="Type" value={type} onChange={reset(setType)} options={[['', 'All types'], ['CASH_IN', 'Cash-in'], ['CASH_OUT', 'Withdrawal'], ['FLOAT', 'Float top-up'], ['BANK', 'Sent to bank']]} />
        <DateField id="f-date" label="Date" value={date} onChange={reset(setDate)} />
      </FilterBar>

      <TableCard title="Transactions" icon={Receipt} >
        {(
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold"><SortHeader label="Reference" k="ref" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Type" k="type" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="From" k="from" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="To" k="to" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Amount (TZS)" k="amount" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Commission" k="earned" sort={sort.sort} onSort={sort.toggle} /></th><th className="pl-4 font-semibold"><SortHeader label="Status" k="status" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Date" k="date" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-5 text-center font-semibold">Action</th></tr></thead>
                <tbody>
                  {sortRows(data.items, sort.sort, SORT).map((t) => (
                    <tr key={t.reference} {...rowProps(() => setParams({ ref: t.reference }), `Open transaction ${t.reference}`)}>
                      <td className="px-5 py-3 font-mono text-xs font-bold">{t.reference}</td>
                      <td><span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${CHIP(t.type)}`}>{typeText(t.type)}</span></td>
                      <td><b className="block font-semibold">{t.fromName}</b><span className="font-mono text-xs text-muted">{t.fromAccount}</span></td>
                      <td><b className="block font-semibold">{t.toName}</b><span className="font-mono text-xs text-muted">{t.toAccount}</span></td>
                      <td className="text-right font-bold">{formatTzs(t.amount, { symbol: false })}</td>
                      <td className="text-right font-bold text-teal-700">{Number(t.commission) > 0 ? `+${formatTzs(t.commission, { symbol: false })}` : '0.00'}</td>
                      <td className="pl-4"><StatusBadge status={t.status} /></td>
                      <td className="whitespace-nowrap text-xs">{formatDate(t.createdAt)}<br /><span className="text-muted">{formatTime(t.createdAt)}</span></td>
                    <td className="px-5 text-center"><RowMenu label={t.reference} items={[{ label: 'View details', onSelect: () => setParams({ ref: t.reference }) }]} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.items.length === 0 && <EmptyState title={search || type || date ? 'No transactions match these filters.' : 'No transactions yet'} description={search || type || date ? undefined : 'Cash-ins, withdrawals and float top-ups show here.'} />}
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

      {openRef && <TransactionPanel reference={openRef} onClose={() => setParams({})} />}
    </div>
  )
}

type Theme = { hero: string; icon: LucideIcon; fromIcon: LucideIcon; toIcon: LucideIcon }
/** Colour and icons by kind of transaction, so a glance tells a cash-in from a top-up from a payout. */
function themeOf(type: string): Theme {
  if (type === 'CASH_IN') return { hero: 'from-teal-600 to-teal-800', icon: ArrowDownToLine, fromIcon: Store, toIcon: User }
  if (type === 'CASH_OUT') return { hero: 'from-indigo-600 to-indigo-800', icon: ArrowUpFromLine, fromIcon: User, toIcon: Store }
  if (type.endsWith('TOPUP')) return { hero: 'from-blue-600 to-blue-800', icon: Droplet, fromIcon: Landmark, toIcon: Store }
  if (type.includes('WITHDRAWAL')) return { hero: 'from-slate-700 to-slate-900', icon: Send, fromIcon: Store, toIcon: Landmark }
  return { hero: 'from-blue-600 to-blue-800', icon: ArrowLeftRight, fromIcon: Landmark, toIcon: Store }
}

function Party({ caption, name, account, Icon, tone }: { caption: string; name: string; account: string; Icon: LucideIcon; tone: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon aria-hidden="true" size={20} /></span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[11px] font-bold uppercase tracking-wide text-muted">{caption}</span>
        <b className="truncate text-[15px]">{name || '—'}</b>
        <span className="font-mono text-xs text-muted">{account}</span>
      </span>
    </div>
  )
}

function Line({ icon: Icon, tone, label, value, strong }: { icon: LucideIcon; tone: string; label: string; value: ReactNode; strong?: string }) {
  return (
    <div className="flex items-center gap-3 py-2.5 text-sm">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon aria-hidden="true" size={16} /></span>
      <span className="flex-1 text-muted">{label}</span>
      <b className={`text-right ${strong ?? ''}`}>{value}</b>
    </div>
  )
}

/** The full detail for one transaction. The receipt downloads as a PDF with the WalletPesa letterhead. */
export function TransactionPanel({ reference, onClose }: { reference: string; onClose: () => void }) {
  const detail = useApi<TillTx>((signal) => api(`/agent/transactions/${encodeURIComponent(reference)}`, { signal }), [reference])
  const [saving, setSaving] = useState(false)
  const t = detail.data

  async function copy() {
    try { await navigator.clipboard.writeText(reference); toast.success('Reference copied', { description: reference }) } catch { toast.error('Could not copy', { description: 'Select it and copy by hand.' }) }
  }
  async function download(tx: TillTx) {
    setSaving(true)
    try {
      let agent: ReceiptAgent | null = null
      try {
        const o = await api<{ agentProfile: { businessName: string; agentCode: string } }>('/agent/dashboard/overview')
        agent = { businessName: o.agentProfile.businessName, agentCode: o.agentProfile.agentCode }
      } catch { /* the receipt is still valid without the agent line */ }
      await downloadReceiptPdf(tx, agent, typeText(tx.type))
      toast.success('Receipt saved', { description: `${tx.reference}.pdf` })
    } catch { toast.error('Could not create the receipt', { description: 'Please try again.' }) } finally { setSaving(false) }
  }

  const th = t ? themeOf(t.type) : null
  const HeroIcon = th?.icon ?? ArrowLeftRight

  return (
    <SidePanel open title={t ? `${formatTzs(t.amount)}` : 'Transaction'} subtitle={`${reference}${t ? ` · ${typeText(t.type)}` : ''}`} onClose={onClose}
      footer={t ? <div className="flex gap-2"><Button variant="secondary" onClick={() => void copy()}><Copy aria-hidden="true" size={16} /> Copy reference</Button><Button loading={saving} onClick={() => void download(t)}><Download aria-hidden="true" size={16} /> Download receipt (PDF)</Button></div> : undefined}>
      {detail.loading && !t ? <LoadingState /> : detail.error && !t ? <ErrorState error={detail.error} onRetry={detail.reload} /> : t && th && (
        <div className="flex flex-col gap-4">
          <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${th.hero} p-5 text-white`}>
            <HeroIcon aria-hidden="true" size={96} className="absolute -right-4 -top-3 text-white/10" />
            <div className="relative flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20"><HeroIcon aria-hidden="true" size={18} /></span>
                <span className="text-sm font-semibold text-white/90">{typeText(t.type)}</span>
                <span className="ml-auto"><StatusBadge status={t.status} /></span>
              </div>
              <b className="text-[32px] font-extrabold leading-none tracking-tight">{formatTzs(t.amount, { symbol: false })} <span className="text-base font-semibold text-white/80">TZS</span></b>
              <span className="flex items-center gap-1.5 text-[13px] text-white/80"><CalendarDays aria-hidden="true" size={14} />{formatDateTime(t.createdAt)}</span>
            </div>
          </div>

          <div className="flex flex-col items-stretch">
            <Party caption="From" name={t.fromName} account={t.fromAccount} Icon={th.fromIcon} tone="bg-blue-50 text-brand" />
            <span className="z-10 -my-2 flex justify-center"><span className="flex h-7 w-7 items-center justify-center rounded-full border border-line bg-white text-brand shadow-sm"><ArrowDown aria-hidden="true" size={14} /></span></span>
            <Party caption="To" name={t.toName} account={t.toAccount} Icon={th.toIcon} tone="bg-teal-50 text-teal-700" />
          </div>

          <div className="rounded-2xl border border-line bg-white px-4 py-1.5">
            <Line icon={Banknote} tone="bg-blue-50 text-brand" label="Amount" value={formatTzs(t.amount)} />
            <div className="border-t border-line"><Line icon={Receipt} tone="bg-amber-50 text-amber-700" label="Customer fee" value={formatTzs(t.customerFee)} /></div>
            <div className="border-t border-line"><Line icon={Coins} tone="bg-teal-50 text-teal-700" label="Commission" value={formatTzs(t.commission)} strong="text-teal-700" /></div>
          </div>

          <div className="rounded-2xl bg-surface px-4 py-1.5">
            <Line icon={Hash} tone="bg-white text-slate-600" label="Reference" value={<span className="font-mono text-xs">{t.reference}</span>} />
            {t.customerPhone && <div className="border-t border-line"><Line icon={Phone} tone="bg-white text-slate-600" label="Phone" value={t.customerPhone} /></div>}
          </div>
          <p className="text-xs text-muted">Keep this reference if a customer asks about this transaction.</p>
        </div>
      )}
    </SidePanel>
  )
}
