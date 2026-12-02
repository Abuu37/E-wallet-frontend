import { Activity, Building2, CalendarDays, CheckCircle2, Clock, Coins, FileText, HandCoins, Hash, History, Inbox, Info, Landmark, MapPin, MessageSquare, Plus, TrendingUp, UserRound, Wallet, XCircle, type LucideIcon } from 'lucide-react'
import { useFormik } from 'formik'
import * as yup from 'yup'
import { amountField, fieldError, optionalText, textField } from '../../../shared/lib/forms'
import { ReasonBox } from '../../../shared/ui/ReasonBox'
import { sortRows, useSort } from '../../../shared/lib/sorting'
import { columnMatches, inDateRange, useColumnFilters } from '../../../shared/lib/columnFilters'
import { ColumnDate, ColumnSelect, SortHeader } from '../../../shared/ui/ColumnFilter'
import { PAGE_SIZE } from '../../../shared/lib/paging'
import { Pager } from '../../../shared/ui/Pager'
import { useMemo, useState } from 'react'
import { api, newIdempotencyKey } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { useSession } from '../../../shared/auth/context'
import { formatDate, formatDateTime } from '../../../shared/lib/dates'
import { amountOf, formatTzs, normalizeAmount } from '../../../shared/lib/money'
import { reportError, toast } from '../../../shared/ui/toast'
import { Button, EmptyState, ErrorState, Field, LoadingState } from '../../../shared/ui/controls'
import { Modal } from '../../../shared/ui/Modal'
import { RowMenu } from '../../../shared/ui/RowMenu'
import { TitleIcon } from '../../../shared/ui/console'
import { DetailCard, DetailRow, SidePanel, StatusBadge } from '../../../shared/ui/SidePanel'
import { OperationsSection } from './OperationsSection'
import { SlipView } from './SlipView'
import { StatementModal, type StatementWallet } from './StatementModal'
import { isRetired, POOL_LOW, TYPE_LABEL, type TreasuryBalances, type TreasuryList, type TreasuryRequest } from './types'

type Panel = { kind: 'review'; request: TreasuryRequest } | { kind: 'refill' } | null

const NO_RANGE = { from: '', to: '' }
const SORT: Record<string, (r: TreasuryRequest) => string | number | null> = {
  ref: (r) => r.requestRef, type: (r) => TYPE_LABEL[r.requestType] ?? r.requestType, account: (r) => r.agentName, amount: (r) => Number(r.amount),
  date: (r) => Date.parse(r.createdAt), status: (r) => r.status,
}
const TYPE_OPTIONS: [string, string][] = [['TOPUP', 'Float top-up'], ['WITHDRAWAL', 'Float withdrawal']]
const STATUS_OPTIONS: [string, string][] = [['PENDING', 'Pending'], ['APPROVED', 'Approved'], ['REJECTED', 'Rejected']]

export default function TreasuryPage() {
  const { has } = useSession()
  const canManage = has('FLOAT_MANAGE')
  const [payIn, setPayIn] = useState(false)
  const [tab, setTab] = useState<'requests' | 'approvals'>('requests')
  const [statement, setStatement] = useState<StatementWallet | null>(null)
  const cf = useColumnFilters()
  const sort = useSort()
  const [search, setSearch] = useState('')
  const [panel, setPanel] = useState<Panel>(null)

  const balances = useApi<TreasuryBalances | null>((signal) => (has('COMPANY_WALLET_VIEW') ? api<TreasuryBalances>('/treasury', { signal }) : Promise.resolve(null)), [], 30_000)
  const state = useApi<TreasuryList>((signal) => api('/treasury/requests', { query: { size: 100 }, signal }), [], 30_000)

  // Search, date and the header filters narrow the loaded requests in the browser.
  const [page, setPage] = useState(0)
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (state.data?.requests ?? []).filter((r) =>
      columnMatches(cf.values, 'type', r.requestType) && columnMatches(cf.values, 'status', r.status)
      && inDateRange(cf.ranges, 'date', r.createdAt)
      && (!q || [r.agentName, r.agentNumber, r.requestRef, r.accountNumber, r.requestedByUserName].some((v) => v?.toLowerCase().includes(q))))
  }, [state.data, cf.values, cf.ranges, search])
  const rows = sortRows(filtered, sort.sort, SORT)
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const shown = rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)

  const summary = state.data?.summary
  const filtering = Boolean(search) || cf.active

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-extrabold tracking-tight">Treasury</h1>
          <p className="text-sm text-muted">Company balances, float requests and the commission pool.</p>
        </div>
        <div className="flex flex-wrap gap-2">
        {has('TREASURY_OPERATE') && <Button variant="secondary" onClick={() => setPayIn(true)}><Plus aria-hidden="true" size={16} /> Company pay-in</Button>}
        {has('COMMISSION_MANAGE') && <Button onClick={() => setPanel({ kind: 'refill' })}><HandCoins aria-hidden="true" size={16} /> Fund commission pool</Button>}
        </div>
      </div>

      {balances.data && Number(amountOf(balances.data.commissionPoolBalance)) < POOL_LOW && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          <span className="min-w-0 flex-1"><b>The commission pool is low.</b> It holds {formatTzs(balances.data.commissionPoolBalance)}. When it runs out, agents are still paid later: each commission is recorded as owed and paid after the pool is next funded.</span>
        </div>
      )}

      {balances.data && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Company balances">
          {([['Escrow bank', balances.data.escrowBalance, 'ESCROW', Landmark], ['Fee revenue', balances.data.revenueBalance, 'REVENUE', TrendingUp], ['Company funding', balances.data.companyFundingBalance, 'COMPANY_FUNDING', Building2], ['Commission pool', balances.data.commissionPoolBalance, 'COMMISSION', Coins]] as const).map(([label, value, key, Icon]) => (
            <button key={label} type="button" onClick={() => setStatement(key)} aria-label={`${label}: open statement`} className="flex items-start justify-between rounded-2xl border border-line bg-white p-5 text-left transition hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <span className="flex min-w-0 flex-col gap-1"><span className="text-[13px] font-semibold text-muted">{label}</span><span className="truncate text-xl font-extrabold tabular-nums">{formatTzs(value)}</span><span className="mt-1 text-xs font-semibold text-brand-dark">View statement</span></span>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand"><Icon aria-hidden="true" size={21} /></span>
            </button>
          ))}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {([['Pending', summary.pending, 'text-amber-700', Clock, 'bg-amber-50 text-amber-700'], ['Approved', summary.approved, 'text-teal-700', CheckCircle2, 'bg-teal-50 text-teal-700'], ['Rejected', summary.rejected, 'text-rose-700', XCircle, 'bg-rose-50 text-rose-700']] as const).map(([label, s, tone, Icon, box]) => (
            <div key={label} className="flex items-start justify-between rounded-2xl border border-line bg-white p-5">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[13px] font-semibold text-muted">{label}</span>
                <p className={`text-xl font-extrabold tabular-nums ${tone}`}>{formatTzs(s.balance)}</p>
                <span className="text-xs text-muted">{s.count} requests</span>
              </div>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${box}`}><Icon aria-hidden="true" size={21} /></span>
            </div>
          ))}
        </div>
      )}

      <div role="search" aria-label="Filter requests" className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-white p-4">
        <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-semibold">Search
          <input id="f-q" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by reference, agent or account" className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal" /></label>
        <ColumnSelect id="f-status" label="Status" allLabel="All statuses" options={STATUS_OPTIONS} selected={cf.values.status ?? []} onChange={(v) => cf.set('status', v)} />
        <ColumnSelect id="f-type" label="Type" allLabel="All types" options={TYPE_OPTIONS} selected={cf.values.type ?? []} onChange={(v) => cf.set('type', v)} />
        <ColumnDate id="f-date" label="Date" range={cf.ranges.date ?? NO_RANGE} onChange={(r) => cf.setRange('date', r)} />
        {filtering && <Button variant="ghost" onClick={() => { setSearch(''); cf.clear() }}>Clear</Button>}
      </div>

      {has('TREASURY_OPERATE') && (
        <div role="tablist" aria-label="Treasury lists" className="relative grid w-[400px] max-w-full grid-cols-2 rounded-full bg-slate-100 p-[3px]">
          <span aria-hidden="true" className={`absolute bottom-[3px] left-[3px] top-[3px] w-[calc(50%-3px)] rounded-full bg-brand shadow-sm transition-transform duration-300 ease-out motion-reduce:transition-none ${tab === 'approvals' ? 'translate-x-full' : 'translate-x-0'}`} />
          {([['requests', 'Treasury requests'], ['approvals', 'Two-person approvals']] as const).map(([key, text]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
              className={`relative z-10 h-9 rounded-full px-4 text-[13px] font-semibold transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${tab === key ? 'text-white' : 'text-muted hover:text-ink'}`}>{text}</button>
          ))}
        </div>
      )}

      <section aria-label="Treasury requests" hidden={tab !== 'requests'} className="animate-[tab-in_.22s_ease-out] rounded-2xl border border-line bg-white motion-reduce:animate-none">
        <div className="flex items-center justify-between p-5 pb-2">
          <h2 className="flex items-center gap-2.5 text-base font-extrabold"><TitleIcon icon={Inbox} />Treasury requests</h2>
        </div>
        {state.loading && !state.data ? <LoadingState /> : state.error && !state.data ? <ErrorState error={state.error} onRetry={state.reload} /> : (
          <>
<div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">#</th><th className="font-semibold"><SortHeader label="Reference" k="ref" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Type" k="type" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Account" k="account" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Amount (TZS)" k="amount" sort={sort.sort} onSort={sort.toggle} /></th><th className="pl-4 font-semibold"><SortHeader label="Requested" k="date" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Status" k="status" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-5 text-center font-semibold">Action</th></tr></thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={r.requestId} className="border-t border-line hover:bg-surface">
                    <td className="px-5 py-3 text-muted">{current * PAGE_SIZE + i + 1}</td>
                    <td className="font-mono text-xs">{r.requestRef}</td>
                    <td><span className="inline-flex items-center gap-2"><span aria-hidden="true" className={`h-2 w-2 rounded-full ${isRetired(r.requestType) ? 'bg-slate-300' : 'bg-accent'}`} />{TYPE_LABEL[r.requestType]}</span></td>
                    <td>{r.agentName ? <><b className="block">{r.agentName}</b><span className="text-xs text-muted">{r.accountNumber}</span></> : <span className="text-muted">Company ledger</span>}</td>
                    <td className="text-right font-bold tabular-nums">{formatTzs(r.amount, { symbol: false })}</td>
                    <td className="pl-4 text-xs">{formatDate(r.createdAt)}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td className="px-5 text-center"><RowMenu label={r.requestRef} items={[{ label: r.status === 'PENDING' && canManage ? 'Review request' : 'View details', onSelect: () => setPanel({ kind: 'review', request: r }) }]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && ((state.data?.requests ?? []).length === 0 ? <EmptyState title="No requests match these filters." /> : <EmptyState title="No requests match these filters." />)}
          <Pager page={current} pages={pages} onPage={setPage} />
        </>
        )}
      </section>

      {panel?.kind === 'review' && (
        <ReviewPanel request={panel.request} canManage={canManage} onClose={() => setPanel(null)} onDone={() => { setPanel(null); state.reload() }} />
      )}
      {panel?.kind === 'refill' && (
        <RefillPanel balances={balances.data} onClose={() => setPanel(null)} onDone={() => { setPanel(null); state.reload(); balances.reload() }} />
      )}

      {statement && <StatementModal wallet={statement} onClose={() => setStatement(null)} />}

      {has('TREASURY_OPERATE') && <OperationsSection visible={tab === 'approvals'} payIn={payIn} onPayInClosed={() => setPayIn(false)} />}
    </div>
  )
}

function ReviewPanel({ request: r, canManage, onClose, onDone }: { request: TreasuryRequest; canManage: boolean; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const nf = useFormik({ initialValues: { note: '', checked: false }, validationSchema: yup.object({ note: optionalText('The note', 255), checked: yup.boolean().default(false) }), onSubmit: () => undefined })
  const note = nf.values.note
  const checked = nf.values.checked
  const [error, setError] = useState<string | null>(null)
  const pending = r.status === 'PENDING'
  const retired = isRetired(r.requestType)
  const canDecide = pending && canManage && !retired

  async function decide(kind: 'approve' | 'reject') {
    if (kind === 'reject' && !textField('A decision note', 3, 255).isValidSync(note)) {
      void nf.setFieldTouched('note', true, false)
      void nf.setFieldError('note', 'A decision note of at least 3 characters is required to reject.')
      setError('A decision note is required to reject.')
      toast.warning('Add a decision note', { description: 'A note is required to reject a request.' })
      return
    }
    setBusy(true); setError(null)
    try {
      await api(`/treasury/requests/${r.requestId}/${kind}`, { method: 'POST', body: kind === 'reject' ? { reason: note.trim() } : undefined, idempotencyKey: newIdempotencyKey() })
      if (kind === 'approve') toast.success('Request approved', { description: 'The money has moved.' })
      else toast.warning('Request rejected', { description: 'No money moved. The requester can see your note.' })
      onDone()
    } catch (err) {
      setError(reportError(err, kind === 'approve' ? 'Approval failed' : 'Rejection failed', 'Could not complete the action.'))
    } finally { setBusy(false) }
  }

  const FACT_ICON: Record<string, LucideIcon> = { 'Type': Landmark, 'Requested by': UserRound, 'Requested': CalendarDays, 'Agent code': Hash, 'Location': MapPin, 'Float account': Wallet, 'Reason': MessageSquare, 'External reference': FileText }
  const facts: [string, string][] = [
    ['Type', TYPE_LABEL[r.requestType]],
    ['Requested by', r.requestedByUserName || (r.agentName ?? '—')],
    ['Requested', formatDateTime(r.createdAt)],
    ...(r.agentName ? [['Agent code', r.agentNumber ?? '—'], ['Location', [r.district, r.region].filter(Boolean).join(', ') || '—'], ['Float account', r.accountNumber ?? '—']] as [string, string][] : []),
    ['Reason', r.reason || '—'],
    ...(r.externalReference ? [['External reference', r.externalReference]] as [string, string][] : []),
  ]

  return (
    <SidePanel open icon={Coins} title={r.requestRef} onClose={onClose}
      footer={canDecide ? (
        <div className="flex flex-col gap-3">
          <ReasonBox id="tr-note" name="note" label="Decision note (required to reject)" required={false} rows={3} placeholder="e.g. Slip matched on CRDB statement, 09:41" value={nf.values.note} onChange={nf.handleChange} onBlur={nf.handleBlur} error={nf.errors.note} />
          {r.hasSlip && <label className="flex items-start gap-2.5 rounded-xl bg-blue-50 p-3 text-sm font-semibold text-brand-dark"><input type="checkbox" name="checked" checked={checked} onChange={nf.handleChange} className="mt-0.5 h-4 w-4" />I checked the escrow statement. {formatTzs(r.amount)} arrived with the reference {r.agentNumber}.</label>}
          {error && <p role="alert" className="text-sm font-medium text-[#BE123C]">{error}</p>}
          <div className="flex gap-2">
            <Button block loading={busy} disabled={r.hasSlip && !checked} onClick={() => void decide('approve')}>Approve {formatTzs(r.amount, { symbol: false })}</Button>
            <Button variant="danger" disabled={busy} onClick={() => void decide('reject')}>Reject</Button>
          </div>
        </div>
      ) : undefined}>
      {r.hasSlip && <DetailCard title="Deposit slip" icon={FileText}><div className="pb-2.5 pt-1"><SlipView requestId={r.requestId} />
        <p className="mt-2 text-xs text-muted">Find slip <b>{r.externalReference}</b> on the escrow statement, for {formatTzs(r.amount)}, with the reference <b>{r.agentNumber}</b>.</p></div></DetailCard>}
      <DetailCard title="Request details" icon={Info}>
        <DetailRow icon={Activity} label="Status"><StatusBadge status={r.status} /></DetailRow>
        {facts.map(([k, v]) => <DetailRow key={k} icon={FACT_ICON[k]} label={k}>{v}</DetailRow>)}
      </DetailCard>

      <DetailCard title="History" icon={History}>
      <ol className="flex flex-col gap-3 pb-3 pt-1 text-sm">
        <li className="flex gap-3"><span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" /><span><b>Requested</b>{r.requestedByUserName ? ` by ${r.requestedByUserName}` : ''}<br /><span className="text-xs text-muted">{formatDateTime(r.createdAt)}</span></span></li>
        {!pending && <li className="flex gap-3"><span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${r.status === 'APPROVED' ? 'bg-teal-500' : 'bg-rose-500'}`} /><span><b>{r.status === 'APPROVED' ? 'Approved' : 'Rejected'}</b>{r.decidedByUserName ? ` by ${r.decidedByUserName}` : ''}<br /><span className="text-xs text-muted">{formatDateTime(r.decidedAt)}</span>{r.decisionNote && <><br /><span>{r.decisionNote}</span></>}</span></li>}
      </ol>
      </DetailCard>

      {retired && pending && (
        <div role="status" className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><b>This request type is retired.</b> Float now comes straight from escrow, so this old request cannot be decided.</div>
      )}
      {pending && !canManage && <p className="mt-4 text-sm text-muted">You can view this request but cannot decide it.</p>}
    </SidePanel>
  )
}

type RefillValues = { source: 'COMPANY_FUNDING' | 'REVENUE'; amount: string; description: string }

function RefillPanel({ balances, onClose, onDone }: { balances: TreasuryBalances | null | undefined; onClose: () => void; onDone: () => void }) {
  const funding = Number(amountOf(balances?.companyFundingBalance ?? 0))
  const revenue = Number(amountOf(balances?.revenueBalance ?? 0))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attemptKey] = useState(newIdempotencyKey) // one key per opened form; a double tap re-sends the same key
  const f = useFormik<RefillValues>({
    initialValues: { source: funding > 0 ? 'COMPANY_FUNDING' : 'REVENUE', amount: '', description: '' },
    validateOnMount: true,
    validationSchema: yup.object({
      source: yup.string().required(),
      // The pool can only be filled with what the chosen balance holds.
      amount: amountField({ label: 'an amount' }).test('covered', 'This is more than the balance you chose to take it from.', (v, ctx) => {
        const n = normalizeAmount(v ?? '')
        return !n || Number(n) <= (ctx.parent.source === 'COMPANY_FUNDING' ? funding : revenue)
      }),
      description: textField('A description', 3, 255),
    }),
    onSubmit: (v) => submit(v),
  })
  const clean = normalizeAmount(f.values.amount)
  const source = f.values.source
  const valid = f.isValid

  async function submit(v: RefillValues) {
    setBusy(true); setError(null)
    try {
      await api('/treasury/commission/topup', { method: 'POST', body: { amount: normalizeAmount(v.amount), description: v.description.trim(), source: v.source }, idempotencyKey: attemptKey })
      toast.success('Commission pool funded', { description: source === 'COMPANY_FUNDING' ? 'The money moved from Company funding to the commission pool.' : 'The money moved from fee revenue to the commission pool.' })
      onDone()
    } catch (err) {
      setError(reportError(err, 'Pool not funded', 'Could not fund the commission pool.'))
    } finally { setBusy(false) }
  }

  return (
    <Modal open icon={Coins} radius="small" width={480} title="Fund commission pool" subtitle="One finance staff member" onClose={onClose}
      footer={<div className="flex flex-col gap-3">{error && <p role="alert" className="text-sm font-medium text-[#BE123C]">{error}</p>}
        <Button block loading={busy} disabled={!valid} onClick={() => void f.submitForm()}>Fund pool {valid ? `with ${formatTzs(clean)}` : ''}</Button></div>}>
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Take the money from
          <select name="source" value={source} onChange={f.handleChange} className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal">
            <option value="COMPANY_FUNDING">Company funding · {formatTzs(balances?.companyFundingBalance ?? 0)}</option>
            <option value="REVENUE">Fee revenue · {formatTzs(balances?.revenueBalance ?? 0)}</option></select></label>
        <Field label="Amount (TZS)" name="amount" required inputMode="decimal" value={f.values.amount} onChange={f.handleChange} onBlur={f.handleBlur} error={fieldError(f, 'amount')} hint="Whole shillings, e.g. 5,000,000" />
        <Field label="Description" name="description" required value={f.values.description} onChange={f.handleChange} onBlur={f.handleBlur} error={fieldError(f, 'description')} maxLength={255} hint="Why the pool needs funding, e.g. start of month" />
        <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Sandbox · demo money. The money moves to the commission pool straight away, and agents are paid their commission from it. It must be covered by the balance you choose.</p>
      </div>
    </Modal>
  )
}
