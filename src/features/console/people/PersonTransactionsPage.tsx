import { ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react'
import { sortRows, useSort } from '../../../shared/lib/sorting'
import { columnMatches, inDateRange, useColumnFilters } from '../../../shared/lib/columnFilters'
import { ColumnDate, ColumnSelect, SortHeader } from '../../../shared/ui/ColumnFilter'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { formatDate, formatTime } from '../../../shared/lib/dates'
import { PAGE_SIZE } from '../../../shared/lib/paging'
import { formatTzs } from '../../../shared/lib/money'
import { Avatar, ExportButton, FilterBar, SearchField, TableCard } from '../../../shared/ui/console'
import { EmptyState, ErrorState, LoadingState } from '../../../shared/ui/controls'
import { Pager } from '../../../shared/ui/Pager'
import { RowMenu } from '../../../shared/ui/RowMenu'
import { rowProps } from '../../../shared/ui/rowProps'
import { StatusBadge } from '../../../shared/ui/SidePanel'
import { TxDetailPanel } from '../transactions/TxDetailPanel'
import { exportTxCsv, txLabel, type TxItem } from '../transactions/txShared'

type Amount = number | string
const NO_RANGE = { from: '', to: '' }
const STATUS_OPTIONS: [string, string][] = [['COMPLETED', 'Completed'], ['PENDING', 'Pending'], ['FAILED', 'Failed']]
type Kind = 'agent' | 'customer'

interface PersonTx { total: number; moneyIn: Amount; moneyOut: Amount; accountNumbers: string[]; transactions: TxItem[]; limit: number }

/** What the header card needs, whichever kind of person this is. */
interface Person { name: string; code: string; phone: string; status: string; statusLabel: string; place: string | null; balances: [string, string][] }

interface AgentDetail {
  agentNumber: string; firstName: string; lastName: string; phone: string; status: string; regionName: string | null; districtName: string | null
  floatAccount: { balance: Amount } | null; commissionAccount: { balance: Amount } | null
}
interface CustomerDetail {
  fullName: string; phoneNumber: string; status: string; kycStatus: string; wallet: { accountNumber: string; availableBalance: Amount } | null
}

const KYC: Record<string, string> = { NOT_STARTED: 'Not verified', PENDING: 'Verification pending', VERIFIED: 'Verified', FAILED: 'Verification failed' }

function agentPerson(a: AgentDetail): Person {
  return {
    name: `${a.firstName} ${a.lastName}`, code: a.agentNumber, phone: a.phone, status: a.status, statusLabel: a.status.charAt(0) + a.status.slice(1).toLowerCase(),
    place: [a.regionName, a.districtName].filter(Boolean).join(' · ') || null,
    balances: [['Float', formatTzs(a.floatAccount?.balance)], ['Commission', formatTzs(a.commissionAccount?.balance)]],
  }
}
function customerPerson(c: CustomerDetail): Person {
  return {
    name: c.fullName, code: c.wallet ? `Account •••• ${c.wallet.accountNumber.slice(-4)}` : 'No wallet', phone: c.phoneNumber, status: c.status === 'SUSPENDED' ? 'LOCKED' : c.status,
    statusLabel: c.status === 'SUSPENDED' ? 'Locked' : c.status.charAt(0) + c.status.slice(1).toLowerCase(), place: null,
    balances: [['Wallet balance', formatTzs(c.wallet?.availableBalance)], ['Identity', KYC[c.kycStatus] ?? '—']],
  }
}

/** Staff view of every transaction one agent or one customer took part in. */
export default function PersonTransactionsPage({ kind }: { kind: Kind }) {
  const { id = '' } = useParams()
  const base = kind === 'agent' ? '/agents' : '/customers'
  const listPath = kind === 'agent' ? '/console/agents' : '/console/customers'
  const listLabel = kind === 'agent' ? 'Agents' : 'Customers'

  const person = useApi<Person>(async (signal) => {
    const d = await api<AgentDetail & CustomerDetail>(`${base}/${id}`, { signal })
    return kind === 'agent' ? agentPerson(d) : customerPerson(d)
  }, [kind, id])
  const tx = useApi<PersonTx>((signal) => api(`${base}/${id}/transactions`, { signal }), [kind, id], 30_000)

  const [search, setSearch] = useState('')
  const cf = useColumnFilters()
  const sort = useSort()
  const [page, setPage] = useState(0)
  const reset = (set: (v: string) => void) => (v: string) => { set(v); setPage(0) }
  const setFilter = (key: string, ticked: string[]) => { cf.set(key, ticked); setPage(0) }
  const clearFilters = () => { cf.clear(); setPage(0) }
  const setFilterRange = (key: string, r: { from: string; to: string }) => { cf.setRange(key, r); setPage(0) }
  const [openRef, setOpenRef] = useState<string | null>(null)

  const mine = useMemo(() => new Set(tx.data?.accountNumbers ?? []), [tx.data])
  const own = (n: string | null) => n !== null && mine.has(n)
  /** Money in: the person's wallet received it from someone else. Money out: it left to someone else. */
  const direction = (t: TxItem): 'in' | 'out' | 'inside' => {
    if (own(t.toAccountNumber) && !own(t.fromAccountNumber)) return 'in'
    if (own(t.fromAccountNumber) && !own(t.toAccountNumber)) return 'out'
    return 'inside'
  }

  const all = useMemo(() => tx.data?.transactions ?? [], [tx.data])
  const types = useMemo(() => [...new Set(all.map((t) => t.type))].sort(), [all])
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = all.filter((t) =>
      columnMatches(cf.values, 'type', t.type) && columnMatches(cf.values, 'status', t.status) && inDateRange(cf.ranges, 'date', t.createdAt)
      && (!q || [t.reference, t.fromAccountName, t.toAccountName, t.fromAccountNumber, t.toAccountNumber].some((v) => v?.toLowerCase().includes(q))))
    return list
  }, [all, search, cf.values, cf.ranges])
  const typeOptions: [string, string][] = types.map((t) => [t, txLabel(t)])

  const SORT: Record<string, (t: TxItem) => string | number | null> = {
    ref: (t) => t.reference, type: (t) => txLabel(t.type), party: (t) => (direction(t) === 'in' ? t.fromAccountName : t.toAccountName),
    amount: (t) => Number(t.amount), fee: (t) => Number(t.fee ?? 0), status: (t) => t.status, date: (t) => Date.parse(t.createdAt),
  }
  const rows = sortRows(filtered, sort.sort, SORT)
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const shown = rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)
  const p = person.data
  const d = tx.data

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        <Link to={listPath} className="font-semibold text-brand-dark no-underline hover:underline">{listLabel}</Link><span aria-hidden="true">/</span>
        <span>{p?.name ?? '…'}</span><span aria-hidden="true">/</span><b className="text-ink">Transactions</b>
      </nav>

      <section aria-label="Person" className="flex flex-wrap items-center justify-between gap-5 border border-line bg-white p-5">
        {person.error && !p ? <ErrorState error={person.error} onRetry={person.reload} /> : (
          <>
            <div className="flex min-w-0 items-center gap-4">
              <Avatar name={p?.name ?? '?'} size={56} />
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-extrabold tracking-tight">{p?.name ?? 'Loading…'}</h1>
                  {p && <StatusBadge status={p.status} label={p.statusLabel} />}
                </div>
                {p && <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted"><span className="font-mono text-xs">{p.code}</span><span>{p.phone}</span>{p.place && <span>{p.place}</span>}</div>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {p?.balances.map(([label, value]) => (
                <div key={label} className="flex min-w-36 flex-col rounded-xl border border-brand bg-brand px-4 py-2.5 text-white"><span className="text-xs font-semibold text-blue-100">{label}</span><b className="text-lg tabular-nums">{value}</b></div>
              ))}
              <Link to={listPath} className="group inline-flex h-9 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-ink no-underline transition-colors hover:border-brand hover:bg-brand hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200">
                <ArrowLeft aria-hidden="true" size={16} className="transition-transform duration-200 group-hover:-translate-x-1" />Back to {listLabel.toLowerCase()}
              </Link>
            </div>
          </>
        )}
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Totals">
        <div className="flex items-start justify-between border border-line bg-white p-5">
          <div className="flex min-w-0 flex-col gap-1"><span className="text-[13px] font-semibold text-muted">Transactions</span><span className="truncate text-xl font-extrabold tabular-nums">{d ? d.total.toLocaleString('en-US') : '—'}</span></div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand"><ArrowLeftRight aria-hidden="true" size={21} /></span>
        </div>
        <div className="flex items-start justify-between border border-line bg-white p-5">
          <div className="flex min-w-0 flex-col gap-1"><span className="text-[13px] font-semibold text-muted">Money in</span><span className="truncate text-xl font-extrabold tabular-nums text-teal-700">{d ? `+ ${formatTzs(d.moneyIn)}` : '—'}</span></div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><ArrowDownLeft aria-hidden="true" size={21} /></span>
        </div>
        <div className="flex items-start justify-between border border-line bg-white p-5">
          <div className="flex min-w-0 flex-col gap-1"><span className="text-[13px] font-semibold text-muted">Money out</span><span className="truncate text-xl font-extrabold tabular-nums text-rose-700">{d ? `- ${formatTzs(d.moneyOut)}` : '—'}</span></div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700"><ArrowUpRight aria-hidden="true" size={21} /></span>
        </div>
      </div>

      <FilterBar square label="Filter these transactions" active={Boolean(search) || cf.active} onClear={() => { setSearch(''); clearFilters() }}>
        <SearchField id="p-q" value={search} onChange={reset(setSearch)} placeholder="Search by ID, name or account number" />
        <ColumnSelect id="p-type" label="Type" allLabel="All types" options={typeOptions} selected={cf.values.type ?? []} onChange={(v) => setFilter('type', v)} />
        <ColumnSelect id="p-status" label="Status" allLabel="All statuses" options={STATUS_OPTIONS} selected={cf.values.status ?? []} onChange={(v) => setFilter('status', v)} />
        <ColumnDate id="p-date" label="Date" range={cf.ranges.date ?? NO_RANGE} onChange={(r) => setFilterRange('date', r)} />
      </FilterBar>

      <TableCard square title={p ? `Transactions of ${p.name}` : 'Transactions'} icon={ArrowLeftRight} action={<ExportButton disabled={rows.length === 0} onClick={() => exportTxCsv(`${(p?.code ?? 'person').replace(/\s+/g, '-')}-transactions.csv`, rows)} />}>
        {tx.loading && !d ? <LoadingState /> : tx.error && !d ? <ErrorState error={tx.error} onRetry={tx.reload} /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-left text-sm">
                <thead><tr className="text-xs text-muted"><th className="px-5 font-semibold">#</th><th className="font-semibold"><SortHeader label="Transaction ID" k="ref" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Type" k="type" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Counterparty" k="party" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Amount (TZS)" k="amount" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Fee" k="fee" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Status" k="status" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Date" k="date" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-5 text-center font-semibold">Action</th></tr></thead>
                <tbody>
                  {shown.map((t, i) => {
                    const dir = direction(t)
                    // For an agent the sign follows the service: cash-in is "+" (green), cash-out is "-" (red).
                    const shown = kind === 'agent' && dir !== 'inside' ? (dir === 'in' ? 'out' : 'in') : dir
                    const other = dir === 'in' ? { name: t.fromAccountName, number: t.fromAccountNumber } : { name: t.toAccountName, number: t.toAccountNumber }
                    return (
                      <tr key={t.reference} {...rowProps(() => setOpenRef(t.reference), `Open transaction ${t.reference}`)}>
                        <td className="px-5 py-3 text-muted">{current * PAGE_SIZE + i + 1}</td>
                        <td className="font-mono text-xs">{t.reference}</td>
                        <td>{txLabel(t.type)}</td>
                        <td><b className="block">{other.name ?? '—'}</b><span className="text-xs text-muted">{other.number}</span></td>
                        <td className={`text-right font-bold tabular-nums ${shown === 'in' ? 'text-teal-700' : shown === 'out' ? 'text-rose-700' : ''}`}>{shown === 'in' ? '+' : shown === 'out' ? '-' : ''}{formatTzs(t.amount, { symbol: false })}</td>
                        <td className="text-right tabular-nums">{formatTzs(t.fee, { symbol: false })}</td>
                        <td><StatusBadge status={t.status} /></td>
                        <td className="whitespace-nowrap text-xs">{formatDate(t.createdAt)}<br /><span className="text-muted">{formatTime(t.createdAt)}</span></td>
                        <td className="px-5 text-center"><RowMenu label={t.reference} items={[{ label: 'View details', onSelect: () => setOpenRef(t.reference) }]} /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {rows.length === 0 && (all.length === 0 ? <EmptyState title={all.length === 0 ? 'No transactions yet.' : 'Nothing matches these filters.'} /> : <EmptyState title="Nothing matches these filters." />)}
            <Pager page={current} pages={pages} onPage={setPage} />
          </>
        )}
      </TableCard>

      {openRef && <TxDetailPanel reference={openRef} onClose={() => setOpenRef(null)} />}
    </div>
  )
}
