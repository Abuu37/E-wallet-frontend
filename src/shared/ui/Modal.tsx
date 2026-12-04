import { X, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

interface ModalProps {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** A coloured icon tile before the title. */
  icon?: LucideIcon
  /** A custom picture before the title (used instead of the icon tile). */
  leading?: ReactNode
  /** Max width in px. */
  width?: number
  /** Corner size of the card: the default is large and soft, "small" is a tighter radius. */
  radius?: 'default' | 'small'
}

const EXIT_MS = 200
const OUT = `fade-out ${EXIT_MS}ms ease-in forwards`
const CARD_OUT = `modal-out ${EXIT_MS}ms cubic-bezier(.4,0,1,1) forwards`

/**
 * Centred dialog with a sticky header and footer. Esc closes it; focus moves in and returns on close.
 * It fades and rises in, and fades and sinks out. When the owner simply stops rendering it (most do), a copy of what was
 * on screen plays the exit, so closing is smooth however it happens.
 */
export function Modal(props: ModalProps) {
  const { open, onClose } = props
  const returnTo = useRef<Element | null>(null)
  const last = useRef(props)
  const root = useRef<HTMLDivElement | null>(null)
  // The last element that was on screen, kept so its copy can play the exit after the owner unmounts the dialog.
  const saved = useRef<HTMLDivElement | null>(null)
  const showing = useRef(false)
  const [mounted, setMounted] = useState(open)
  const [exiting, setExiting] = useState(false)
  if (open && (!mounted || exiting)) { setMounted(true); setExiting(false) }
  if (!open && mounted && !exiting) setExiting(true)

  useEffect(() => { if (open) last.current = props })
  useEffect(() => {
    if (!exiting) return
    const t = window.setTimeout(() => { setMounted(false); setExiting(false) }, EXIT_MS)
    return () => window.clearTimeout(t)
  }, [exiting])

  useEffect(() => {
    if (!open) return
    returnTo.current = document.activeElement
    root.current?.querySelector<HTMLElement>('[role=dialog]')?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (returnTo.current instanceof HTMLElement) returnTo.current.focus()
    }
  }, [open, onClose])

  useLayoutEffect(() => { showing.current = mounted && !exiting })
  // When the owner removes the dialog outright, leave a copy behind that fades out, then delete it.
  useLayoutEffect(() => () => {
    const el = saved.current
    if (!el || !showing.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Only when the element really left the page: development re-runs effects without removing it.
    queueMicrotask(() => {
      if (el.isConnected) return
      const ghost = el.cloneNode(true) as HTMLDivElement
      ghost.setAttribute('aria-hidden', 'true')
      ghost.removeAttribute('tabindex')
      ghost.style.pointerEvents = 'none'
      const [backdrop, card] = Array.from(ghost.children) as HTMLElement[]
      if (backdrop) backdrop.style.animation = OUT
      if (card) card.style.animation = CARD_OUT
      document.body.appendChild(ghost)
      window.setTimeout(() => ghost.remove(), EXIT_MS + 40)
    })
  }, [])

  if (!mounted) return null
  const { title, subtitle, children, footer, icon: Icon, leading, width = 720, radius = 'default' } = open ? props : last.current
  return (
    <div ref={(el) => { root.current = el; if (el) saved.current = el }} className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <button type="button" aria-label="Close dialog" tabIndex={-1} onClick={onClose}
        className={`absolute inset-0 cursor-default bg-ink/50 motion-reduce:animate-none ${exiting ? 'animate-[fade-out_.2s_ease-in_forwards]' : 'animate-[fade-in_.2s_ease-out]'}`} />
      <div tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: width }}
        className={`relative flex max-h-[calc(100vh-48px)] w-full flex-col overflow-y-auto ${radius === 'small' ? 'rounded-lg' : 'rounded-[20px]'} bg-white shadow-[0_40px_80px_-24px_rgba(11,18,32,0.45)] outline-none motion-reduce:animate-none ${exiting ? 'pointer-events-none animate-[modal-out_.2s_cubic-bezier(.4,0,1,1)_forwards]' : 'animate-[modal-in_.26s_cubic-bezier(.22,1,.36,1)]'}`}>
        <header className={`sticky top-0 z-10 flex items-start gap-3 ${radius === 'small' ? 'rounded-t-lg' : 'rounded-t-[20px]'} border-b border-line bg-white px-6 py-5`}>
          {leading ?? (Icon && <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-blue-800 text-white shadow-sm"><Icon aria-hidden="true" size={22} /></span>)}
          <div className="flex flex-1 flex-col gap-1">
            <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
            {subtitle && <p className="text-[13px] text-muted">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-slate-600 transition-colors hover:border-brand hover:bg-blue-50 hover:text-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200">
            <X aria-hidden="true" size={16} />
          </button>
        </header>
        <div className="px-6 pb-2 pt-4">{children}</div>
        {footer && <footer className={`sticky bottom-0 flex flex-wrap justify-end gap-2.5 ${radius === 'small' ? 'rounded-b-lg' : 'rounded-b-[20px]'} border-t border-line bg-white px-6 py-4`}>{footer}</footer>}
      </div>
    </div>
  )
}
