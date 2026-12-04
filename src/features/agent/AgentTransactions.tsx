import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Clock, Droplet, Landmark, Plus, Receipt, type LucideIcon } from 'lucide-react'
import { sortRows, useSort } from '../../shared/lib/sorting'
import { SortHeader } from '../../shared/ui/ColumnFilter'
import { RowMenu } from '../../shared/ui/RowMenu'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { dayInDar, formatDate, formatTime } from '../../shared/lib/dates'
import { formatTzs } from '../../shared/lib/money'
import { Button, EmptyState, ErrorState, LoadingState } from '../../shared/ui/controls'
import { DateField, FilterBar, KpiRow, PageHeader, SearchField, SelectField, TableCard } from '../../shared/ui/console'
import { rowProps } from '../../shared/ui/rowProps'
import { SidePanel, StatusBadge } from '../../shared/ui/SidePanel'
import { txLabel } from '../console/transactions/txShared'
import { TILL_TYPE_LABEL, type FloatRequestRow, type TillTx, type TillTxPage } from './agentApi'
import type { ReceiptData } from '../../shared/lib/receiptPdf'
import { MyStatementButton } from '../../shared/ui/MyStatementButton'
import { TxDrawerBody, TxDrawerFooter, TxIcon } from '../../shared/ui/TxDrawer'

const PAGE = 10
/** An icon tile per kind: money into the customer or the float is teal, money out is blue. */
function kindOf(type: string): { Icon: LucideIcon; tone: string } {
  if (type === 'FLOAT_REQUEST') return { Icon: Droplet, tone: 'bg-amber-50 text-amber-700' }
  if (type === 'CASH_IN') return { Icon: ArrowDownToLine, tone: 'bg-teal-50 text-teal-700' }
  if (type.endsWith('TOPUP')) return { Icon: Droplet, tone: 'bg-teal-50 text-teal-700' }
  if (type.includes('BANK')) return { Icon: Landmark, tone: 'bg-blue-50 text-brand' }
  return { Icon: ArrowUpFromLine, tone: 'bg-blue-50 text-brand' }
}
/** A float request waiting for staff is not a ledger transaction yet, so it is shown from the treasury request itself. */
const FLOAT_REQUEST = 'FLOAT_REQUEST'
const typeText = (type: string) => type === FLOAT_REQUEST ? 'Float request' : TILL_TYPE_LABEL[type] ?? txLabel(type)
function requestRow(r: FloatRequestRow): TillTx {
  return {
    reference: r.requestRef, type: FLOAT_REQUEST, customerName: '', customerPhone: '', customerAccount: '',
    fromName: 'Bank slip', fromAccount: r.externalReference ?? '', toName: 'Your float', toAccount: '',
    amount: r.amount, customerFee: 0, commission: 0, status: r.status, createdAt: r.createdAt,
  }
}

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
  const navigate = useNavigate()

  // Wait a moment after typing before asking the server.
  useEffect(() => { const t = window.setTimeout(() => { setQ(search.trim()); setPage(0) }, 300); return () => window.clearTimeout(t) }, [search])

  const list = useApi<TillTxPage>((signal) => api('/agent/transactions', { query: { type, from: date, to: date, q, page, size: PAGE }, signal }), [type, date, q, page], 30_000)
  // Float requests still waiting for a staff member (an agent has at most one open at a time).
  const waiting = useApi<{ requests: FloatRequestRow[] }>((signal) => api('/agent/float/requests', { query: { status: 'PENDING', size: 10 }, signal }), [], 30_000)
  const reset = (set: (v: string) => void) => (v: string) => { set(v); setPage(0) }

  if (list.loading && !list.data) return <LoadingState />
  if (list.error && !list.data) return <ErrorState error={list.error} onRetry={list.reload} />
  const data = list.data!
  const total = data.totalElements
  const pages = Math.max(1, Math.ceil(total / PAGE))
  const k = data.kpis
  const openRequests = (waiting.data?.requests ?? []).filter((r) => r.requestType === 'TOPUP')
  const needle = q.toLowerCase()
  // Shown on the first page, above the transactions, when the filters let them through.
  const pendingRows = page !== 0 || !['', 'FLOAT'].includes(type) ? [] : openRequests
    .filter((r) => !date || dayInDar(r.createdAt) === date)
    .filter((r) => !needle || r.requestRef.toLowerCase().includes(needle) || (r.externalReference ?? '').toLowerCase().includes(needle))
    .map(requestRow)
  const pendingCount = k.pending + openRequests.length

  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <PageHeader title="Transactions" subtitle="Cash-ins, withdrawals, float top-ups and money sent to your bank."
        action={<div className="flex flex-wrap items-center gap-2"><MyStatementButton choose surface="Agent portal" from={date} to={date} /><Link to="/agent/cash-in" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-bold text-white no-underline hover:bg-brand-dark"><Plus aria-hidden="true" size={16} />New cash-in</Link></div>} />

      <KpiRow items={[
        { label: 'Total transactions', value: String(k.totalCount), sub: 'all time', icon: ArrowLeftRight },
        { label: 'Total cash-ins', value: String(k.cashIns), sub: 'customers served', icon: ArrowDownToLine },
        { label: 'Total withdrawals', value: String(k.withdrawals), sub: 'paid at your till', icon: ArrowUpFromLine },
        { label: 'Pending transactions', value: String(pendingCount), sub: pendingCount ? (openRequests.length ? 'float request waiting for staff' : 'waiting') : 'none waiting', icon: Clock },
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
                <tbody className="[&>tr]:border-t [&>tr]:border-slate-100 [&>tr]:transition-colors [&>tr:hover]:bg-blue-50/40">
                  {[...pendingRows, ...sortRows(data.items, sort.sort, SORT)].map((t) => { const isRequest = t.type === FLOAT_REQUEST; const open = () => isRequest ? navigate('/agent/float') : setParams({ ref: t.reference }); return (
                    <tr key={t.reference} {...rowProps(open, isRequest ? `Open float request ${t.reference}` : `Open transaction ${t.reference}`)}>
                      <td className="px-5 py-3 font-mono text-xs font-bold">{t.reference}</td>
                      <td>{(() => { const { Icon, tone } = kindOf(t.type); return <span className="flex items-center gap-2 text-[13px] font-semibold leading-tight"><span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon size={17} /></span>{typeText(t.type)}</span> })()}</td>
                      <td><b className="block font-semibold">{t.fromName}</b><span className="font-mono text-xs text-muted">{t.fromAccount}</span></td>
                      <td><b className="block font-semibold">{t.toName}</b><span className="font-mono text-xs text-muted">{t.toAccount}</span></td>
                      <td className="text-right font-bold">{formatTzs(t.amount, { symbol: false })}</td>
                      <td className="text-right">{Number(t.commission) > 0 ? <span className="rounded-full bg-blue-50 px-2.5 py-1 font-bold text-brand-dark">+{formatTzs(t.commission, { symbol: false })}</span> : <span className="text-muted">0.00</span>}</td>
                      <td className="pl-4"><StatusBadge status={t.status} /></td>
                      <td className="whitespace-nowrap text-xs">{formatDate(t.createdAt)}<br /><span className="text-muted">{formatTime(t.createdAt)}</span></td>
                    <td className="px-5 text-center"><RowMenu label={t.reference} items={[{ label: isRequest ? 'Open on the Float page' : 'View details', onSelect: open }]} /></td>
                    </tr>
                  ) })}
                </tbody>
              </table>
            </div>
            {data.items.length === 0 && pendingRows.length === 0 && <EmptyState title={search || type || date ? 'No transactions match these filters.' : 'No transactions yet'} description={search || type || date ? undefined : 'Cash-ins, withdrawals and float top-ups show here.'} />}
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

/** The full detail for one transaction. The receipt downloads as a PDF with the WalletPesa letterhead. */
export function TransactionPanel({ reference, onClose }: { reference: string; onClose: () => void }) {
  const detail = useApi<TillTx>((signal) => api(`/agent/transactions/${encodeURIComponent(reference)}`, { signal }), [reference])
  const t = detail.data

  async function receipt(tx: TillTx): Promise<ReceiptData> {
    let extra: ReceiptData['extra']
    try {
      const o = await api<{ agentProfile: { businessName: string; agentCode: string } }>('/agent/dashboard/overview')
      extra = { label: 'Agent', value: `${o.agentProfile.businessName} (${o.agentProfile.agentCode})` }
    } catch { /* the receipt is still valid without the agent line */ }
    return { reference: tx.reference, typeLabel: typeText(tx.type), status: tx.status, createdAt: tx.createdAt, amount: tx.amount, fee: tx.customerFee, commission: tx.commission,
      commissionLabel: 'Your commission', fromName: tx.fromName, fromAccount: tx.fromAccount, toName: tx.toName, toAccount: tx.toAccount, surface: 'Agent portal', extra }
  }

  return (
    <SidePanel open title={reference} onClose={onClose} leading={t ? <TxIcon type={t.type} /> : undefined}
      footer={t ? <TxDrawerFooter reference={t.reference} receipt={() => receipt(t)} surface="Agent portal" /> : undefined}>
      {detail.loading && !t ? <LoadingState compact /> : detail.error && !t ? <ErrorState error={detail.error} onRetry={detail.reload} /> : t && (
        <div className="flex flex-col gap-4">
          <TxDrawerBody tx={{ ...t, fee: t.customerFee, phone: t.customerPhone }} typeLabel={typeText(t.type)} commissionLabel="Commission" />
          <p className="text-xs text-muted">Keep this reference if a customer asks about this transaction.</p>
        </div>
      )}
    </SidePanel>
  )
}
