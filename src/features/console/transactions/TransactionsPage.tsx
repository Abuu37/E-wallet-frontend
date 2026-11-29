import { ArrowLeftRight, Banknote, Coins, Receipt } from 'lucide-react'
import { sortRows, useSort } from '../../../shared/lib/sorting'
import { columnMatches, inDateRange, useColumnFilters } from '../../../shared/lib/columnFilters'
import { ColumnDate, ColumnSelect, SortHeader } from '../../../shared/ui/ColumnFilter'
import { TxDetailPanel } from './TxDetailPanel'
import { exportTxCsv, txLabel, type TxItem } from './txShared'
import { RowMenu } from '../../../shared/ui/RowMenu'
import { useMemo, useState } from 'react'
import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { formatDate, formatTime } from '../../../shared/lib/dates'
import { formatTzs, sumAmounts } from '../../../shared/lib/money'
import { Button, EmptyState, ErrorState, LoadingState } from '../../../shared/ui/controls'
import { ExportButton, FilterBar, PageHeader, SearchField, TableCard } from '../../../shared/ui/console'
import { rowProps } from '../../../shared/ui/rowProps'
import { StatusBadge } from '../../../shared/ui/SidePanel'

interface TxList { transactions: TxItem[]; page: number; size: number; totalElements: number }

const FETCH = 200
const PAGE = 10
const SORT: Record<string, (t: TxItem) => string | number | null> = {
  ref: (t) => t.reference, type: (t) => txLabel(t.type), from: (t) => t.fromAccountName, to: (t) => t.toAccountName,
  amount: (t) => Number(t.amount), fee: (t) => Number(t.fee ?? 0), status: (t) => t.status, date: (t) => Date.parse(t.createdAt),
}
const NO_RANGE = { from: '', to: '' }
const STATUS_OPTIONS: [string, string][] = [['COMPLETED', 'Completed'], ['PENDING', 'Pending'], ['FAILED', 'Failed']]

export default function TransactionsPage() {
  const [search, setSearch] = useState('')
  const cf = useColumnFilters()
  const sort = useSort()
  const [page, setPage] = useState(0)
  /** Changing a filter returns to the first page. */
  const reset = (set: (v: string) => void) => (v: string) => { set(v); setPage(0) }
  const setFilter = (key: string, ticked: string[]) => { cf.set(key, ticked); setPage(0) }
  const clearFilters = () => { cf.clear(); setPage(0) }
  const setFilterRange = (key: string, r: { from: string; to: string }) => { cf.setRange(key, r); setPage(0) }
  const [openRef, setOpenRef] = useState<string | null>(null)
  const state = useApi<TxList>((signal) => api('/transactions', { query: { size: FETCH }, signal }), [], 30_000)

  const all = useMemo(() => state.data?.transactions ?? [], [state.data])
  const types = useMemo(() => [...new Set(all.map((t) => t.type))].sort(), [all])
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = all.filter((t) =>
      columnMatches(cf.values, 'type', t.type) && columnMatches(cf.values, 'status', t.status) && inDateRange(cf.ranges, 'date', t.createdAt)
      && (!q || [t.reference, t.fromAccountName, t.toAccountName, t.fromAccountNumber, t.toAccountNumber].some((v) => v?.toLowerCase().includes(q))))
    return list
  }, [all, search, cf.values, cf.ranges])
  const rows = sortRows(filtered, sort.sort, SORT)
  const typeOptions: [string, string][] = types.map((t) => [t, txLabel(t)])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)
  const completed = rows.filter((t) => t.status === 'COMPLETED')

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Transactions" subtitle="Every cash-in, cash-out, fee and commission on the platform. Click a row for its details." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Summary of the rows shown">
        {([[ArrowLeftRight, 'Transactions', String(rows.length)],
          [Banknote, 'Volume (completed)', formatTzs(sumAmounts(completed.map((t) => t.amount)))],
          [Receipt, 'Fees collected', formatTzs(sumAmounts(completed.map((t) => t.fee)))],
          [Coins, 'Agent commission', formatTzs(sumAmounts(completed.map((t) => t.commission)))]] as const).map(([Icon, k, v]) => (
          <div key={k} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand"><Icon aria-hidden="true" size={20} /></span>
            <div className="flex min-w-0 flex-col"><span className="text-xs font-semibold text-muted">{k}</span><b className="truncate text-lg tabular-nums">{v}</b></div>
          </div>
        ))}
      </div>

      <FilterBar label="Filter transactions" active={Boolean(search) || cf.active} onClear={() => { setSearch(''); clearFilters() }}>
        <SearchField id="m-q" value={search} onChange={reset(setSearch)} placeholder="Search by ID, name or account number" />
        <ColumnSelect id="m-type" label="Type" allLabel="All types" options={typeOptions} selected={cf.values.type ?? []} onChange={(v) => setFilter('type', v)} />
        <ColumnSelect id="m-status" label="Status" allLabel="All statuses" options={STATUS_OPTIONS} selected={cf.values.status ?? []} onChange={(v) => setFilter('status', v)} />
        <ColumnDate id="m-date" label="Date" range={cf.ranges.date ?? NO_RANGE} onChange={(r) => setFilterRange('date', r)} />
      </FilterBar>

      <TableCard title="Transactions" icon={ArrowLeftRight} action={<ExportButton disabled={rows.length === 0} onClick={() => exportTxCsv('transactions.csv', rows)} />}>
        {state.loading && !state.data ? <LoadingState /> : state.error && !state.data ? <ErrorState error={state.error} onRetry={state.reload} /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-left text-sm">
                <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">#</th><th className="font-semibold"><SortHeader label="Transaction ID" k="ref" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Type" k="type" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="From" k="from" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="To" k="to" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Amount (TZS)" k="amount" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Fee" k="fee" sort={sort.sort} onSort={sort.toggle} /></th><th className="pl-4 font-semibold"><SortHeader label="Status" k="status" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Date" k="date" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-5 text-center font-semibold">Action</th></tr></thead>
                <tbody>
                  {shown.map((t, i) => (
                    <tr key={t.reference} {...rowProps(() => setOpenRef(t.reference), `Open transaction ${t.reference}`)}>
                      <td className="px-5 py-3 text-muted">{page * PAGE + i + 1}</td>
                      <td className="font-mono text-xs">{t.reference}</td>
                      <td>{txLabel(t.type)}</td>
                      <td><b className="block">{t.fromAccountName ?? '—'}</b><span className="text-xs text-muted">{t.fromAccountNumber}</span></td>
                      <td><b className="block">{t.toAccountName ?? '—'}</b><span className="text-xs text-muted">{t.toAccountNumber}</span></td>
                      <td className="text-right font-bold tabular-nums">{formatTzs(t.amount, { symbol: false })}</td>
                      <td className="text-right tabular-nums">{formatTzs(t.fee, { symbol: false })}</td>
                      <td className="pl-4"><StatusBadge status={t.status} /></td>
                      <td className="whitespace-nowrap text-xs">{formatDate(t.createdAt)}<br /><span className="text-muted">{formatTime(t.createdAt)}</span></td>
                    <td className="px-5 text-center"><RowMenu label={t.reference} items={[{ label: 'View details', onSelect: () => setOpenRef(t.reference) }]} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 0 && (all.length === 0 ? <EmptyState title="No transactions match these filters." /> : <EmptyState title="No transactions match these filters." />)}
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

      {openRef && <TxDetailPanel reference={openRef} onClose={() => setOpenRef(null)} />}
    </div>
  )
}
