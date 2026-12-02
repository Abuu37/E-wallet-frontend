import { ClipboardCheck, Lock, ShieldCheck, Store, UserRound, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useFormik } from 'formik'
import * as yup from 'yup'
import { fieldError, optionalText } from '../../../shared/lib/forms'
import { ReasonBox } from '../../../shared/ui/ReasonBox'
import { ApiError, api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { useSession } from '../../../shared/auth/context'
import { Button, ErrorState, LoadingState } from '../../../shared/ui/controls'
import { PageHeader } from '../../../shared/ui/console'
import { SidePanel } from '../../../shared/ui/SidePanel'
import { toast } from '../../../shared/ui/toast'

interface RoleItem { id: string; name: string; description: string; permissionCount: number; userCount: number; permissions: string[]; editable: boolean }
interface ModuleGroup { name: string; description: string; permissions: { name: string; description: string }[] }
interface FixedRole { name: string; description: string; userCount: number; permissions: { name: string; description: string }[] }
interface RolesResponse { roles: RoleItem[]; modules: ModuleGroup[]; fixedRoles: FixedRole[] }

export default function RolesPage() {
  const { session } = useSession()
  // Only an admin changes what a role may do, and only the STAFF role can change. The server enforces both.
  const isAdmin = session?.roles.includes('ADMIN') ?? false
  const state = useApi<RolesResponse>((signal) => api('/roles', { signal }), [])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string[]>>({})
  const [panel, setPanel] = useState<'save' | null>(null)

  const roles = useMemo(() => state.data?.roles ?? [], [state.data])
  const selected = roles.find((r) => r.id === selectedId) ?? roles.find((r) => r.editable) ?? roles[0]
  const draftFor = (r: RoleItem) => drafts[r.id] ?? r.permissions

  const diffs = useMemo(() => roles.flatMap((r) => {
    const draft = drafts[r.id]
    if (!draft) return []
    const added = draft.filter((p) => !r.permissions.includes(p)).sort()
    const removed = r.permissions.filter((p) => !draft.includes(p)).sort()
    return added.length || removed.length ? [{ role: r, added, removed }] : []
  }), [roles, drafts])
  const changes = diffs.reduce((n, d) => n + d.added.length + d.removed.length, 0)

  if (state.loading && !state.data) return <LoadingState label="Loading roles…" />
  if (state.error && !state.data) return <ErrorState error={state.error} onRetry={state.reload} />
  if (!state.data || !selected) return null

  // The admin role holds every permission and is shown ticked and locked.
  const canEdit = isAdmin && selected.editable

  function toggle(role: RoleItem, permission: string) {
    const current = draftFor(role)
    const next = current.includes(permission) ? current.filter((p) => p !== permission) : [...current, permission]
    setDrafts((d) => ({ ...d, [role.id]: next }))
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Roles & access" subtitle="Admins control everything. Tick what staff may open."
        action={isAdmin ? <Button disabled={changes === 0} onClick={() => setPanel('save')}>Save changes · {changes}</Button> : undefined} />

      {!isAdmin && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">You can view roles but only an admin can change them.</p>}
      {isAdmin && !selected.editable && <p role="status" className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-sm text-brand-dark"><Lock aria-hidden="true" size={16} /> The admin role always has every permission and cannot be changed. Choose Staff to change what staff may open.</p>}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Roles" className="flex flex-row gap-2 overflow-x-auto lg:flex-col">
          {roles.map((r) => {
            const on = r.id === selected.id
            const count = draftFor(r).length
            return (
              <button key={r.id} type="button" aria-pressed={on} onClick={() => setSelectedId(r.id)}
                className={`flex min-w-40 flex-col gap-0.5 rounded-2xl border px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${on ? 'border-brand bg-brand text-white shadow-md' : 'border-line bg-white text-ink hover:bg-slate-50'}`}>
                <span className="flex items-center gap-2 text-[15px] font-extrabold">{r.editable ? <Users aria-hidden="true" size={16} /> : <ShieldCheck aria-hidden="true" size={16} />}{r.name}{drafts[r.id] && diffs.some((d) => d.role.id === r.id) ? ' •' : ''}</span>
                <span className={`text-[13px] ${on ? 'text-blue-100' : 'text-slate-600'}`}>{count} permissions · {r.userCount} {r.userCount === 1 ? 'user' : 'users'}</span>
                <span className={`text-xs ${on ? 'text-blue-100' : 'text-muted'}`}>{r.editable ? 'Ticked by an admin' : 'Everything, locked'}</span>
              </button>
            )
          })}
        </nav>

        <section aria-label="Permissions" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {state.data.modules.map((m) => {
            const mine = draftFor(selected)
            const on = m.permissions.filter((p) => mine.includes(p.name)).length
            return (
              <fieldset key={m.name} className="m-0 flex flex-col gap-1 rounded-[18px] border border-line bg-white px-4 py-3.5">
                <legend className="float-left flex w-full justify-between pb-1.5 text-[13px] font-extrabold uppercase tracking-wider text-slate-600">
                  <span title={m.description}>{m.name.replace(/_/g, ' ')}</span><span className="font-bold normal-case tracking-normal">{on}/{m.permissions.length}</span>
                </legend>
                {m.permissions.map((p) => (
                  <label key={p.name} title={p.name} className={`flex min-h-10 items-center gap-2.5 text-[13.5px] ${canEdit ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                    <input type="checkbox" checked={!selected.editable || mine.includes(p.name)} disabled={!canEdit} onChange={() => toggle(selected, p.name)} className="h-[18px] w-[18px] accent-brand" />
                    {p.description}
                  </label>
                ))}
              </fieldset>
            )
          })}
        </section>
      </div>

      {state.data.fixedRoles.length > 0 && (
        <section aria-label="Agent and customer access" className="flex flex-col gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold"><Lock aria-hidden="true" size={16} className="text-brand" /> Agent and customer access</h2>
            <p className="text-sm text-muted">Set by the system and shown for information. It cannot be changed here.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {state.data.fixedRoles.map((r) => {
              const Icon = r.name === 'AGENT' ? Store : UserRound
              return (
                <article key={r.name} aria-label={r.name} className="rounded-[18px] border border-line bg-white p-4">
                  <header className="mb-2 flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand"><Icon aria-hidden="true" size={19} /></span>
                    <div className="flex min-w-0 flex-col"><b className="text-[15px]">{r.name === 'AGENT' ? 'Agent' : 'Customer'}</b><span className="text-xs text-muted">{r.permissions.length} permissions · {r.userCount} {r.userCount === 1 ? 'user' : 'users'}</span></div>
                  </header>
                  <ul className="flex flex-col divide-y divide-line text-[13.5px]">
                    {r.permissions.map((p) => (
                      <li key={p.name} title={p.name} className="flex items-center gap-2.5 py-2"><ShieldCheck aria-hidden="true" size={15} className="shrink-0 text-teal-600" />{p.description}</li>
                    ))}
                  </ul>
                </article>
              )
            })}
          </div>
        </section>
      )}

      {panel === 'save' && (
        <SavePanel diffs={diffs} drafts={drafts} onClose={() => setPanel(null)}
          onDone={() => { setPanel(null); setDrafts({}); state.reload() }} />
      )}
    </div>
  )
}

function SavePanel({ diffs, drafts, onClose, onDone }: {
  diffs: { role: RoleItem; added: string[]; removed: string[] }[]
  drafts: Record<string, string[]>
  onClose: () => void
  onDone: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rf = useFormik({ initialValues: { reason: '' }, validationSchema: yup.object({ reason: optionalText('The reason', 500) }), onSubmit: () => save() })
  const reason = rf.values.reason

  async function save() {
    setBusy(true); setError(null)
    const done: string[] = []
    try {
      for (const d of diffs) {
        await api(`/roles/${d.role.id}/permissions`, { method: 'PUT', body: { permissions: drafts[d.role.id], reason: reason.trim() || undefined } })
        done.push(d.role.name)
      }
      toast.success('Roles updated', { description: 'Signed-in users receive the change within 15 minutes.' })
      onDone()
    } catch (err) {
      const failedAt = diffs[done.length]?.role.name
      const msg = `${failedAt ? `${failedAt}: ` : ''}${err instanceof ApiError ? err.message : 'Could not save.'}${done.length ? ` Already saved: ${done.join(', ')}.` : ''}`
      setError(msg)
      if (done.length) toast.warning('Only some roles were saved', { description: msg })
      else toast.error('Roles not saved', { description: msg })
    } finally { setBusy(false) }
  }

  return (
    <SidePanel open icon={ClipboardCheck} title="Review changes" onClose={onClose}
      footer={<div className="flex flex-col gap-3">
        <ReasonBox id="ro-reason" name="reason" label="Reason (optional, recorded with the change)" required={false} maxLength={500} value={rf.values.reason} onChange={rf.handleChange} onBlur={rf.handleBlur} error={fieldError(rf, 'reason')} />
        {error && <p role="alert" className="text-sm font-medium text-[#BE123C]">{error}</p>}
        <Button block loading={busy} disabled={!rf.isValid} onClick={() => void rf.submitForm()}>Save {diffs.length} {diffs.length === 1 ? 'role' : 'roles'}</Button></div>}>
      <div className="flex flex-col gap-5">
        {diffs.map(({ role, added, removed }) => (
          <section key={role.id} aria-label={role.name}>
            <h3 className="mb-1.5 text-sm font-extrabold">{role.name}</h3>
            <ul className="flex flex-col gap-1 font-mono text-xs">
              {added.map((p) => <li key={p} className="rounded-lg bg-teal-50 px-2.5 py-1.5 text-teal-800">+ {p}</li>)}
              {removed.map((p) => <li key={p} className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-rose-800">− {p}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </SidePanel>
  )
}
