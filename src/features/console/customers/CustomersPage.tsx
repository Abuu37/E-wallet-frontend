import { Activity, ArrowLeftRight, BadgeCheck, Banknote, Cake, CalendarDays, Hash, IdCard, Lock, Mail, Phone, UserCheck, UserRound, Users, WalletCards } from 'lucide-react'
import { useFormik } from 'formik'
import * as yup from 'yup'
import { textField } from '../../../shared/lib/forms'
import { fieldError } from '../../../shared/lib/forms'
import { ReasonBox } from '../../../shared/ui/ReasonBox'
import { sortRows, useSort } from '../../../shared/lib/sorting'
import { columnMatches, inDateRange, useColumnFilters } from '../../../shared/lib/columnFilters'
import { ColumnDate, ColumnSelect, SortHeader } from '../../../shared/ui/ColumnFilter'
import { Link } from 'react-router-dom'
import { PAGE_SIZE } from '../../../shared/lib/paging'
import { Pager } from '../../../shared/ui/Pager'
import { RowMenu } from '../../../shared/ui/RowMenu'
import { useMemo, useState } from 'react'
import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { useSession } from '../../../shared/auth/context'
import { formatDate, formatDateTime } from '../../../shared/lib/dates'
import { downloadCsv } from '../../../shared/lib/csv'
import { formatTzs } from '../../../shared/lib/money'
import { formatNida, formatPhone } from '../../../shared/lib/phone'
import { Button, EmptyState, ErrorState, LoadingState } from '../../../shared/ui/controls'
import { Avatar, BalanceBlock, ExportButton, FilterBar, KpiRow, PageHeader, PersonCell, SearchField, TableCard } from '../../../shared/ui/console'
import { rowProps } from '../../../shared/ui/rowProps'
import { AccountStatementSection } from '../../../shared/ui/AccountStatementSection'
import { DetailCard, DetailRow, SidePanel, StatusBadge } from '../../../shared/ui/SidePanel'
import { reportError, toast } from '../../../shared/ui/toast'

interface CustomerRow {
  customerId: string
  fullName: string
  phoneNumber: string
  email: string
  status: 'PENDING' | 'ACTIVE' | 'SUSPENDED'
  wallet: { accountNumber: string; availableBalance: number | string; status: string } | null
  createdAt: string
  kycStatus: 'NOT_STARTED' | 'PENDING' | 'VERIFIED' | 'FAILED'
}
interface CustomerList {
  summary: { totalCustomers: number; activeCustomers: number; suspendedCustomers: number; totalCustomerWalletBalance: number | string }
  customers: CustomerRow[]
}
interface CustomerProfile {
  customerId: string
  username: string
  fullName: string
  email: string
  phoneNumber: string
  nida: string | null
  dateOfBirth: string | null
  status: string
  wallet: { accountNumber: string; availableBalance: number | string; currency: string; status: string } | null
  transactions: { reference: string; type: string; direction: string; amount: number | string; status: string; createdAt: string }[]
  createdAt: string
  kycStatus: 'NOT_STARTED' | 'PENDING' | 'VERIFIED' | 'FAILED'
}

const NO_RANGE = { from: '', to: '' }
const KYC_OPTIONS: [string, string][] = [['NOT_STARTED', 'Not started'], ['PENDING', 'Pending'], ['VERIFIED', 'Verified'], ['FAILED', 'Failed']]
const STATUS_OPTIONS: [string, string][] = [['ACTIVE', 'Active'], ['SUSPENDED', 'Locked'], ['PENDING', 'Pending']]
const SORT: Record<string, (c: CustomerRow) => string | number | null> = {
  name: (c) => c.fullName, phone: (c) => c.phoneNumber, account: (c) => c.wallet?.accountNumber ?? null, balance: (c) => Number(c.wallet?.availableBalance ?? 0),
  kyc: (c) => c.kycStatus, status: (c) => c.status, joined: (c) => Date.parse(c.createdAt),
}
const KYC_LABEL: Record<string, string> = { NOT_STARTED: 'Not started', PENDING: 'Pending', VERIFIED: 'Verified', FAILED: 'Failed' }
const KYC_TONE: Record<string, string> = { NOT_STARTED: 'bg-slate-100 text-slate-700', PENDING: 'bg-amber-50 text-amber-800', VERIFIED: 'bg-teal-50 text-teal-800', FAILED: 'bg-rose-50 text-rose-800' }

/** The API says SUSPENDED; the staff console calls it Locked. */
const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Active', SUSPENDED: 'Locked', PENDING: 'Pending' }

export default function CustomersPage() {
  const { has } = useSession()
  const canTx = has('TRANSACTION_VIEW_ALL')
  const cf = useColumnFilters()
  const sort = useSort()
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const state = useApi<CustomerList>((signal) => api('/customers', { query: { size: 100 }, signal }), [])

  const [page, setPage] = useState(0)
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (state.data?.customers ?? []).filter((c) => inDateRange(cf.ranges, 'date', c.createdAt) && columnMatches(cf.values, 'kyc', c.kycStatus) && columnMatches(cf.values, 'status', c.status) && (!q || [c.fullName, c.phoneNumber, c.wallet?.accountNumber].some((v) => v?.toLowerCase().includes(q))))
  }, [state.data, search, cf.values, cf.ranges])
  const rows = sortRows(filtered, sort.sort, SORT)
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const shown = rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)

  const s = state.data?.summary
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Customers" subtitle="Customer wallets and their status. Lock or unlock a customer with a recorded reason." />

      {s && <KpiRow items={[
        { label: 'Total customers', value: String(s.totalCustomers), icon: Users },
        { label: 'Active', value: String(s.activeCustomers), icon: UserCheck },
        { label: 'Locked', value: String(s.suspendedCustomers), icon: Lock },
        { label: 'Wallet balances', value: formatTzs(s.totalCustomerWalletBalance, { symbol: false }), unit: 'TZS', icon: Banknote },
      ]} />}

      <FilterBar label="Filter customers" active={Boolean(search) || cf.active} onClear={() => { setSearch(''); cf.clear() }}>
        <SearchField id="f-q" value={search} onChange={setSearch} placeholder="Search by name, phone or account number" />
        <ColumnSelect id="f-status" label="Status" allLabel="All statuses" options={STATUS_OPTIONS} selected={cf.values.status ?? []} onChange={(v) => cf.set('status', v)} />
        <ColumnSelect id="f-kyc" label="Identity" allLabel="All" options={KYC_OPTIONS} selected={cf.values.kyc ?? []} onChange={(v) => cf.set('kyc', v)} />
        <ColumnDate id="f-date" label="Joined" range={cf.ranges.date ?? NO_RANGE} onChange={(r) => cf.setRange('date', r)} />
      </FilterBar>

      <TableCard title="All customers" icon={Users} action={<ExportButton disabled={rows.length === 0} onClick={() => exportCsv(rows)} />}>
        {state.loading && !state.data ? <LoadingState /> : state.error && !state.data ? <ErrorState error={state.error} onRetry={state.reload} /> : (
          <>
<div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">#</th><th className="font-semibold"><SortHeader label="Customer" k="name" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Phone" k="phone" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Account number" k="account" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Balance (TZS)" k="balance" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Identity" k="kyc" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Status" k="status" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Joined" k="joined" sort={sort.sort} onSort={sort.toggle} /></th>{canTx && <th className="text-center font-semibold">Transactions</th>}<th className="px-5 text-center font-semibold">Action</th></tr></thead>
              <tbody>
                {shown.map((c, i) => (
                  <tr key={c.customerId} {...rowProps(() => setOpenId(c.customerId), `Open ${c.fullName}`)}>
                    <td className="px-5 py-3 text-muted">{current * PAGE_SIZE + i + 1}</td>
                    <td><PersonCell name={c.fullName} sub={c.email} /></td>
                    <td className="tabular-nums">{c.phoneNumber}</td>
                    <td className="font-mono text-xs">{c.wallet?.accountNumber ?? '—'}</td>
                    <td className="text-right font-bold tabular-nums">{formatTzs(c.wallet?.availableBalance, { symbol: false })}</td>
                    <td><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${KYC_TONE[c.kycStatus] ?? KYC_TONE.NOT_STARTED}`}>{KYC_LABEL[c.kycStatus] ?? '—'}</span></td>
                    <td><StatusBadge status={c.status === 'SUSPENDED' ? 'LOCKED' : c.status} label={STATUS_LABEL[c.status]} /></td>
                    <td className="whitespace-nowrap text-xs">{formatDate(c.createdAt)}</td>
                    {canTx && <td className="text-center"><Link to={`/console/customers/${c.customerId}/transactions`} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} aria-label={`Transactions of ${c.fullName}`}
                      className="text-xs font-medium text-blue-500 no-underline transition-colors hover:font-bold hover:text-blue-700 hover:underline focus-visible:text-blue-700 focus-visible:underline">View</Link></td>}
                    <td className="px-5 text-center"><RowMenu label={c.fullName} items={[{ label: 'View details', onSelect: () => setOpenId(c.customerId) }]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && ((state.data?.customers ?? []).length === 0 ? <EmptyState title="No customers yet." /> : <EmptyState title="Nobody matches these filters." />)}
          <Pager page={current} pages={pages} onPage={setPage} />
        </>
        )}
      </TableCard>

      {openId && <CustomerPanel id={openId} canUpdate={has('CUSTOMER_LOCK')} onClose={() => setOpenId(null)} onChanged={() => state.reload()} />}
    </div>
  )
}

function CustomerPanel({ id, canUpdate, onClose, onChanged }: { id: string; canUpdate: boolean; onClose: () => void; onChanged: () => void }) {
  const detail = useApi<CustomerProfile>((signal) => api(`/customers/${id}`, { signal }), [id])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const c = detail.data
  const locking = c?.status === 'ACTIVE'
  const f = useFormik({ initialValues: { reason: '' }, validationSchema: yup.object({ reason: textField('A reason', 3, 255) }), validateOnMount: true, onSubmit: (v) => change(v.reason) })

  async function change(reason: string) {
    if (!c) return
    setBusy(true); setError(null)
    try {
      await api(`/customers/${id}/status`, { method: 'PATCH', body: { status: locking ? 'SUSPENDED' : 'ACTIVE', reason: reason.trim() } })
      if (locking) toast.warning('Customer locked', { description: 'Their wallet is suspended until you unlock it.' })
      else toast.success('Customer unlocked', { description: 'Their wallet is active again.' })
      f.resetForm()
      detail.reload(); onChanged()
    } catch (err) {
      setError(reportError(err, 'Status not changed', 'Could not change the status.'))
    } finally { setBusy(false) }
  }

  return (
    <SidePanel open title={c?.fullName ?? 'Customer'} onClose={onClose}
      leading={c ? <Avatar name={c.fullName} size={48} /> : undefined}
      footer={c && canUpdate && (c.status === 'ACTIVE' || c.status === 'SUSPENDED') ? (
        <div className="flex flex-col gap-3">
          <ReasonBox id="cu-reason" name="reason" label={`Reason to ${locking ? 'lock' : 'unlock'}`} value={f.values.reason} onChange={f.handleChange} onBlur={f.handleBlur} error={fieldError(f, 'reason')} />
          {error && <p role="alert" className="text-sm font-medium text-[#BE123C]">{error}</p>}
          <Button block variant={locking ? 'danger' : 'primary'} loading={busy} disabled={!f.isValid} onClick={() => void f.submitForm()}>{locking ? 'Lock customer' : 'Unlock customer'}</Button>
        </div>
      ) : undefined}>
      {detail.loading ? <LoadingState compact /> : detail.error ? <ErrorState error={detail.error} onRetry={detail.reload} /> : c && (
        <>
          <BalanceBlock label="Wallet balance" value={formatTzs(c.wallet?.availableBalance)} note={c.wallet ? `Account ${c.wallet.accountNumber}` : undefined} />
          <DetailCard title="Customer details" icon={UserRound}>
            <DetailRow icon={Hash} label="Customer ID">{c.username}</DetailRow>
            <DetailRow icon={Activity} label="Status"><StatusBadge status={c.status === 'SUSPENDED' ? 'LOCKED' : c.status} label={STATUS_LABEL[c.status]} /></DetailRow>
            <DetailRow icon={WalletCards} label="Account number"><span className="font-mono">{c.wallet?.accountNumber ?? '—'}</span></DetailRow>
            <DetailRow icon={Phone} label="Phone">{formatPhone(c.phoneNumber)}</DetailRow>
            <DetailRow icon={Mail} label="Email"><span className="break-all">{c.email}</span></DetailRow>
            <DetailRow icon={IdCard} label="NIDA">{formatNida(c.nida)}</DetailRow>
            <DetailRow icon={BadgeCheck} label="Identity check">{KYC_LABEL[c.kycStatus] ?? '—'} (Plaid Sandbox)</DetailRow>
            <DetailRow icon={Cake} label="Date of birth">{formatDate(c.dateOfBirth)}</DetailRow>
            <DetailRow icon={CalendarDays} label="Registered">{formatDateTime(c.createdAt)}</DetailRow>
          </DetailCard>
          {c.wallet && <AccountStatementSection accounts={[{ label: 'Wallet', accountNumber: c.wallet.accountNumber }]} surface="Staff console" />}
          <section aria-label="Recent transactions" className="mt-4 rounded-2xl border border-line bg-white px-4 pb-1.5 pt-4">
            <h3 className="mb-1 flex items-center gap-2 text-sm font-extrabold"><ArrowLeftRight aria-hidden="true" size={16} className="text-brand" /> Recent transactions</h3>
            {c.transactions.length === 0 ? <p className="pb-2.5 text-sm text-muted">No transactions yet.</p> : (
              <ul className="divide-y divide-line text-sm">
                {c.transactions.slice(0, 10).map((t) => (
                  <li key={t.reference} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="flex flex-col"><b>{t.type}</b><span className="text-xs text-muted">{formatDateTime(t.createdAt)}</span></span>
                    <b className={`tabular-nums ${t.direction === 'IN' || t.direction === 'CREDIT' ? 'text-[#16A34A]' : 'text-[#E11D48]'}`}>{formatTzs(t.amount, { symbol: false })}</b>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="mt-4 text-xs text-muted">The reason is required and is recorded in the audit log with your name.</p>
        </>
      )}
    </SidePanel>
  )
}

function exportCsv(rows: CustomerRow[]) {
  downloadCsv('customers.csv',
    ['Customer', 'Phone', 'Email', 'Account number', 'Balance (TZS)', 'Identity', 'Status', 'Joined'],
    rows.map((c) => [c.fullName, c.phoneNumber, c.email, c.wallet?.accountNumber ?? '',
      formatTzs(c.wallet?.availableBalance, { symbol: false }), KYC_LABEL[c.kycStatus], STATUS_LABEL[c.status], formatDate(c.createdAt)]))
}
