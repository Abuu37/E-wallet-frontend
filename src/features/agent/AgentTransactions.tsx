import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Clock, Copy, Download, Receipt } from 'lucide-react'
import { sortRows, useSort } from '../../shared/lib/sorting'
import { SortHeader } from '../../shared/ui/ColumnFilter'
import { RowMenu } from '../../shared/ui/RowMenu'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { formatDate, formatDateTime, formatTime } from '../../shared/lib/dates'
import { formatTzs } from '../../shared/lib/money'
import { Button, EmptyState, ErrorState, LoadingState } from '../../shared/ui/controls'
import { DateField, FilterBar, KpiRow, PageHeader, SearchField, SelectField, TableCard } from '../../shared/ui/console'
import { rowProps } from '../../shared/ui/rowProps'
import { DetailRow, SidePanel, StatusBadge } from '../../shared/ui/SidePanel'
import { toast } from '../../shared/ui/toast'
import { txLabel } from '../console/transactions/txShared'
import { TILL_TYPE_LABEL, type TillTx, type TillTxPage } from './agentApi'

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

function receiptText(t: TillTx): string {
  return ['WalletPesa agent receipt', '', `Reference: ${t.reference}`, `Date: ${formatDateTime(t.createdAt)}`, `Type: ${typeText(t.type)}`,
    `From: ${t.fromName} (${t.fromAccount})`, `To: ${t.toName} (${t.toAccount})`, `Amount: TZS ${formatTzs(t.amount, { symbol: false })}`,
    `Customer fee: TZS ${formatTzs(t.customerFee, { symbol: false })}`, `Your commission: TZS ${formatTzs(t.commission, { symbol: false })}`, `Status: ${t.status}`].join('\n')
}

/** The full detail for one transaction: the full phone and account number. Withdrawals have no timeline or notes. */
export function TransactionPanel({ reference, onClose }: { reference: string; onClose: () => void }) {
  const detail = useApi<TillTx>((signal) => api(`/agent/transactions/${encodeURIComponent(reference)}`, { signal }), [reference])
  const t = detail.data

  async function copy() {
    try { await navigator.clipboard.writeText(reference); toast.success('Reference copied', { description: reference }) } catch { toast.error('Could not copy', { description: 'Select it and copy by hand.' }) }
  }
  function download(tx: TillTx) {
    const url = URL.createObjectURL(new Blob([receiptText(tx)], { type: 'text/plain' }))
    const a = document.createElement('a')
    a.href = url; a.download = `${tx.reference}.txt`; a.click(); URL.revokeObjectURL(url)
    toast.success('Receipt saved', { description: `${tx.reference}.txt` })
  }

  return (
    <SidePanel open title={t ? formatTzs(t.amount) : 'Transaction'} subtitle={`${reference}${t ? ` · ${typeText(t.type)}` : ''}`} onClose={onClose}
      footer={t ? <div className="flex gap-2"><Button variant="secondary" onClick={() => void copy()}><Copy aria-hidden="true" size={16} /> Copy reference</Button><Button onClick={() => download(t)}><Download aria-hidden="true" size={16} /> Download receipt</Button></div> : undefined}>
      {detail.loading && !t ? <LoadingState /> : detail.error && !t ? <ErrorState error={detail.error} onRetry={detail.reload} /> : t && (
        <>
          <div className="mb-4"><StatusBadge status={t.status} /></div>
          <DetailRow label="Type">{typeText(t.type)}</DetailRow>
          <DetailRow label="From"><b className="block">{t.fromName}</b><span className="font-mono text-xs text-muted">{t.fromAccount}</span></DetailRow>
          <DetailRow label="To"><b className="block">{t.toName}</b><span className="font-mono text-xs text-muted">{t.toAccount}</span></DetailRow>
          {t.customerPhone && <DetailRow label="Phone">{t.customerPhone}</DetailRow>}
          <DetailRow label="Amount">{formatTzs(t.amount)}</DetailRow>
          <DetailRow label="Customer fee">{formatTzs(t.customerFee)}</DetailRow>
          <DetailRow label="Commission">{formatTzs(t.commission)}</DetailRow>
          <DetailRow label="Date">{formatDateTime(t.createdAt)}</DetailRow>
          <p className="mt-4 text-xs text-muted">Keep this reference if a customer asks about this transaction.</p>
        </>
      )}
    </SidePanel>
  )
}
