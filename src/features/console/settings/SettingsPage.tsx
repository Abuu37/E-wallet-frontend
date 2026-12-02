import { Activity, BookOpen, CalendarDays, Hash, KeyRound, LayoutGrid, List, Lock, Mail, Phone, ScrollText, ShieldCheck, Store, Tag, UserCog, Users, Vault, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { useSession } from '../../../shared/auth/context'
import { STAFF_IDLE_MINUTES } from '../../../shared/auth/types'
import { formatDate } from '../../../shared/lib/dates'
import { formatPhone } from '../../../shared/lib/phone'
import { ErrorState, LoadingState } from '../../../shared/ui/controls'
import { Avatar, PageHeader } from '../../../shared/ui/console'
import { ChangePinCard } from '../../../shared/ui/ChangePinCard'
import { DetailCard, DetailRow, StatusBadge } from '../../../shared/ui/SidePanel'

interface StaffProfile {
  fullName: string; firstName: string; jobTitle: string | null; staffNo: string; email: string; phoneNumber: string
  roleName: string | null; status: string; createdAt: string
}

type Tab = 'profile' | 'security'

/** Every screen of the console and the permission that opens it, so a person can see what they have. */
const ACCESS: [string, string, LucideIcon][] = [
  ['Overview', 'DASHBOARD_VIEW', LayoutGrid], ['Treasury', 'TREASURY_VIEW', Vault], ['Customers', 'CUSTOMER_RECORDS_VIEW', Users], ['Agents', 'AGENT_RECORDS_VIEW', Store],
  ['Transactions', 'TRANSACTION_VIEW_ALL', List], ['Ledger', 'LEDGER_VIEW', BookOpen], ['Tariffs', 'TARIFF_VIEW', Tag], ['Roles & access', 'ROLE_VIEW', KeyRound],
  ['Staff', 'STAFF_VIEW', UserCog], ['Audit log', 'AUDIT_VIEW', ScrollText],
]

/** The signed-in staff member's own page: who they are, what they can open, and their PIN. */
export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>('profile')
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Settings" subtitle="Your account and your PIN." />
      <div role="tablist" aria-label="Settings" className="relative grid w-64 grid-cols-2 rounded-full border border-line bg-white p-1">
        <span aria-hidden="true" className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-brand shadow-sm transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none ${tab === 'security' ? 'translate-x-full' : 'translate-x-0'}`} />
        {([['profile', 'Profile'], ['security', 'Security']] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`relative z-10 rounded-full px-4 py-1.5 text-sm font-bold transition-colors duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${tab === k ? 'text-white' : 'text-slate-600 hover:text-ink'}`}>{label}</button>
        ))}
      </div>
      {tab === 'profile' ? <ProfileTab /> : <SecurityTab />}
    </div>
  )
}

function ProfileTab() {
  const { has } = useSession()
  const state = useApi<StaffProfile>((signal) => api('/staff/profile', { signal }), [])
  const p = state.data
  if (state.loading && !p) return <LoadingState />
  if (state.error && !p) return <ErrorState error={state.error} onRetry={state.reload} />
  if (!p) return null
  const roleLabel = p.roleName === 'ADMIN' ? 'Admin' : p.roleName === 'STAFF' ? 'Staff' : p.roleName ?? '—'
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <section aria-label="You" className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5">
          <Avatar name={p.fullName} size={64} />
          <div className="flex min-w-0 flex-col gap-1">
            <b className="truncate text-xl leading-tight">{p.fullName}</b>
            <span className="text-sm text-muted">{p.jobTitle ?? '—'}</span>
            <span className="mt-1 flex flex-wrap gap-2 text-xs font-bold">
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-brand-dark">{roleLabel}</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-mono text-slate-700">{p.staffNo}</span>
            </span>
          </div>
        </section>
        <DetailCard title="Your details" icon={UserCog}>
          <DetailRow icon={Hash} label="Staff number"><span className="font-mono">{p.staffNo}</span></DetailRow>
          <DetailRow icon={ShieldCheck} label="Role">{roleLabel}</DetailRow>
          <DetailRow icon={Activity} label="Status"><StatusBadge status={p.status} label={p.status.charAt(0) + p.status.slice(1).toLowerCase()} /></DetailRow>
          <DetailRow icon={Mail} label="Email"><span className="break-all">{p.email}</span></DetailRow>
          <DetailRow icon={Phone} label="Phone">{formatPhone(p.phoneNumber)}</DetailRow>
          <DetailRow icon={CalendarDays} label="Member since">{formatDate(p.createdAt)}</DetailRow>
        </DetailCard>
        <p className="text-xs text-muted">To change your name, email or phone, ask an admin.</p>
      </div>

      <DetailCard title="What you can open" icon={ShieldCheck}>
        <ul className="grid grid-cols-1 gap-2 pb-2.5 pt-1 sm:grid-cols-2">
          {ACCESS.map(([label, permission, Icon]) => {
            const on = has(permission)
            return (
              <li key={label} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-semibold ${on ? 'border-blue-100 bg-blue-50 text-brand-dark' : 'border-line bg-surface text-slate-400'}`}>
                <Icon aria-hidden="true" size={16} />{label}
                {on ? <span className="sr-only">: allowed</span> : <><Lock aria-hidden="true" size={13} className="ml-auto" /><span className="sr-only">: not allowed</span></>}
              </li>
            )
          })}
        </ul>
        <p className="border-t border-line py-3 text-xs text-muted">An admin decides what staff can open. A change reaches you within 15 minutes, or when you sign in again.</p>
      </DetailCard>
    </div>
  )
}

function SecurityTab() {
  return (
    <div className="max-w-3xl">
      <ChangePinCard description="Your PIN signs you in to the staff console. Never share it, not even with another admin." />
      <p className="mt-3 text-xs text-muted">You are signed out after {STAFF_IDLE_MINUTES} minutes without activity.</p>
    </div>
  )
}
