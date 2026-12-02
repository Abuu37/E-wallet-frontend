import { Activity, Bell, Cake, Check, Coins, Copy, Hash, Info, KeyRound, Languages, Mail, MapPin, Phone, Store, UserRound, WalletCards, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { useT } from '../../shared/i18n'
import { formatDate } from '../../shared/lib/dates'
import { formatPhone } from '../../shared/lib/phone'
import { toast } from '../../shared/ui/toast'
import { Button, ComingSoon, ErrorState, LoadingState } from '../../shared/ui/controls'
import { PageHeader } from '../../shared/ui/console'
import { ChangePinCard } from '../../shared/ui/ChangePinCard'
import { DetailRow, StatusBadge } from '../../shared/ui/SidePanel'
import type { AgentOverview } from './AgentHome'

interface Profile {
  agentNumber: string
  tillNumber?: string
  firstName: string
  middleName: string | null
  lastName: string
  email: string
  phone: string
  gender: string | null
  dateOfBirth: string | null
  regionName: string | null
  districtName: string | null
  floatAccount: { accountNumber: string } | null
  commissionAccount: { accountNumber: string } | null
  status: string
}

type Tab = 'profile' | 'security' | 'notifications' | 'language'
const TABS: [Tab, string, LucideIcon][] = [['profile', 'Business profile', Store], ['security', 'PIN and devices', KeyRound], ['notifications', 'Notifications', Bell], ['language', 'Language', Languages]]

function Card({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-2xl border border-line bg-white px-5 pb-2 pt-5">
      <h2 className="mb-1 flex items-center gap-2 text-base font-extrabold"><Icon aria-hidden="true" size={17} className="text-brand" />{title}</h2>
      {children}
    </section>
  )
}

export default function AgentSettings() {
  const [tab, setTab] = useState<Tab>('profile')
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Settings" subtitle="Your agent account, PIN, alerts and language." />
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="flex gap-2 overflow-x-auto md:flex-col">
          {TABS.map(([key, label, Icon]) => (
            <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}
              className={`flex min-h-11 items-center gap-2.5 whitespace-nowrap rounded-xl px-4 text-left text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${tab === key ? 'bg-brand text-white shadow-sm' : 'border border-line bg-white text-slate-700 hover:border-brand hover:text-brand-dark'}`}>
              <Icon aria-hidden="true" size={17} />{label}
            </button>
          ))}
        </nav>
        <div className="flex min-w-0 flex-col gap-4">
          {tab === 'profile' && <ProfileTab />}
          {tab === 'security' && <SecurityTab />}
          {tab === 'notifications' && <ComingSoon title="Notification settings" description="Choose which alerts reach you by SMS once SMS alerts launch. Until then you see everything on your dashboard." />}
          {tab === 'language' && <LanguageTab />}
        </div>
      </div>
    </div>
  )
}

function ProfileTab() {
  const profile = useApi<Profile>((signal) => api('/agents/profile', { signal }), [])
  const overview = useApi<AgentOverview>((signal) => api('/agent/dashboard/overview', { signal }), [])
  const [copied, setCopied] = useState(false)
  if ((profile.loading && !profile.data) || (overview.loading && !overview.data)) return <LoadingState />
  if (profile.error && !profile.data) return <ErrorState error={profile.error} onRetry={profile.reload} />
  const p = profile.data!

  async function copy() {
    try { await navigator.clipboard.writeText(p.tillNumber ?? p.agentNumber); setCopied(true); window.setTimeout(() => setCopied(false), 1800) } catch { toast.error('Could not copy') }
  }

  return (
    <>
      <section aria-label="Your till number" className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-white p-5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-brand"><Store aria-hidden="true" size={26} /></span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold text-muted">Your till number</span>
          <b className="font-mono text-3xl tracking-wider text-brand-dark">{p.tillNumber ?? p.agentNumber}</b>
          <span className="text-[13px] text-slate-600">Customers type this number to withdraw cash from you. They approve with their own PIN, never yours.</span>
        </div>
        <Button variant="secondary" onClick={() => void copy()}>{copied ? <Check aria-hidden="true" size={16} /> : <Copy aria-hidden="true" size={16} />}{copied ? 'Copied' : 'Copy'}</Button>
      </section>

      <Card title="Business" icon={Store}>
        <DetailRow icon={Store} label="Business name">{overview.data?.agentProfile.businessName ?? '—'}</DetailRow>
        <DetailRow icon={Hash} label="Agent number"><span className="font-mono">{p.agentNumber}</span></DetailRow>
        <DetailRow icon={Activity} label="Status"><StatusBadge status={p.status} /></DetailRow>
      </Card>
      <Card title="Owner" icon={UserRound}>
        <DetailRow icon={UserRound} label="Name">{[p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ')}</DetailRow>
        <DetailRow icon={Phone} label="Phone">{formatPhone(p.phone)}</DetailRow>
        <DetailRow icon={Mail} label="Email"><span className="break-all">{p.email}</span></DetailRow>
        <DetailRow icon={UserRound} label="Gender">{p.gender ? p.gender.charAt(0) + p.gender.slice(1).toLowerCase() : '—'}</DetailRow>
        <DetailRow icon={Cake} label="Date of birth">{formatDate(p.dateOfBirth)}</DetailRow>
      </Card>
      <Card title="Location and accounts" icon={MapPin}>
        <DetailRow icon={MapPin} label="Region">{p.regionName ?? '—'}</DetailRow>
        <DetailRow icon={MapPin} label="District">{p.districtName ?? '—'}</DetailRow>
        <DetailRow icon={WalletCards} label="Float account"><span className="font-mono">{p.floatAccount?.accountNumber ?? '—'}</span></DetailRow>
        <DetailRow icon={Coins} label="Commission account"><span className="font-mono">{p.commissionAccount?.accountNumber ?? '—'}</span></DetailRow>
      </Card>
      <p className="flex items-start gap-2.5 rounded-2xl border border-line bg-white p-4 text-sm text-slate-600"><Info aria-hidden="true" size={17} className="mt-0.5 shrink-0 text-brand" />These details come from your onboarding. To change your business name, TIN, location or phone, contact WalletPesa support. A staff member updates them and the change is recorded in the audit log.</p>
    </>
  )
}

function SecurityTab() {
  return (
    <>
      <ChangePinCard description="Your PIN approves every cash-in you make. Never share it, not even with WalletPesa staff." />
      <ComingSoon title="Signed-in devices" description="A list of the devices signed in to your account, with a button to sign them out, is coming soon. Changing your PIN signs out every device now." />
    </>
  )
}

function LanguageTab() {
  const { locale, setLocale } = useT()
  const options = [['en', 'English', 'Your cash-in is complete.'], ['sw', 'Kiswahili', 'Uwekaji wako umekamilika.']] as const
  return (
    <Card title="Language" icon={Languages}>
      <p className="mb-3 text-sm text-slate-600">For this portal. SMS language will follow when SMS alerts launch.</p>
      <div role="radiogroup" aria-label="Language" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {options.map(([code, name, sample]) => (
          <button key={code} type="button" role="radio" aria-checked={locale === code} onClick={() => setLocale(code)}
            className={`flex flex-col gap-1 rounded-2xl border p-4 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${locale === code ? 'border-brand bg-blue-50' : 'border-line hover:bg-slate-50'}`}>
            <b className="text-base">{name}</b><span className="text-sm text-slate-600">{sample}</span>
          </button>
        ))}
      </div>
    </Card>
  )
}
