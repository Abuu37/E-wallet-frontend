import { BookOpen, KeyRound, LayoutGrid, List, ScrollText, Settings, Store, Tag, Users, UserCog, Vault } from 'lucide-react'
import { ButtonSizeContext } from '../../shared/ui/buttonSize'
import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { useSession } from '../../shared/auth/context'
import { formatDateTime } from '../../shared/lib/dates'
import { formatTzs } from '../../shared/lib/money'
import { useReadIds } from '../../shared/lib/readIds'
import { LogoutConfirm } from '../../shared/ui/LogoutConfirm'
import { PageIn } from './PageIn'
import { SideNav, type SideNavItem } from './SideNav'
import { TopBar, type NotificationItem } from './TopBar'

interface NavItem extends SideNavItem { /** Left out means every staff member sees it. */ permission?: string }

/** Only screens with a working backend are listed. Order follows the design. */
const NAV: NavItem[] = [
  { to: '/console', label: 'Overview', permission: 'DASHBOARD_VIEW', icon: LayoutGrid, end: true },
  { to: '/console/treasury', label: 'Treasury', permission: 'TREASURY_VIEW', icon: Vault },
  { to: '/console/customers', label: 'Customers', permission: 'CUSTOMER_RECORDS_VIEW', icon: Users },
  { to: '/console/agents', label: 'Agents', permission: 'AGENT_RECORDS_VIEW', icon: Store },
  { to: '/console/staff', label: 'Staff', permission: 'STAFF_VIEW', icon: UserCog },
  { to: '/console/transactions', label: 'Transactions', permission: 'TRANSACTION_VIEW_ALL', icon: List },
  { to: '/console/ledger', label: 'Ledger', permission: 'LEDGER_VIEW', icon: BookOpen },
  { to: '/console/tariffs', label: 'Tariffs', permission: 'TARIFF_VIEW', icon: Tag },
  { to: '/console/roles', label: 'Roles & access', permission: 'ROLE_VIEW', icon: KeyRound },
  { to: '/console/audit', label: 'Audit log', permission: 'AUDIT_VIEW', icon: ScrollText },
  { to: '/console/settings', label: 'Settings', icon: Settings },
]

interface PendingList {
  summary: { pending: { count: number } }
  requests: { requestId: string; requestRef: string; requestType: string; agentName: string | null; requestedByUserName: string | null; amount: number | string; createdAt: string }[]
}

export default function ConsoleLayout() {
  const { session, has } = useSession()
  const [menuOpen, setMenuOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  // Pending float and mint requests, shown as a badge on Treasury (refreshed every 30 s).
  const canSeeTreasury = has('TREASURY_VIEW')
  // The same call fills the top-bar bell: one notification per pending request (the newest 10).
  // The summary counts only the rows returned, so ask for up to 50 to get a real count for the badge.
  const pending = useApi<PendingList | null>(
    (signal) => canSeeTreasury ? api('/treasury/requests', { query: { status: 'PENDING', size: 50 }, signal }) : Promise.resolve(null), [canSeeTreasury], 30_000)
  const pendingCount = pending.data?.summary.pending.count ?? 0
  const notifications: NotificationItem[] = (pending.data?.requests ?? []).slice(0, 10).map((r) => ({
    id: `treasury:${r.requestId}`,
    title: r.requestType === 'TOPUP' ? 'New float request' : 'New treasury request',
    body: `${r.agentName ?? r.requestedByUserName ?? 'Someone'} asked for ${formatTzs(r.amount)} · ${r.requestRef}`,
    when: formatDateTime(r.createdAt),
    href: '/console/treasury',
    tone: 'info',
  }))
  const [readIds, markRead] = useReadIds('wp.console.readNotifications')
  const items = NAV.filter((i) => !i.permission || has(i.permission)).map((i) => i.to === '/console/treasury' && pendingCount > 0 ? { ...i, badge: String(pendingCount) } : i)
  const me = useApi<{ fullName: string; firstName: string; jobTitle: string | null }>((signal) => api('/staff/profile', { signal }), [])
  const name = me.data?.fullName ?? 'Staff'
  const initials = me.data ? name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() : (session?.email ?? 'S').slice(0, 2).toUpperCase()

  const nav = (collapsible: boolean) => (
    <SideNav collapsible={collapsible} surface="Staff console" items={items} onNavigate={() => setMenuOpen(false)}
      who={{ initials, name, role: me.data?.jobTitle, email: session?.email }} />
  )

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
        <TopBar profileTo="/console/settings" roleLine="Staff" name={name} initials={initials}
          notifications={notifications} readIds={readIds} onMarkRead={markRead}
          menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((v) => !v)}
          onSignOut={() => setLogoutOpen(true)} />
        <main id="main" className="data-tables flex-1 p-4 lg:p-8"><ButtonSizeContext.Provider value="sm"><PageIn><Outlet /></PageIn></ButtonSizeContext.Provider></main>
      </div>
      <LogoutConfirm open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  )
}
