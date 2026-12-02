import { Activity, Banknote, Coins, Hash, Mail, MapPin, Phone, Receipt, Store, UserCheck, UserX, WalletCards } from 'lucide-react'
import { fieldError } from '../../../shared/lib/forms'
import * as yup from 'yup'
import { textField } from '../../../shared/lib/forms'
import { ReasonBox } from '../../../shared/ui/ReasonBox'
import { sortRows, useSort } from '../../../shared/lib/sorting'
import { columnMatches, inDateRange, useColumnFilters } from '../../../shared/lib/columnFilters'
import { ColumnDate, ColumnSelect, SortHeader } from '../../../shared/ui/ColumnFilter'
import { Link } from 'react-router-dom'
import { PAGE_SIZE } from '../../../shared/lib/paging'
import { Pager } from '../../../shared/ui/Pager'
import { RowMenu } from '../../../shared/ui/RowMenu'
import { useFormik } from 'formik'
import { useMemo, useState } from 'react'
import { ApiError, api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { useSession } from '../../../shared/auth/context'
import { formatDate } from '../../../shared/lib/dates'
import { downloadCsv } from '../../../shared/lib/csv'
import { formatTzs } from '../../../shared/lib/money'
import { formatPhone, maskEmail, maskPhone, toE164Tz } from '../../../shared/lib/phone'
import { Button, EmptyState, ErrorState, Field, LoadingState } from '../../../shared/ui/controls'
import { Avatar, BalanceBlock, ExportButton, FilterBar, KpiRow, PageHeader, PersonCell, SearchField, TableCard } from '../../../shared/ui/console'
import { rowProps } from '../../../shared/ui/rowProps'
import { Modal } from '../../../shared/ui/Modal'
import { ResetPinButton } from '../../../shared/ui/ResetPinButton'
import { AccountStatementSection } from '../../../shared/ui/AccountStatementSection'
import { DetailCard, DetailRow, SidePanel, StatusBadge } from '../../../shared/ui/SidePanel'
import { reportError, toast } from '../../../shared/ui/toast'
import { formatTin, onboardAgentSchema, type OnboardAgentValues } from './onboardSchema'

interface AgentRow {
  agentId: string
  agentNumber: string
  firstName: string
  middleName: string | null
  lastName: string
  phone: string
  regionName: string | null
  districtName: string | null
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'
  floatAccount: { accountNumber: string; balance: number | string } | null
  commissionAccount: { accountNumber: string; balance: number | string } | null
  createdAt: string
}
interface AgentList {
  summary: { totalAgents: number; activeAgents: number; suspendedAgents: number; totalAgentFloatBalance: number | string }
  agents: AgentRow[]
  totalElements: number
}
interface Region { id: string; name: string }
interface District { id: string; name: string; regionId: string }

const NO_RANGE = { from: '', to: '' }
const STATUS_OPTIONS: [string, string][] = [['ACTIVE', 'Active'], ['SUSPENDED', 'Suspended'], ['DEACTIVATED', 'Deactivated']]

const SORT: Record<string, (a: AgentRow) => string | number | null> = {
  id: (a) => a.agentNumber, name: (a) => `${a.firstName} ${a.lastName}`, region: (a) => a.regionName, phone: (a) => a.phone,
  float: (a) => Number(a.floatAccount?.balance ?? 0), status: (a) => a.status, joined: (a) => Date.parse(a.createdAt),
}

type Panel = { kind: 'onboard' } | { kind: 'status'; agent: AgentRow } | null

export default function AgentsPage() {
  const { has } = useSession()
  const canTx = has('TRANSACTION_VIEW_ALL')
  const cf = useColumnFilters()
  const sort = useSort()
  const [search, setSearch] = useState('')
  const [panel, setPanel] = useState<Panel>(null)
  const state = useApi<AgentList>((signal) => api('/agents', { query: { size: 100 }, signal }), [])

  const regions = useMemo(() => [...new Set((state.data?.agents ?? []).map((a) => a.regionName).filter((r): r is string => Boolean(r)))].sort(), [state.data])
  const [page, setPage] = useState(0)
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (state.data?.agents ?? []).filter((a) =>
      columnMatches(cf.values, 'region', a.regionName) && columnMatches(cf.values, 'status', a.status) && inDateRange(cf.ranges, 'date', a.createdAt)
      && (!q || [`${a.firstName} ${a.lastName}`, a.agentNumber, a.phone].some((v) => v?.toLowerCase().includes(q))))
  }, [state.data, search, cf.values, cf.ranges])
  const rows = sortRows(filtered, sort.sort, SORT)
  const regionOptions: [string, string][] = regions.map((r) => [r, r])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const shown = rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)

  const s = state.data?.summary
  const canUpdate = has('AGENT_UPDATE')
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Agents" subtitle="Staff onboard agents. Float and commission are live ledger balances."
        action={has('AGENT_ONBOARD') ? <Button onClick={() => setPanel({ kind: 'onboard' })}>Onboard agent</Button> : undefined} />

      {s && <KpiRow items={[
        { label: 'Total agents', value: String(s.totalAgents), icon: Store },
        { label: 'Active', value: String(s.activeAgents), icon: UserCheck },
        { label: 'Suspended', value: String(s.suspendedAgents), icon: UserX },
        { label: 'Total float', value: formatTzs(s.totalAgentFloatBalance, { symbol: false }), unit: 'TZS', icon: Banknote },
      ]} />}

      <FilterBar label="Filter agents" active={Boolean(search) || cf.active} onClear={() => { setSearch(''); cf.clear() }}>
        <SearchField id="f-q" value={search} onChange={setSearch} placeholder="Search by agent ID, name or phone" />
        <ColumnSelect id="f-status" label="Status" allLabel="All statuses" options={STATUS_OPTIONS} selected={cf.values.status ?? []} onChange={(v) => cf.set('status', v)} />
        <ColumnSelect id="f-region" label="Region" allLabel="All regions" options={regionOptions} selected={cf.values.region ?? []} onChange={(v) => cf.set('region', v)} />
        <ColumnDate id="f-date" label="Joined" range={cf.ranges.date ?? NO_RANGE} onChange={(r) => cf.setRange('date', r)} />
      </FilterBar>

      <TableCard title="All agents" icon={Store} action={<ExportButton disabled={rows.length === 0} onClick={() => exportCsv(rows)} />}>
        {state.loading && !state.data ? <LoadingState /> : state.error && !state.data ? <ErrorState error={state.error} onRetry={state.reload} /> : (
          <>
<div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">#</th><th className="font-semibold"><SortHeader label="Agent ID" k="id" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Agent name" k="name" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Region" k="region" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Phone Number" k="phone" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Float (TZS)" k="float" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Status" k="status" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Joined" k="joined" sort={sort.sort} onSort={sort.toggle} /></th>{canTx && <th className="text-center font-semibold">Transactions</th>}<th className="px-5 text-center font-semibold">Action</th></tr></thead>
              <tbody>
                {shown.map((a, i) => (
                  <tr key={a.agentId} {...rowProps(() => setPanel({ kind: 'status', agent: a }), `Open ${a.firstName} ${a.lastName}`)}>
                    <td className="px-5 py-3 text-muted">{current * PAGE_SIZE + i + 1}</td>
                    <td className="font-mono text-xs">{a.agentNumber}</td>
                    <td><PersonCell name={`${a.firstName} ${a.lastName}`} /></td>
                    <td>{a.regionName ?? '—'}</td>
                    <td className="whitespace-nowrap tabular-nums">{a.phone}</td>
                                        <td className="text-right font-bold tabular-nums">{formatTzs(a.floatAccount?.balance, { symbol: false })}</td>
                    <td><StatusBadge status={a.status} label={a.status.charAt(0) + a.status.slice(1).toLowerCase()} /></td>
                    <td className="whitespace-nowrap text-xs">{formatDate(a.createdAt)}</td>
                    {canTx && <td className="text-center"><Link to={`/console/agents/${a.agentId}/transactions`} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} aria-label={`Transactions of ${`${a.firstName} ${a.lastName}`}`}
                      className="text-xs font-medium text-blue-500 no-underline transition-colors hover:font-bold hover:text-blue-700 hover:underline focus-visible:text-blue-700 focus-visible:underline">View</Link></td>}
                    <td className="px-5 text-center"><RowMenu label={`${a.firstName} ${a.lastName}`} items={[{ label: 'View details', onSelect: () => setPanel({ kind: 'status', agent: a }) }]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && ((state.data?.agents ?? []).length === 0 ? <EmptyState title="No agents yet." /> : <EmptyState title="Nobody matches these filters." />)}
          <Pager page={current} pages={pages} onPage={setPage} />
        </>
        )}
      </TableCard>

      {panel?.kind === 'onboard' && <OnboardDialog onClose={() => setPanel(null)} onDone={() => { setPanel(null); state.reload() }} />}
      {panel?.kind === 'status' && <StatusPanel agent={panel.agent} canUpdate={canUpdate} onClose={() => setPanel(null)} onDone={() => { setPanel(null); state.reload() }} />}
    </div>
  )
}

const INITIAL: OnboardAgentValues = { businessName: '', tinNumber: '', firstName: '', middleName: '', lastName: '', gender: '', dateOfBirth: '', phone: '', email: '', regionId: '', districtId: '' }
const SELECT = 'h-12 rounded-xl border bg-white px-3 text-base font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 disabled:bg-slate-100'

function SectionTitle({ children }: { children: string }) {
  return <h3 className="col-span-2 mb-0.5 mt-3 text-xs font-bold uppercase tracking-wider text-muted first:mt-0">{children}</h3>
}

function OnboardDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const f = useFormik<OnboardAgentValues>({
    initialValues: INITIAL,
    validationSchema: onboardAgentSchema,
    onSubmit: async (values, { setErrors }) => {
      const v = onboardAgentSchema.cast(values)
      try {
        await api('/agents/onboard', {
            method: 'POST',
            body: {
              businessName: v.businessName, tinNumber: formatTin(v.tinNumber),
              firstName: v.firstName, middleName: v.middleName || undefined, lastName: v.lastName, gender: v.gender,
              dateOfBirth: v.dateOfBirth, phone: toE164Tz(v.phone), email: v.email.toLowerCase(), regionId: v.regionId, districtId: v.districtId,
            },
          })
        toast.success('Agent onboarded', { description: `${v.businessName} is active. A one-time PIN was emailed to ${maskEmail(v.email)}.` })
        onDone()
      } catch (err) {
        if (err instanceof ApiError) {
          // Duplicates come back as a message; put them under the field they belong to.
          const fields: Record<string, string> = { ...err.fieldErrors }
          if (!Object.keys(fields).length && err.status === 409) {
            if (/phone/i.test(err.message)) fields.phone = 'This phone already belongs to another user'
            else if (/email/i.test(err.message)) fields.email = 'Email already exists'
          }
          if (Object.keys(fields).length) {
            setErrors(fields)
            toast.error('Please check the highlighted fields', { description: Object.values(fields)[0] })
            return
          }
        }
        reportError(err, 'Could not onboard the agent', 'Could not onboard the agent.')
      }
    },
  })

  const regions = useApi<Region[]>((signal) => api('/locations/regions', { signal }), [])
  const districts = useApi<District[]>((signal) => f.values.regionId ? api('/locations/districts', { query: { regionId: f.values.regionId }, signal }) : Promise.resolve([]), [f.values.regionId])

  // Errors show once a submit was attempted, like the other forms.
  const err = (k: keyof OnboardAgentValues) => (f.submitCount > 0 ? f.errors[k] : undefined)
  const bad = f.submitCount > 0 ? Object.keys(f.errors).length : 0
  const text = (k: keyof OnboardAgentValues) => ({ id: `ob-${k}`, name: k, value: f.values[k], onChange: f.handleChange, error: err(k) })

  return (
    <Modal open icon={Store} title="Onboard agent" onClose={onClose}
      subtitle="The agent is active as soon as you save. A one-time PIN is emailed to the owner."
      footer={<>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" form="onboard-form" loading={f.isSubmitting}>Onboard agent and send PIN</Button>
      </>}>
      <form id="onboard-form" onSubmit={f.handleSubmit} noValidate className="grid grid-cols-2 gap-x-4 gap-y-3.5">
        <SectionTitle>Business</SectionTitle>
        <Field label="Business name" required placeholder="e.g. Tegeta Mobile Point" {...text('businessName')} />
        <Field label="TIN" required inputMode="numeric" placeholder="123-456-789" {...text('tinNumber')} />

        <SectionTitle>Owner</SectionTitle>
        <Field label="First name" required autoComplete="off" {...text('firstName')} />
        <Field label="Middle name (optional)" autoComplete="off" {...text('middleName')} />
        <Field label="Last name" required autoComplete="off" {...text('lastName')} />
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Gender <span aria-hidden="true" className="text-rose-600">*</span>
          <select name="gender" value={f.values.gender} onChange={f.handleChange} aria-invalid={err('gender') ? true : undefined} className={`${SELECT} ${err('gender') ? 'border-[#E11D48]' : 'border-slate-300'}`}>
            <option value="">Choose</option><option value="FEMALE">Female</option><option value="MALE">Male</option></select>
          {err('gender') && <span role="alert" className="text-xs font-medium text-[#BE123C]">{err('gender')}</span>}</label>
        <Field label="Date of birth" required type="date" {...text('dateOfBirth')} />
        <Field label="Phone" required type="tel" inputMode="tel" placeholder="0713 880 412" {...text('phone')} />
        <div className="col-span-2"><Field label="Email" required type="email" inputMode="email" placeholder="owner@example.com" {...text('email')} /></div>

        <SectionTitle>Location</SectionTitle>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Region <span aria-hidden="true" className="text-rose-600">*</span>
          <select name="regionId" value={f.values.regionId} onChange={(e) => { void f.setValues({ ...f.values, regionId: e.target.value, districtId: '' }) }}
            aria-invalid={err('regionId') ? true : undefined} className={`${SELECT} ${err('regionId') ? 'border-[#E11D48]' : 'border-slate-300'}`}>
            <option value="">{regions.loading ? 'Loading…' : 'Choose region'}</option>{regions.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
          {err('regionId') && <span role="alert" className="text-xs font-medium text-[#BE123C]">{err('regionId')}</span>}</label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">District <span aria-hidden="true" className="text-rose-600">*</span>
          <select name="districtId" value={f.values.districtId} onChange={f.handleChange} disabled={!f.values.regionId}
            aria-invalid={err('districtId') ? true : undefined} className={`${SELECT} ${err('districtId') ? 'border-[#E11D48]' : 'border-slate-300'}`}>
            <option value="">{!f.values.regionId ? 'Choose a region first' : districts.loading ? 'Loading…' : 'Choose district'}</option>{districts.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          {err('districtId') && <span role="alert" className="text-xs font-medium text-[#BE123C]">{err('districtId')}</span>}</label>

        <div className="col-span-2 mt-1 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-[13px] leading-normal text-blue-900">
          The agent gets an agent number, a float wallet at 0 TZS and a commission wallet. They can serve customers after their first float top-up. Saving is written to the audit log.
        </div>
        <p role="alert" className="col-span-2 min-h-[20px] text-[13px] font-semibold text-[#DC2626]">{bad ? `Fix the ${bad} highlighted field${bad > 1 ? 's' : ''}.` : ''}</p>
      </form>
    </Modal>
  )
}

function StatusPanel({ agent, canUpdate, onClose, onDone }: { agent: AgentRow; canUpdate: boolean; onClose: () => void; onDone: () => void }) {
  const { has } = useSession()
  const [next, setNext] = useState<'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'>(agent.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rf = useFormik({ initialValues: { reason: '' }, validationSchema: yup.object({ reason: textField('A reason', 3, 255) }), validateOnMount: true, onSubmit: (v) => submit(v.reason) })
  // The list does not carry the email; the single-agent endpoint does.
  const detail = useApi<{ email: string; tillNumber?: string }>((signal) => api(`/agents/${agent.agentId}`, { signal }), [agent.agentId])

  async function submit(reason: string) {
    setBusy(true); setError(null)
    try {
      await api(`/agents/${agent.agentId}/status`, { method: 'PATCH', body: { status: next, reason: reason.trim() } })
      if (next === 'ACTIVE') toast.success('Agent reactivated', { description: 'They can serve customers again.' })
      else toast.warning(`Agent ${next.toLowerCase()}`, { description: 'They cannot serve customers until reactivated.' })
      onDone()
    } catch (err) {
      setError(reportError(err, 'Status not changed', 'Could not change the status.'))
    } finally { setBusy(false) }
  }

  return (
    <SidePanel open title={`${agent.firstName} ${agent.lastName}`} onClose={onClose}
      leading={<Avatar name={`${agent.firstName} ${agent.lastName}`} size={48} />}
      footer={canUpdate ? <div className="flex flex-col gap-3">{error && <p role="alert" className="text-sm font-medium text-[#BE123C]">{error}</p>}
        <Button block variant={next === 'ACTIVE' ? 'primary' : 'danger'} loading={busy} disabled={!rf.isValid || next === agent.status} onClick={() => void rf.submitForm()}>
          {next === 'ACTIVE' ? 'Reactivate agent' : next === 'SUSPENDED' ? 'Suspend agent' : 'Deactivate agent'}</Button></div> : undefined}>
      <BalanceBlock label="Float balance" value={formatTzs(agent.floatAccount?.balance)} note={agent.floatAccount ? `Account ${agent.floatAccount.accountNumber}` : undefined} />
      <DetailCard title="Agent details" icon={Store}>
        <DetailRow icon={Hash} label="Agent ID">{agent.agentNumber}</DetailRow>
        <DetailRow icon={Activity} label="Status"><StatusBadge status={agent.status} /></DetailRow>
        <DetailRow icon={Phone} label="Phone">{formatPhone(agent.phone)}</DetailRow>
        <DetailRow icon={Mail} label="Email"><span className="break-all">{detail.data?.email ?? '—'}</span></DetailRow>
        <DetailRow icon={MapPin} label="Location">{[agent.districtName, agent.regionName].filter(Boolean).join(', ') || '—'}</DetailRow>
        <DetailRow icon={Receipt} label="Till number"><span className="font-mono">{detail.data?.tillNumber ?? '—'}</span></DetailRow>
        <DetailRow icon={WalletCards} label="Float account"><span className="font-mono">{agent.floatAccount?.accountNumber ?? '—'}</span></DetailRow>
        <DetailRow icon={Banknote} label="Float balance">{formatTzs(agent.floatAccount?.balance)}</DetailRow>
        <DetailRow icon={Coins} label="Commission balance">{formatTzs(agent.commissionAccount?.balance)}</DetailRow>
      </DetailCard>
      <AccountStatementSection surface="Staff console" accounts={[
        ...(agent.floatAccount ? [{ label: 'Float', accountNumber: agent.floatAccount.accountNumber }] : []),
        ...(agent.commissionAccount ? [{ label: 'Commission', accountNumber: agent.commissionAccount.accountNumber }] : []),
      ]} />
      {canUpdate && <div className="mt-5 flex flex-col gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Change status to
          <select value={next} onChange={(e) => setNext(e.target.value as typeof next)} className="h-12 rounded-xl border border-slate-300 px-3 text-base font-semibold">
            <option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="DEACTIVATED">Deactivated</option></select></label>
        <ReasonBox id="ag-reason" name="reason" label="Reason" rows={3} value={rf.values.reason} onChange={rf.handleChange} onBlur={rf.handleBlur} error={fieldError(rf, 'reason')} />
        <p className="text-xs text-muted">The reason is required and is recorded in the audit log with your name.</p>
      </div>}
      {has('AGENT_PIN_RESET') && <div className="mt-5"><ResetPinButton path={`/agents/${agent.agentId}/reset-pin`} name={`${agent.firstName} ${agent.lastName}`} /></div>}
    </SidePanel>
  )
}

function exportCsv(rows: AgentRow[]) {
  downloadCsv('agents.csv',
    ['Agent ID', 'Agent', 'District', 'Region', 'Phone', 'Float (TZS)', 'Commission (TZS)', 'Status', 'Joined'],
    rows.map((a) => [a.agentNumber, `${a.firstName} ${a.lastName}`, a.districtName, a.regionName, maskPhone(a.phone),
      formatTzs(a.floatAccount?.balance, { symbol: false }), formatTzs(a.commissionAccount?.balance, { symbol: false }), a.status, formatDate(a.createdAt)]))
}
