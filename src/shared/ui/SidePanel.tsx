import { X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

interface SidePanelProps {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** A coloured icon tile before the title, when there is no picture. */
  icon?: LucideIcon
  /** A picture before the title, for example an avatar. */
  leading?: ReactNode
  /** A line under the title, for example a status badge. */
  meta?: ReactNode
}

const EXIT_MS = 260

/** Detail panel that slides in from the right and slides back out. Esc closes it; focus moves in and returns on close. */
export function SidePanel(props: SidePanelProps) {
  const { open, onClose } = props
  const panelRef = useRef<HTMLElement>(null)
  const returnTo = useRef<Element | null>(null)
  const last = useRef(props)
  // Stay on screen while the exit animation plays, then unmount.
  const [mounted, setMounted] = useState(open)
  const [exiting, setExiting] = useState(false)
  // A close asked from inside (X, backdrop, Esc) slides out first, then tells the owner, so panels that the owner
  // simply stops rendering still leave smoothly.
  const [closing, setClosing] = useState(false)
  const requestClose = () => setClosing(true)
  if (open && (!mounted || exiting)) { setMounted(true); setExiting(false) }
  if (!open && mounted && !exiting) setExiting(true)

  useEffect(() => { if (open) last.current = props })

  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(() => { onClose(); setClosing(false) }, EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [closing, onClose])

  useEffect(() => {
    if (!exiting) return
    const timer = window.setTimeout(() => { setMounted(false); setExiting(false) }, EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [exiting])

  useEffect(() => {
    if (!open) return
    returnTo.current = document.activeElement
    panelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setClosing(true) }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (returnTo.current instanceof HTMLElement) returnTo.current.focus()
    }
  }, [open, onClose])

  if (!mounted) return null
  // While sliding out the owner may already have cleared its content, so show what was there a moment ago.
  const { title, subtitle, children, footer, leading, meta, icon: Icon } = open ? props : last.current
  const leaving = exiting || closing
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Close panel" tabIndex={-1} onClick={requestClose}
        className={`absolute inset-0 bg-black/40 motion-reduce:animate-none ${leaving ? 'animate-[fade-out_.24s_ease-in_forwards]' : 'animate-[fade-in_.3s_ease-out]'}`} />
      <section ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={`relative flex h-full w-full max-w-lg flex-col bg-white shadow-2xl outline-none motion-reduce:animate-none ${leaving ? 'pointer-events-none animate-[drawer-out_.26s_cubic-bezier(.4,0,1,1)_forwards]' : 'animate-[drawer-in_.34s_cubic-bezier(.22,1,.36,1)]'}`}>
        <header className="flex items-start justify-between gap-3 border-b border-line p-5">
          <div className="flex min-w-0 items-center gap-3.5">
            {leading ?? (Icon && <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-blue-800 text-white shadow-sm"><Icon aria-hidden="true" size={22} /></span>)}
            <div className="min-w-0">
              {subtitle && <p className="truncate text-xs font-semibold text-muted">{subtitle}</p>}
              <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
              {meta && <div className="mt-1">{meta}</div>}
            </div>
          </div>
          <button type="button" aria-label="Close" onClick={requestClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-brand hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200">
            <X aria-hidden="true" size={18} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <footer className="border-t border-line p-5">{footer}</footer>}
      </section>
    </div>
  )
}

/** One label and value. With an icon it gets a small tile in front, like the rows of the transaction drawer. */
export function DetailRow({ label, children, icon: Icon }: { label: string; children: ReactNode; icon?: LucideIcon }) {
  if (!Icon) {
    return (
      <div className="flex items-start justify-between gap-4 border-b border-line py-2.5 text-sm last:border-0">
        <span className="text-muted">{label}</span>
        <b className="text-right">{children}</b>
      </div>
    )
  }
  return (
    <div className="flex items-center gap-3 border-b border-line py-2.5 text-sm last:border-0">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-brand"><Icon aria-hidden="true" size={16} /></span>
      <span className="text-muted">{label}</span>
      <b className="ml-auto min-w-0 text-right">{children}</b>
    </div>
  )
}

/** A titled card that groups detail rows inside a drawer. */
export function DetailCard({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <section aria-label={title} className="mb-4 rounded-2xl border border-line bg-white px-4 pb-1.5 pt-4">
      <h3 className="mb-1 flex items-center gap-2 text-sm font-extrabold"><Icon aria-hidden="true" size={16} className="text-brand" /> {title}</h3>
      {children}
    </section>
  )
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone: Record<string, string> = {
    PENDING: 'bg-amber-50 text-amber-800', APPROVED: 'bg-teal-50 text-teal-800', ACTIVE: 'bg-teal-50 text-teal-800',
    COMPLETED: 'bg-teal-50 text-teal-800', REJECTED: 'bg-rose-50 text-rose-800', FAILED: 'bg-rose-50 text-rose-800',
    SUSPENDED: 'bg-rose-50 text-rose-800', LOCKED: 'bg-rose-50 text-rose-800', DEACTIVATED: 'bg-slate-100 text-slate-700', INACTIVE: 'bg-slate-100 text-slate-700',
  }
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tone[status] ?? 'bg-slate-100 text-slate-700'}`}>{label ?? status}</span>
}
