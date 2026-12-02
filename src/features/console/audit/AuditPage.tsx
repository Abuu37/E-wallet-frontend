import { ArrowRight, CalendarDays, CheckCircle2, Clock, Crosshair, FileText, GitCompare, Globe, KeyRound, Layers, Lock, MessageSquare, Pencil, PlusCircle, ScrollText, Store, UserCog, UserRound, Users, Vault, XCircle, type LucideIcon } from 'lucide-react'
import { sortRows, useSort } from '../../../shared/lib/sorting'
import { columnMatches, inDateRange, useColumnFilters } from '../../../shared/lib/columnFilters'
import { ColumnDate, ColumnSelect, SortHeader } from '../../../shared/ui/ColumnFilter'
import { useMemo, useState } from 'react'
import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { downloadCsv } from '../../../shared/lib/csv'
import { formatDate, formatDateTime, formatTime } from '../../../shared/lib/dates'
import { Button, EmptyState, ErrorState, LoadingState } from '../../../shared/ui/controls'
import { Avatar, ExportButton, FilterBar, KpiRow, PageHeader, PersonCell, SearchField, TableCard } from '../../../shared/ui/console'
import { rowProps } from '../../../shared/ui/rowProps'
import { Modal } from '../../../shared/ui/Modal'
import { DetailCard, DetailRow } from '../../../shared/ui/SidePanel'

interface Entry {
  id: string
  createdAt: string
  actorId: string | null
  actorName: string
  module: string
  action: string
  entityId: string | null
  beforeJson: string | null
  afterJson: string | null
  reason: string | null
  ipAddress: string | null
}
interface AuditList { entries: Entry[]; page: number; size: number; totalElements: number }

const MODULE_LABEL: Record<string, string> = { ROLE: 'Roles', TREASURY_REQUEST: 'Treasury', AGENT: 'Agents', CUSTOMER: 'Customers', STAFF: 'Staff' }
const ACTION_LABEL: Record<string, string> = {
  ROLE_PERMISSIONS_UPDATE: 'Changed role permissions',
  ROLE_CREATE: 'Created a role',
  TREASURY_REQUEST_CREATE: 'Raised a treasury request',
  TREASURY_REQUEST_APPROVE: 'Approved a treasury request',
  TREASURY_REQUEST_REJECT: 'Rejected a treasury request',
  AGENT_STATUS_CHANGE: 'Changed an agent status',
  CUSTOMER_STATUS_CHANGE: 'Changed a customer status',
  STAFF_ROLE_CHANGE: 'Changed a staff role',
  AGENT_ONBOARD: 'Onboarded an agent',
  AGENT_PIN_RESET: 'Reset an agent PIN',
}

/** One colour and icon per module, so a glance tells roles from agents from treasury. */
const MODULE_STYLE: Record<string, { icon: LucideIcon; tone: string }> = {
  ROLE: { icon: KeyRound, tone: 'bg-violet-50 text-violet-800' },
  AGENT: { icon: Store, tone: 'bg-blue-50 text-blue-800' },
  CUSTOMER: { icon: Users, tone: 'bg-indigo-50 text-indigo-800' },
  STAFF: { icon: UserCog, tone: 'bg-amber-50 text-amber-800' },
  TREASURY_REQUEST: { icon: Vault, tone: 'bg-teal-50 text-teal-800' },
  TREASURY_OPERATION: { icon: Vault, tone: 'bg-teal-50 text-teal-800' },
}
const moduleStyle = (m: string) => MODULE_STYLE[m] ?? { icon: Layers, tone: 'bg-slate-100 text-slate-700' }

/** The kind of action sets the icon: approvals are green, rejections red, new things blue, resets amber. */
function actionStyle(a: string): { icon: LucideIcon; tone: string } {
  if (a.includes('APPROVE')) return { icon: CheckCircle2, tone: 'bg-teal-50 text-teal-700' }
  if (a.includes('REJECT')) return { icon: XCircle, tone: 'bg-rose-50 text-rose-700' }
  if (a.includes('CREATE') || a.includes('ONBOARD')) return { icon: PlusCircle, tone: 'bg-blue-50 text-brand' }
  if (a.includes('RESET')) return { icon: KeyRound, tone: 'bg-amber-50 text-amber-700' }
  if (a.includes('CHANGE') || a.includes('UPDATE')) return { icon: Pencil, tone: 'bg-slate-100 text-slate-700' }
  return { icon: FileText, tone: 'bg-slate-100 text-slate-700' }
}
const moduleLabel = (m: string) => MODULE_LABEL[m] ?? m.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
const actionLabel = (a: string) => ACTION_LABEL[a] ?? a.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())

function parse(json: string | null): Record<string, unknown> | null {
  if (!json) return null
  try {
    const value = JSON.parse(json)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** A readable name for what the entry acted on, taken from what the action recorded. */
function targetOf(e: Entry): string {
  const data = parse(e.afterJson) ?? parse(e.beforeJson)
  const named = data?.role ?? data?.ref
  return typeof named === 'string' ? named : e.entityId ? e.entityId.slice(0, 8) : '—'
}

const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') || '(none)' : v === null || v === undefined ? '—' : String(v))

const NO_RANGE = { from: '', to: '' }
const SORT: Record<string, (e: Entry) => string | number | null> = {
  when: (e) => Date.parse(e.createdAt), staff: (e) => e.actorName, module: (e) => moduleLabel(e.module), action: (e) => actionLabel(e.action), target: (e) => targetOf(e),
}

function ModuleBadge({ module }: { module: string }) {
  const { icon: Icon, tone } = moduleStyle(module)
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}><Icon aria-hidden="true" size={13} />{moduleLabel(module)}</span>
}

function ActionIcon({ action }: { action: string }) {
  const { icon: Icon, tone } = actionStyle(action)
  return <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon size={16} /></span>
}

export default function AuditPage() {
  const [search, setSearch] = useState('')
  const cf = useColumnFilters()
  const sort = useSort()
  const [page, setPage] = useState(0)
  /** Changing a filter returns to the first page. */
  const reset = (set: (v: string) => void) => (v: string) => { set(v); setPage(0) }
  const setFilter = (key: string, ticked: string[]) => { cf.set(key, ticked); setPage(0) }
  const clearFilters = () => { cf.clear(); setPage(0) }
  const setFilterRange = (key: string, r: { from: string; to: string }) => { cf.setRange(key, r); setPage(0) }
  const [open, setOpen] = useState<Entry | null>(null)
  const state = useApi<AuditList>((signal) => api('/audit-logs', { query: { size: 200 }, signal }), [], 30_000)

  const all = useMemo(() => state.data?.entries ?? [], [state.data])
  const modules = useMemo(() => [...new Set(all.map((e) => e.module))].sort(), [all])
  const people = useMemo(() => [...new Set(all.map((e) => e.actorName))].sort(), [all])
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return all.filter((e) => columnMatches(cf.values, 'module', e.module) && columnMatches(cf.values, 'staff', e.actorName) && inDateRange(cf.ranges, 'date', e.createdAt)
      && (!q || [e.actorName, actionLabel(e.action), targetOf(e), e.reason].some((v) => v?.toLowerCase().includes(q))))
  }, [all, search, cf.values, cf.ranges])
  const rows = sortRows(filtered, sort.sort, SORT)
  const todayKey = new Date().toDateString()
  const todayCount = all.filter((e) => new Date(e.createdAt).toDateString() === todayKey).length
  const lastAt = all.length ? all.reduce((a, b) => (Date.parse(a.createdAt) > Date.parse(b.createdAt) ? a : b)).createdAt : null
  const moduleOptions: [string, string][] = modules.map((m) => [m, moduleLabel(m)])
  const staffOptions: [string, string][] = people.map((p) => [p, p])

  const PAGE = 10
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Audit log" subtitle="Who did what, and when. Entries cannot be edited or deleted." />

      <KpiRow items={[
        { label: 'Entries', value: all.length.toLocaleString('en-US'), sub: 'recorded so far', icon: ScrollText },
        { label: 'Today', value: String(todayCount), sub: 'actions since midnight', icon: CalendarDays },
        { label: 'Staff involved', value: String(people.length), sub: 'people with an entry', icon: UserRound },
        { label: 'Last action', value: lastAt ? formatTime(lastAt) : '—', sub: lastAt ? formatDate(lastAt) : 'nothing yet', icon: Clock },
      ]} />

      <FilterBar label="Filter the audit log" active={Boolean(search) || cf.active} onClear={() => { setSearch(''); clearFilters() }}>
        <SearchField id="kf-q" value={search} onChange={reset(setSearch)} placeholder="Search by staff, action, target or reason" />
        <ColumnSelect id="kf-module" label="Module" allLabel="All modules" options={moduleOptions} selected={cf.values.module ?? []} onChange={(v) => setFilter('module', v)} />
        <ColumnSelect id="kf-staff" label="Staff" allLabel="All staff" options={staffOptions} selected={cf.values.staff ?? []} onChange={(v) => setFilter('staff', v)} />
        <ColumnDate id="kf-date" label="Date" range={cf.ranges.date ?? NO_RANGE} onChange={(r) => setFilterRange('date', r)} />
      </FilterBar>

      <TableCard title="Entries" icon={ScrollText} action={<ExportButton disabled={rows.length === 0} onClick={() => exportCsv(rows)} />}>
        {state.loading && !state.data ? <LoadingState /> : state.error && !state.data ? <ErrorState error={state.error} onRetry={state.reload} /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">#</th><th className="font-semibold"><SortHeader label="When" k="when" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Staff" k="staff" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Module" k="module" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Action" k="action" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-5 font-semibold"><SortHeader label="Target" k="target" sort={sort.sort} onSort={sort.toggle} /></th></tr></thead>
                <tbody>
                  {shown.map((e, i) => (
                    <tr key={e.id} {...rowProps(() => setOpen(e), `Open entry: ${actionLabel(e.action)} by ${e.actorName}`)}>
                      <td className="px-5 py-3 text-muted">{page * PAGE + i + 1}</td>
                      <td><b className="block font-semibold">{formatDate(e.createdAt)}</b><span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">{formatTime(e.createdAt)}<span className="rounded bg-slate-100 px-1.5 py-px font-mono text-[10.5px] text-slate-600">{e.id.slice(0, 8)}</span></span></td>
                      <td><PersonCell name={e.actorName} /></td>
                      <td><ModuleBadge module={e.module} /></td>
                      <td><span className="flex items-center gap-2.5 font-bold"><ActionIcon action={e.action} />{actionLabel(e.action)}</span></td>
                      <td className="px-5"><span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">{targetOf(e)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 0 && (all.length === 0 ? <EmptyState title={all.length === 0 ? 'No entries yet' : 'Nothing matches these filters.'} description={all.length === 0 ? 'Staff actions such as role changes, treasury decisions and status changes appear here.' : undefined} /> : <EmptyState title="Nothing matches these filters." description={all.length === 0 ? 'Staff actions such as role changes, treasury decisions and status changes appear here.' : undefined} />)}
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

      {open && <EntryPanel entry={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function EntryPanel({ entry: e, onClose }: { entry: Entry; onClose: () => void }) {
  const before = parse(e.beforeJson)
  const after = parse(e.afterJson)
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])]
  const { icon: ActionIcon, tone } = actionStyle(e.action)
  return (
    <Modal open radius="small" width={560} title={actionLabel(e.action)} onClose={onClose}
      leading={<span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tone}`}><ActionIcon aria-hidden="true" size={22} /></span>}>
      <div className="mb-4 rounded-2xl bg-gradient-to-br from-blue-600 to-blue-800 p-5 text-white">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-blue-100">Done by</span>
          <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono text-[11px]">{e.id.slice(0, 8)}</span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Avatar name={e.actorName} size={44} />
          <div className="flex min-w-0 flex-col"><b className="truncate text-lg leading-tight">{e.actorName}</b>
            <span className="flex items-center gap-1.5 text-[13px] text-blue-100"><CalendarDays aria-hidden="true" size={13} />{formatDateTime(e.createdAt)}</span></div>
        </div>
        <div className="mt-4"><ModuleBadge module={e.module} /></div>
      </div>

      <DetailCard title="Entry details" icon={ScrollText}>
        <DetailRow icon={Crosshair} label="Target"><span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs">{targetOf(e)}</span></DetailRow>
        <DetailRow icon={Globe} label="From address"><span className="font-mono text-xs">{e.ipAddress ?? '—'}</span></DetailRow>
        <div className="flex items-start gap-3 py-2.5 text-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-brand"><MessageSquare aria-hidden="true" size={16} /></span>
          <div className="flex min-w-0 flex-1 flex-col gap-1"><span className="text-muted">Reason</span>
            <p className="rounded-xl bg-surface px-3 py-2 font-semibold">{e.reason ?? '—'}</p></div>
        </div>
      </DetailCard>

      <DetailCard title="What changed" icon={GitCompare}>
        <div className="pb-2.5 pt-1">
          {keys.length === 0 ? <p className="text-sm text-muted">No before or after values were recorded.</p> : (
            <ul className="flex flex-col gap-4">
              {keys.map((k) => {
                const b = before?.[k]
                const a = after?.[k]
                if (Array.isArray(b) || Array.isArray(a)) {
                  const bs = (Array.isArray(b) ? b : []).map(String)
                  const as = (Array.isArray(a) ? a : []).map(String)
                  const added = as.filter((x) => !bs.includes(x))
                  const removed = bs.filter((x) => !as.includes(x))
                  return (
                    <li key={k}>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wide text-muted">{k}</span>
                        <span className="flex gap-1.5 text-[11px] font-bold">
                          {added.length > 0 && <span className="rounded-full bg-teal-50 px-2 py-0.5 text-teal-800">{added.length} added</span>}
                          {removed.length > 0 && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-800">{removed.length} removed</span>}
                        </span>
                      </div>
                      {added.length === 0 && removed.length === 0 ? <p className="text-sm text-muted">No difference</p> : (
                        <ul className="flex flex-wrap gap-1.5 font-mono text-xs">
                          {added.map((x) => <li key={`+${x}`} className="rounded-lg bg-teal-50 px-2.5 py-1.5 font-semibold text-teal-800">+ {x}</li>)}
                          {removed.map((x) => <li key={`-${x}`} className="rounded-lg bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-800">− {x}</li>)}
                        </ul>
                      )}
                    </li>
                  )
                }
                return (
                  <li key={k} className="text-sm"><span className="text-xs font-bold uppercase tracking-wide text-muted">{k}</span>
                    <div className="mt-1.5 grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
                      <span className="rounded-xl bg-slate-100 px-3 py-2"><span className="block text-[11px] font-semibold text-muted">Before</span><b className="break-words">{show(b)}</b></span>
                      <span aria-hidden="true" className="flex items-center text-brand"><ArrowRight size={16} /></span>
                      <span className="rounded-xl bg-blue-50 px-3 py-2"><span className="block text-[11px] font-semibold text-brand-dark">After</span><b className="break-words">{show(a)}</b></span>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </DetailCard>
      <p className="mb-2 flex items-center gap-1.5 text-xs text-muted"><Lock aria-hidden="true" size={13} /> This entry is read-only. The database refuses any change or deletion.</p>
    </Modal>
  )
}

function exportCsv(rows: Entry[]) {
  downloadCsv('audit-log.csv', ['When', 'Staff', 'Module', 'Action', 'Target', 'Reason', 'From address'],
    rows.map((e) => [formatDateTime(e.createdAt), e.actorName, moduleLabel(e.module), actionLabel(e.action), targetOf(e), e.reason, e.ipAddress]))
}
