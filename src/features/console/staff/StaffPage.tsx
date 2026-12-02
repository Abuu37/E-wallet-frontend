import { Activity, Ban, CalendarDays, Hash, Mail, Pencil, Phone, ShieldCheck, UserCog, UserPlus, UserX } from 'lucide-react'
import { useFormik } from 'formik'
import * as yup from 'yup'
import { emailField, fieldError, optionalText, textField, tzPhoneField } from '../../../shared/lib/forms'
import { sortRows, useSort } from '../../../shared/lib/sorting'
import { columnMatches, useColumnFilters } from '../../../shared/lib/columnFilters'
import { ColumnSelect, SortHeader } from '../../../shared/ui/ColumnFilter'
import { PAGE_SIZE } from '../../../shared/lib/paging'
import { Pager } from '../../../shared/ui/Pager'
import { RowMenu } from '../../../shared/ui/RowMenu'
import { useMemo, useState } from 'react'
import { ApiError, api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { useSession } from '../../../shared/auth/context'
import { ResetPinButton } from '../../../shared/ui/ResetPinButton'
import { formatDateTime } from '../../../shared/lib/dates'
import { downloadCsv } from '../../../shared/lib/csv'
import { formatPhone, toE164Tz } from '../../../shared/lib/phone'
import { Button, EmptyState, ErrorState, Field, LoadingState } from '../../../shared/ui/controls'
import { ExportButton, FilterBar, KpiRow, PageHeader, PersonCell, SearchField, TableCard } from '../../../shared/ui/console'
import { rowProps } from '../../../shared/ui/rowProps'
import { Modal } from '../../../shared/ui/Modal'
import { DetailCard, DetailRow, SidePanel, StatusBadge } from '../../../shared/ui/SidePanel'
import { reportError, toast } from '../../../shared/ui/toast'

interface StaffRow { staffId: string; staffNo: string; firstName: string; middleName: string | null; lastName: string; phoneNumber: string; email: string; jobTitle: string; status: string; roleName: string | null }
interface StaffDetail extends StaffRow { userId: string; createdAt: string; updatedAt: string }

/** Only admins and staff exist in the back office. Only an admin can create or promote an admin. */
const ROLE_OPTIONS: [string, string][] = [['STAFF', 'Staff: sees what the admin has ticked'], ['ADMIN', 'Admin: controls the whole app']]

const STATUS_OPTIONS: [string, string][] = [['ACTIVE', 'Active'], ['SUSPENDED', 'Suspended'], ['DISABLED', 'Disabled']]

const SORT: Record<string, (s: StaffRow) => string | number | null> = {
  name: (s) => `${s.firstName} ${s.lastName}`, no: (s) => s.staffNo, job: (s) => s.jobTitle, role: (s) => s.roleName, phone: (s) => s.phoneNumber, status: (s) => s.status,
}

type Panel = { kind: 'add' } | { kind: 'edit'; id: string } | null

export default function StaffPage() {
  const { has } = useSession()
  const [panel, setPanel] = useState<Panel>(null)
  const [search, setSearch] = useState('')
  const cf = useColumnFilters()
  const sort = useSort()
  const state = useApi<StaffRow[] | { staff?: StaffRow[] }>((signal) => api('/staff', { signal }), [])
  const all: StaffRow[] = useMemo(() => (Array.isArray(state.data) ? state.data : state.data?.staff ?? []), [state.data])

  const [page, setPage] = useState(0)
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return all.filter((s) => columnMatches(cf.values, 'status', s.status) && columnMatches(cf.values, 'role', s.roleName)
      && (!q || [`${s.firstName} ${s.lastName}`, s.staffNo, s.phoneNumber, s.jobTitle].some((v) => v?.toLowerCase().includes(q))))
  }, [all, search, cf.values])
  const rows = sortRows(filtered, sort.sort, SORT)
  const roleOptions: [string, string][] = [...new Set(all.map((s) => s.roleName).filter((r): r is string => Boolean(r)))].sort().map((r) => [r, r])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const shown = rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)
  const count = (st: string) => all.filter((s) => s.status === st).length

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Staff" subtitle="Back-office users. Each person has one role; permissions come from the role."
        action={has('STAFF_MANAGE') ? <Button onClick={() => setPanel({ kind: 'add' })}>Add staff</Button> : undefined} />

      {state.data && <KpiRow items={[
        { label: 'Total staff', value: String(all.length), icon: UserCog },
        { label: 'Active', value: String(count('ACTIVE')), icon: ShieldCheck },
        { label: 'Suspended', value: String(count('SUSPENDED')), icon: Ban },
        { label: 'Disabled', value: String(count('DISABLED')), icon: UserX },
      ]} />}

      <FilterBar label="Filter staff" active={Boolean(search) || cf.active} onClear={() => { setSearch(''); cf.clear() }}>
        <SearchField id="kf-q" value={search} onChange={setSearch} placeholder="Search by name, staff number or phone" />
        <ColumnSelect id="kf-status" label="Status" allLabel="All statuses" options={STATUS_OPTIONS} selected={cf.values.status ?? []} onChange={(v) => cf.set('status', v)} />
        <ColumnSelect id="kf-role" label="Role" allLabel="All roles" options={roleOptions} selected={cf.values.role ?? []} onChange={(v) => cf.set('role', v)} />
      </FilterBar>

      <TableCard title="All staff" icon={UserCog} action={<ExportButton disabled={rows.length === 0} onClick={() => exportCsv(rows)} />}>
        {state.loading && !state.data ? <LoadingState /> : state.error && !state.data ? <ErrorState error={state.error} onRetry={state.reload} /> : (
          <>
<div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">#</th><th className="font-semibold"><SortHeader label="Staff member" k="name" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Staff no" k="no" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Job title" k="job" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Role" k="role" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Phone" k="phone" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Status" k="status" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-5 text-center font-semibold">Action</th></tr></thead>
              <tbody>
                {shown.map((s, i) => (
                  <tr key={s.staffId} {...rowProps(() => setPanel({ kind: 'edit', id: s.staffId }), `Open ${s.firstName} ${s.lastName}`)}>
                    <td className="px-5 py-3 text-muted">{current * PAGE_SIZE + i + 1}</td>
                    <td><PersonCell name={`${s.firstName} ${s.lastName}`} sub={s.email} /></td>
                    <td className="font-mono text-xs">{s.staffNo}</td>
                    <td>{s.jobTitle}</td>
                    <td><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">{s.roleName ?? '—'}</span></td>
                    <td className="tabular-nums">{formatPhone(s.phoneNumber)}</td>
                    <td><StatusBadge status={s.status} label={s.status.charAt(0) + s.status.slice(1).toLowerCase()} /></td>
                    <td className="px-5 text-center"><RowMenu label={`${s.firstName} ${s.lastName}`} items={[{ label: 'View details', onSelect: () => setPanel({ kind: 'edit', id: s.staffId }) }]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && (all.length === 0 ? <EmptyState title="Nothing matches these filters." /> : <EmptyState title="Nothing matches these filters." />)}
          <Pager page={current} pages={pages} onPage={setPage} />
        </>
        )}
      </TableCard>

      {panel?.kind === 'add' && <AddPanel onClose={() => setPanel(null)} onDone={() => { setPanel(null); state.reload() }} />}
      {panel?.kind === 'edit' && <EditPanel id={panel.id} canEdit={has('STAFF_MANAGE')} onClose={() => setPanel(null)} onDone={() => { setPanel(null); state.reload() }} />}
    </div>
  )
}

const NAME = /^[\p{L}\s'-]+$/u
const NAME_MSG = 'Letters, spaces, hyphens and apostrophes only'
const addSchema = yup.object({
  firstName: textField('First name', 2, 50).matches(NAME, NAME_MSG),
  middleName: optionalText('Middle name', 50).matches(/^$|^[\p{L}\s'-]+$/u, NAME_MSG),
  lastName: textField('Last name', 2, 50).matches(NAME, NAME_MSG),
  email: emailField,
  phone: tzPhoneField('a phone number'),
  jobTitle: textField('Job title', 2, 80),
})
const editSchema = yup.object({
  firstName: textField('First name', 2, 50).matches(NAME, NAME_MSG),
  middleName: optionalText('Middle name', 50).matches(/^$|^[\p{L}\s'-]+$/u, NAME_MSG),
  lastName: textField('Last name', 2, 50).matches(NAME, NAME_MSG),
  jobTitle: textField('Job title', 2, 80),
})

type AddValues = { firstName: string; middleName: string; lastName: string; email: string; phone: string; jobTitle: string; role: string }
type EditValues = { firstName: string; middleName: string; lastName: string; jobTitle: string; role: string }

/** Which back-office role a staff member holds. Everyone sees the choice; only an admin can pick Admin. */
function RoleSelect({ id, value, onChange, allowAdmin }: { id: string; value: string; onChange: (v: string) => void; allowAdmin: boolean }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5 text-sm font-semibold"><span>Role <span aria-hidden="true" className="text-rose-600">*</span></span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="h-12 rounded-xl border border-slate-300 bg-white px-3 text-base font-medium focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200">
        {ROLE_OPTIONS.filter(([v]) => allowAdmin || v === 'STAFF').map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
}

function AddPanel({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { session } = useSession()
  const isAdmin = session?.roles.includes('ADMIN') ?? false
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const f = useFormik<AddValues>({
    initialValues: { firstName: '', middleName: '', lastName: '', email: '', phone: '', jobTitle: '', role: 'STAFF' },
    validationSchema: addSchema,
    onSubmit: (v) => submit(v),
  })
  const tx = (k: keyof AddValues) => ({ name: k, value: f.values[k], onChange: f.handleChange, onBlur: f.handleBlur, error: fieldError(f, k) })

  async function submit(v: AddValues) {
    setBusy(true); setFormError(null)
    try {
      await api('/staff/onboard', { method: 'POST', body: { ...v, middleName: v.middleName || undefined, phone: toE164Tz(v.phone) } })
      toast.success('Staff member added', { description: 'Their one-time PIN was emailed to them.' })
      onDone()
    } catch (err) {
      if (err instanceof ApiError) void f.setErrors(err.fieldErrors)
      setFormError(reportError(err, 'Staff member not added', 'Could not add the staff member.'))
    } finally { setBusy(false) }
  }

  return (
    <Modal open icon={UserPlus} title="Add staff member" onClose={onClose} width={560}
      subtitle="A one-time PIN is emailed to the new staff member and must be changed at first sign-in."
      footer={<>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" form="add-staff-form" loading={busy} disabled={f.submitCount > 0 && !f.isValid}>Add staff member</Button>
      </>}>
      <form id="add-staff-form" onSubmit={f.handleSubmit} noValidate className="flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name" required {...tx('firstName')} />
          <Field label="Last name" required {...tx('lastName')} />
        </div>
        <Field label="Middle name (optional)" {...tx('middleName')} />
        <Field label="Email" type="email" required {...tx('email')} />
        <Field label="Phone" inputMode="tel" hint="+255 is added automatically" required {...tx('phone')} />
        <Field label="Job title" required {...tx('jobTitle')} />
        <RoleSelect id="add-role" value={f.values.role} onChange={(v) => void f.setFieldValue('role', v)} allowAdmin={isAdmin} />
        {formError && <p role="alert" className="text-sm font-medium text-[#BE123C]">{formError}</p>}
      </form>
    </Modal>
  )
}

function EditPanel({ id, canEdit, onClose, onDone }: { id: string; canEdit: boolean; onClose: () => void; onDone: () => void }) {
  const { session } = useSession()
  const isAdmin = session?.roles.includes('ADMIN') ?? false
  const detail = useApi<StaffDetail>((signal) => api(`/staff/${id}`, { signal }), [id])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const d = detail.data
  const ef = useFormik<EditValues>({
    enableReinitialize: true,
    initialValues: { firstName: d?.firstName ?? '', middleName: d?.middleName ?? '', lastName: d?.lastName ?? '', jobTitle: d?.jobTitle ?? '', role: d?.roleName ?? 'STAFF' },
    validationSchema: editSchema,
    onSubmit: (v) => submit(v),
  })
  const form = d ? ef.values : null
  const ex = (k: keyof EditValues) => ({ name: k, value: ef.values[k], onChange: ef.handleChange, onBlur: ef.handleBlur, error: fieldError(ef, k), disabled: !canEdit })

  async function submit(form: EditValues) {
    setBusy(true); setError(null)
    try {
      await api(`/staff/${id}`, { method: 'PUT', body: { ...form, middleName: form.middleName || undefined, role: isAdmin ? form.role : undefined } })
      toast.success('Staff member updated')
      onDone()
    } catch (err) {
      setError(reportError(err, 'Changes not saved', 'Could not save the changes.'))
    } finally { setBusy(false) }
  }

  return (
    <SidePanel open icon={UserCog} title={d ? `${d.firstName} ${d.lastName}` : 'Staff member'} onClose={onClose}>
      {detail.loading ? <LoadingState /> : detail.error ? <ErrorState error={detail.error} onRetry={detail.reload} /> : d && form && (
        <form onSubmit={ef.handleSubmit} noValidate className="flex flex-col gap-3.5">
          {/* Identity fields are read-only: they cannot change after onboarding. */}
          <DetailCard title="Staff details" icon={UserCog}>
            <DetailRow icon={Activity} label="Status"><StatusBadge status={d.status} /></DetailRow>
            <DetailRow icon={Hash} label="Staff number">{d.staffNo}</DetailRow>
            <DetailRow icon={Mail} label="Email"><span className="break-all">{d.email}</span></DetailRow>
            <DetailRow icon={Phone} label="Phone">{formatPhone(d.phoneNumber)}</DetailRow>
            <DetailRow icon={CalendarDays} label="Added">{formatDateTime(d.createdAt)}</DetailRow>
          </DetailCard>
          <section aria-label="Edit details" className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-4">
            <h3 className="flex items-center gap-2 text-sm font-extrabold"><Pencil aria-hidden="true" size={16} className="text-brand" /> Edit details</h3>
            <Field label="First name" required {...ex('firstName')} />
            <Field label="Middle name (optional)" {...ex('middleName')} />
            <Field label="Last name" required {...ex('lastName')} />
            <Field label="Job title" required {...ex('jobTitle')} />
            {isAdmin && canEdit && <RoleSelect id="edit-role" value={ef.values.role} onChange={(v) => void ef.setFieldValue('role', v)} allowAdmin />}
          </section>
          {error && <p role="alert" className="text-sm font-medium text-[#BE123C]">{error}</p>}
          {canEdit && <Button type="submit" block loading={busy} disabled={!ef.dirty || !ef.isValid}>Save changes</Button>}
          {isAdmin && <ResetPinButton path={`/staff/${id}/reset-pin`} name={`${d.firstName} ${d.lastName}`} />}
        </form>
      )}
    </SidePanel>
  )
}

function exportCsv(rows: StaffRow[]) {
  downloadCsv('staff.csv',
    ['Staff number', 'Staff member', 'Job title', 'Role', 'Phone', 'Email', 'Status'],
    rows.map((s) => [s.staffNo, `${s.firstName} ${s.lastName}`, s.jobTitle, s.roleName, formatPhone(s.phoneNumber), s.email, s.status]))
}
