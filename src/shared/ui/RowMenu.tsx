import { MoreVertical } from 'lucide-react'
import { useEffect, useState } from 'react'

export interface RowMenuItem {
  label: string
  onSelect: () => void
  tone?: 'success' | 'danger'
}

const TONE = { success: 'text-teal-800', danger: 'text-rose-700' }

/** The three-dot action menu every table uses in its Action column. It sits above the table, so a short table never clips it. */
export function RowMenu({ label, items }: { label: string; items: RowMenuItem[] }) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)

  // Closes on Escape, a click anywhere else, scrolling or resizing.
  useEffect(() => {
    if (!pos) return
    const close = () => setPos(null)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('click', close)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close) }
  }, [pos])

  if (items.length === 0) return null
  return (
    <>
      <button type="button" aria-label={`Actions for ${label}`} aria-haspopup="menu" aria-expanded={pos !== null}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          const r = e.currentTarget.getBoundingClientRect()
          setPos(pos ? null : { top: r.bottom + 4, right: window.innerWidth - r.right })
        }}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors hover:border-brand hover:bg-brand hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${pos ? 'border-brand bg-brand text-white' : 'border-line bg-white text-slate-600'}`}>
        <MoreVertical aria-hidden="true" size={16} />
      </button>
      {pos && (
        <div role="menu" style={{ top: pos.top, right: pos.right }} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}
          className="fixed z-50 w-44 origin-top-right animate-[menu-in_.16s_cubic-bezier(.22,1,.36,1)] rounded-xl border border-line bg-white p-1.5 text-left shadow-xl motion-reduce:animate-none">
          {items.map((item) => (
            <button key={item.label} type="button" role="menuitem" onClick={() => { setPos(null); item.onSelect() }}
              className={`h-9 w-full rounded-lg px-2.5 text-left text-[13px] font-medium hover:bg-slate-50 ${item.tone ? TONE[item.tone] : ''}`}>{item.label}</button>
          ))}
        </div>
      )}
    </>
  )
}
