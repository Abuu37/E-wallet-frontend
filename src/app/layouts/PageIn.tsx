import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

/** Wraps the page so a new module fades and rises in instead of snapping. Keyed by the path, so only a module change replays it. */
export function PageIn({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <div key={pathname} className="animate-[page-in_.3s_cubic-bezier(.22,1,.36,1)] motion-reduce:animate-none">{children}</div>
}
