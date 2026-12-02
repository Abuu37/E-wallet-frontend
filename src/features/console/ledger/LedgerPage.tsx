import { BookOpen, CheckCircle2, Scale, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { downloadCsv } from '../../../shared/lib/csv'
import { formatDateTime } from '../../../shared/lib/dates'
import { formatTzs } from '../../../shared/lib/money'
import { Button, EmptyState, ErrorState, LoadingState } from '../../../shared/ui/controls'
import { DateField, ExportButton, FilterBar, KpiRow, PageHeader, SearchField, SelectField, TableCard } from '../../../shared/ui/console'
import { rowProps } from '../../../shared/ui/rowProps'
import { holderName, typeLabel, type Entry } from './ledgerTypes'

interface JournalPage { entries: Entry[]; page: number; size: number; totalElements: number; totalPages: number }
interface TrialRow { accountType: string; label: string; side: 'ASSET' | 'LIABILITY'; accounts: number; debits: number | string; credits: number | string; balance: number | string }
interface TrialBalance {
  currency: string; asOf: string; rows: TrialRow[]; totalDebits: number | string; totalCredits: number | string; balanced: boolean
  reconciliation: { escrowBalance: number | string; owed: number | string; difference: number | string; matched: boolean }
}

const TYPES = ['CASH_IN', 'CASH_OUT', 'TRANSFER', 'BANK_TOPUP', 'BANK_WITHDRAW', 'BANK_WITHDRAW_REVERSAL', 'FLOAT_BANK_TOPUP', 'FLOAT_BANK_WITHDRAW', 'COMMISSION_BANK_WITHDRAW',
  'MINT_FLOAT', 'TOPUP_FLOAT', 'AGENT_WITHDRAW', 'TOPUP_COMMISSION', 'COMMISSION_SETTLE', 'TREASURY_SWEEP', 'TREASURY_ADJUSTMENT', 'TRANSFER_REVERSAL']
const PAGE = 10
type Tab = 'journal' | 'trial'

/** The ledger book: every posted journal entry, and the trial balance with the bank reconciliation. Read only. */
export default function LedgerPage() {
  const [tab, setTab] = useState<Tab>('journal')
  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <PageHeader title="Ledger" subtitle="A record of every money movement. Entries cannot be edited." />
      <div role="tablist" aria-label="Ledger views" className="relative grid w-64 grid-cols-2 rounded-full border border-line bg-white p-1">
        {/* The blue pill slides to the chosen tab. */}
        <span aria-hidden="true" className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-brand shadow-sm transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none ${tab === 'trial' ? 'translate-x-full' : 'translate-x-0'}`} />
        {([['journal', 'Journal'], ['trial', 'Trial balance']] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`relative z-10 rounded-full px-4 py-1.5 text-sm font-bold transition-colors duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${tab === k ? 'text-white' : 'text-slate-600 hover:text-ink'}`}>{label}</button>
        ))}
      </div>
      {tab === 'journal' ? <Journal /> : <Trial />}
    </div>
  )
}

function Journal() {
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)
  const navigate = useNavigate()
  useEffect(() => { const t = window.setTimeout(() => { setQ(search.trim()); setPage(0) }, 300); return () => window.clearTimeout(t) }, [search])
  const reset = (set: (v: string) => void) => (v: string) => { set(v); setPage(0) }
  const bad = Boolean(from && to && to < from)

  const state = useApi<JournalPage>((signal) => bad ? Promise.resolve({ entries: [], page: 0, size: PAGE, totalElements: 0, totalPages: 0 }) : api('/ledger/journal', { query: { type, q, from, to, page, size: PAGE }, signal }), [type, q, from, to, page, bad], 30_000)
  const d = state.data

  return (
    <>
      <FilterBar label="Filter the journal" active={Boolean(search || type || from || to)} onClear={() => { setSearch(''); setQ(''); setType(''); setFrom(''); setTo(''); setPage(0) }}>
        <SearchField id="lg-q" value={search} onChange={setSearch} placeholder="Search by reference or description" />
        <SelectField id="lg-type" label="Type" value={type} onChange={reset(setType)} options={[['', 'All types'], ...TYPES.map((t): [string, string] => [t, typeLabel(t)])]} />
        <DateField id="lg-from" label="From" value={from} onChange={reset(setFrom)} />
        <DateField id="lg-to" label="To" value={to} onChange={reset(setTo)} />
      </FilterBar>
      {bad && <p role="alert" className="text-sm font-semibold text-[#BE123C]">The end date is before the start date.</p>}

      <TableCard title="Journal entries" icon={BookOpen} action={<ExportButton disabled={!d || d.entries.length === 0} onClick={() => d && exportCsv(d.entries)} />}>
        {state.loading && !d ? <LoadingState /> : state.error && !d ? <ErrorState error={state.error} onRetry={state.reload} /> : d && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">#</th><th className="font-semibold">Date</th><th className="font-semibold">Reference</th><th className="font-semibold">Type</th><th className="font-semibold">Description</th><th className="font-semibold">Posted by</th><th className="px-5 text-right font-semibold">Amount (TZS)</th></tr></thead>
                <tbody>
                  {d.entries.map((e, i) => (
                    <tr key={e.reference} {...rowProps(() => navigate(`/console/ledger/${encodeURIComponent(e.reference)}`), `Open journal entry ${e.reference}`)}>
                      <td className="px-5 py-3 text-muted">{page * PAGE + i + 1}</td>
                      <td className="whitespace-nowrap">{formatDateTime(e.postedAt)}</td>
                      <td className="font-mono text-xs">{e.reference}</td>
                      <td><span className="whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">{typeLabel(e.type)}</span></td>
                      <td className="max-w-[320px] truncate">{e.description}</td>
                      <td className="font-mono text-xs">{e.postedBy ?? '—'}</td>
                      <td className="px-5 text-right font-bold tabular-nums">{formatTzs(e.total, { symbol: false })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {d.entries.length === 0 && <EmptyState title={search || type || from || to ? 'Nothing matches these filters.' : 'No entries yet'} description="Entries appear as soon as money moves." />}
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm">
              <span className="text-muted">{d.totalElements} {d.totalElements === 1 ? 'entry' : 'entries'} · Page {d.totalPages === 0 ? 1 : page + 1} of {Math.max(1, d.totalPages)}</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button variant="secondary" size="sm" disabled={page >= d.totalPages - 1} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          </>
        )}
      </TableCard>
    </>
  )
}

function Trial() {
  const state = useApi<TrialBalance>((signal) => api('/ledger/trial-balance', { signal }), [], 30_000)
  const t = state.data
  if (state.loading && !t) return <LoadingState />
  if (state.error && !t) return <ErrorState error={state.error} onRetry={state.reload} />
  if (!t) return null
  const r = t.reconciliation
  const diff = Number(r.difference)
  return (
    <>
      <KpiRow items={[
        { label: 'Books', value: t.balanced ? 'Balanced' : 'Not balanced', sub: t.balanced ? 'Debits equal credits' : 'Debits and credits differ', icon: t.balanced ? CheckCircle2 : TriangleAlert, tone: t.balanced ? 'good' : 'warn' },
        { label: 'Escrow bank account', value: formatTzs(r.escrowBalance, { symbol: false }), unit: 'TZS', sub: 'Money held in the bank', icon: Scale },
        { label: 'Owed by the platform', value: formatTzs(r.owed, { symbol: false }), unit: 'TZS', sub: 'Customers, agents, pools and revenue', icon: Scale },
        { label: 'Difference', value: `${diff > 0 ? '+' : ''}${formatTzs(r.difference, { symbol: false })}`, unit: 'TZS', sub: r.matched ? 'The bank covers everything owed' : diff > 0 ? 'The bank holds more than is owed' : 'The bank holds less than is owed', icon: r.matched ? CheckCircle2 : TriangleAlert, tone: r.matched ? undefined : 'warn' },
      ]} />
      <TableCard title="Trial balance" icon={Scale}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">Account</th><th className="font-semibold">Kind</th><th className="text-right font-semibold">Accounts</th><th className="text-right font-semibold">Debits</th><th className="text-right font-semibold">Credits</th><th className="px-5 text-right font-semibold">Balance</th></tr></thead>
            <tbody>
              {t.rows.map((x) => (
                <tr key={x.accountType}>
                  <td className="px-5 py-3 font-bold">{x.label}</td>
                  <td><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${x.side === 'ASSET' ? 'bg-blue-50 text-blue-800' : 'bg-slate-100 text-slate-700'}`}>{x.side === 'ASSET' ? 'Asset' : 'Liability'}</span></td>
                  <td className="text-right">{x.accounts}</td>
                  <td className="text-right tabular-nums">{formatTzs(x.debits, { symbol: false })}</td>
                  <td className="text-right tabular-nums">{formatTzs(x.credits, { symbol: false })}</td>
                  <td className="px-5 text-right font-bold tabular-nums">{formatTzs(x.balance, { symbol: false })}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-line bg-surface font-extrabold">
                <td className="px-5 py-3" colSpan={3}>Total</td>
                <td className="text-right tabular-nums">{formatTzs(t.totalDebits, { symbol: false })}</td>
                <td className="text-right tabular-nums">{formatTzs(t.totalCredits, { symbol: false })}</td>
                <td className="px-5" />
              </tr>
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-xs text-muted">As of {formatDateTime(t.asOf)}. The bank account is an asset; every other account is money the platform owes to someone.</p>
      </TableCard>
    </>
  )
}

function exportCsv(rows: Entry[]) {
  downloadCsv('ledger-journal.csv', ['Date', 'Reference', 'Type', 'Description', 'Posted by', 'Account name', 'Account type', 'Account number', 'Debit (TZS)', 'Credit (TZS)'],
    rows.flatMap((e) => e.lines.map((l) => [formatDateTime(e.postedAt), e.reference, typeLabel(e.type), e.description, e.postedBy ?? '', holderName(l.accountName), l.accountType ?? '', l.accountNumber ?? '',
      l.entryType === 'DEBIT' ? formatTzs(l.amount, { symbol: false }) : '', l.entryType === 'CREDIT' ? formatTzs(l.amount, { symbol: false }) : ''])))
}
