import { PanelLeftClose, PanelLeftOpen, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { NavLink, matchPath, useLocation } from 'react-router-dom'

export interface SideNavItem { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: string }

interface SideNavProps {
  /** "Staff console" or "Agent portal". */
  surface: string
  items: SideNavItem[]
  /** Signed-in identity shown at the bottom: the name, a subtitle (role or code) and the full email. */
  who: { initials: string; name: string; role?: string; email?: string }
  onNavigate?: () => void
  /** The desktop menu can shrink to icons only; the phone drawer never does. */
  collapsible?: boolean
}

const KEY = 'wp.nav.collapsed'

/** The dark 264px side menu shared by the staff console and the agent portal (design: ConsoleNav). */
export function SideNav({ surface, items, who, onNavigate, collapsible = false }: SideNavProps) {
  const { pathname } = useLocation()
  const [pref, setPref] = useState(() => { try { return localStorage.getItem(KEY) === '1' } catch { return false } })
  const collapsed = collapsible && pref
  const toggle = () => { const next = !pref; setPref(next); try { localStorage.setItem(KEY, next ? '1' : '0') } catch { /* private window: it just opens wide again */ } }
  const active = items.findIndex((i) => matchPath({ path: i.to, end: i.end ?? false }, pathname))
  return (
    <nav aria-label={surface} className={`flex min-h-full flex-col gap-6 overflow-hidden bg-ink py-6 text-white transition-[width,padding] duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none ${collapsed ? 'w-[76px] px-4' : 'w-64 px-4'}`}>
      <div className={`flex items-center gap-3 ${collapsed ? 'justify-center' : 'px-2'}`}>
        {collapsed ? (
          <button type="button" onClick={toggle} aria-label="Expand the menu" title="Expand the menu"
            className="group relative flex h-9 w-9 items-center justify-center rounded-[11px] bg-brand font-extrabold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-400">
            <span className="transition-opacity duration-200 group-hover:opacity-0">W</span>
            <PanelLeftOpen aria-hidden="true" size={18} className="absolute opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
          </button>
        ) : (
          <>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-brand font-extrabold">W</span>
            <span className="flex min-w-0 flex-1 flex-col"><span className="text-base font-extrabold">WalletPesa</span><span className="text-xs font-semibold text-slate-400">{surface}</span></span>
            {collapsible && (
              <button type="button" onClick={toggle} aria-label="Collapse the menu" aria-expanded title="Collapse the menu"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#111A2E] hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-400"><PanelLeftClose aria-hidden="true" size={17} /></button>
            )}
          </>
        )}
      </div>
      <div className="relative flex flex-1 flex-col gap-1">
        {/* One highlight slides between the items: each row is 44px tall with a 4px gap. */}
        {active >= 0 && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-11 rounded-xl bg-[#1E3A8A] shadow-[0_6px_16px_-6px_rgba(30,58,138,0.8)] transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none" style={{ transform: `translateY(${active * 48}px)` }} />}
        {items.map(({ to, label, icon: Icon, end, badge }) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined}
            className={({ isActive }) => `relative flex h-11 items-center rounded-xl text-sm ${collapsed ? 'justify-center' : 'gap-3 px-3'} font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 ${isActive ? 'text-white' : 'text-slate-300 hover:bg-[#111A2E] hover:text-white'}`}>
            <Icon aria-hidden="true" size={18} />
            {!collapsed && <span className="flex-1">{label}</span>}
            {badge && (collapsed ? <span aria-hidden="true" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-[#C2410C]" /> : <span className="rounded-full bg-[#C2410C] px-2 py-0.5 text-xs font-extrabold">{badge}</span>)}
          </NavLink>
        ))}
      </div>
      <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3 rounded-2xl border border-white/5 bg-[#111A2E] p-3'}`} title={collapsed ? who.email ?? who.name : undefined}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1E3A8A] text-[13px] font-extrabold text-blue-100 ring-2 ring-blue-400/30">{who.initials}</span>
        {!collapsed && <span className="min-w-0 flex-1 break-all text-[13px] font-semibold text-slate-200">{who.email ?? who.name}</span>}
      </div>
    </nav>
  )
}
