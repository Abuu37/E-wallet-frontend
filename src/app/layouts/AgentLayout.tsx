import { ArrowDownToLine, Check, Coins, Droplet, LayoutGrid, List, Settings, Store } from 'lucide-react'
import { ButtonSizeContext } from '../../shared/ui/buttonSize'
import { useState } from 'react'
import { toast } from '../../shared/ui/toast'
import { Outlet } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { useSession } from '../../shared/auth/context'
import { formatDateTime } from '../../shared/lib/dates'
import { formatTzs } from '../../shared/lib/money'
import { useReadIds } from '../../shared/lib/readIds'
import { LogoutConfirm } from '../../shared/ui/LogoutConfirm'
import type { FloatRequestRow } from '../../features/agent/agentApi'
import { PageIn } from './PageIn'
import { SideNav, type SideNavItem } from './SideNav'
import { TopBar, type NotificationItem } from './TopBar'

/** Order and labels follow the design. Withdrawals appear in Transactions once customer withdrawals exist. */
interface NavItem extends SideNavItem { anyOf: string[] }
const ITEMS: NavItem[] = [
  { to: '/agent', label: 'Dashboard', anyOf: ['AGENT_VIEW'], icon: LayoutGrid, end: true },
  { to: '/agent/cash-in', label: 'Cash-in', anyOf: ['TOPUP_CREATE'], icon: ArrowDownToLine },
  { to: '/agent/transactions', label: 'Transactions', anyOf: ['AGENT_VIEW'], icon: List },
  { to: '/agent/float', label: 'Float', anyOf: ['AGENT_BANK', 'REQUEST_FLOAT'], icon: Droplet },
  { to: '/agent/commission', label: 'Commission', anyOf: ['AGENT_VIEW'], icon: Coins },
  { to: '/agent/settings', label: 'Settings', anyOf: ['AGENT_VIEW'], icon: Settings },
]

interface Identity { agentProfile: { agentCode: string; businessName: string } }

export default function AgentLayout() {
  const { session, has } = useSession()
  const [menuOpen, setMenuOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const identity = useApi<Identity>((signal) => api('/agent/dashboard/overview', { signal }), [])
  const till = useApi<{ tillNumber?: string }>((signal) => api('/agents/profile', { signal }), []).data?.tillNumber
  // The bell: the agent's own float requests once a staff member has decided them (refreshed every 30 s).
  const canSeeRequests = has('REQUEST_FLOAT')
  const requests = useApi<{ requests: FloatRequestRow[] } | null>(
    (signal) => canSeeRequests ? api('/agent/float/requests', { query: { size: 10 }, signal }) : Promise.resolve(null), [canSeeRequests], 30_000)
  const notifications: NotificationItem[] = (requests.data?.requests ?? [])
    .filter((r) => r.status !== 'PENDING')
    .map((r) => ({
      id: `float:${r.requestId}:${r.status}`,
      title: r.status === 'APPROVED' ? 'Float request approved' : 'Float request rejected',
      body: r.status === 'APPROVED'
        ? `${formatTzs(r.amount)} was added to your float · ${r.requestRef}`
        : `${r.requestRef}${r.decisionNote ? ` · ${r.decisionNote}` : ''}`,
      when: formatDateTime(r.decidedAt ?? r.createdAt),
      href: '/agent/float',
      tone: r.status === 'APPROVED' ? 'in' : 'info',
    }))
  const [readIds, markRead] = useReadIds('wp.agent.readNotifications')
  const [copied, setCopied] = useState(false)
  async function copyTill() {
    if (!till) return
    try { await navigator.clipboard.writeText(till); setCopied(true); window.setTimeout(() => setCopied(false), 1500) } catch { toast.error('Could not copy') }
  }

  const business = identity.data?.agentProfile.businessName ?? 'Agent'
  const code = identity.data?.agentProfile.agentCode
  const initials = business.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'A'

  const nav = (collapsible: boolean) => <SideNav collapsible={collapsible} surface="Agent portal" items={ITEMS.filter((i) => i.anyOf.some((p) => has(p)))} onNavigate={() => setMenuOpen(false)}
    who={{ initials, name: business, role: code, email: session?.email }} />

  return (
    <div className="flex min-h-screen bg-surface text-ink">
      <div className="sticky top-0 hidden h-screen shrink-0 self-start overflow-y-auto lg:block">{nav(true)}</div>
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="relative h-full w-64">{nav(false)}</div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar badge={till ? (
          <button type="button" onClick={() => void copyTill()} title="Your till number: customers type it to withdraw cash. Click to copy."
            className="hidden h-[30px] items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-800 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 sm:inline-flex">
            {copied ? <Check aria-hidden="true" size={13} /> : <Store aria-hidden="true" size={13} />} Till <span className="font-mono tracking-wide">{till}</span>
          </button>
        ) : undefined} roleLine={`Agent · ${business}${code ? ` · ${code}` : ''}`} name={business} initials={initials}
          settingsTo="/agent/settings" notifications={notifications} readIds={readIds} onMarkRead={markRead} menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((v) => !v)}
          onSignOut={() => setLogoutOpen(true)} />
        <main id="main" className="data-tables flex-1 px-4 py-6 lg:px-8"><ButtonSizeContext.Provider value="sm"><PageIn><Outlet /></PageIn></ButtonSizeContext.Provider></main>
      </div>
      <LogoutConfirm open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  )
}
