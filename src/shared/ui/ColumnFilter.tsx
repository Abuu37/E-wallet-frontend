import { ArrowDown, ArrowUp, ChevronsUpDown, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ColumnValues } from '../lib/columnFilters'

export type FilterOption = [value: string, label: string]

const POPOVER_WIDTH = 256

/** An up-and-down chevron button for a table header. It opens a list of checkboxes; the column narrows to what is ticked. */
export function HeaderFilter({ label, options, selected, onChange }: { label: string; options: FilterOption[]; selected: string[]; onChange: (ticked: string[]) => void }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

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

  const on = selected.length > 0
  const toggle = (value: string) => onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value])

  return (
    <span className="flex items-center justify-between gap-2">
      <span>{label}</span>
      <button type="button" aria-label={`Filter by ${label.toLowerCase()}`} aria-haspopup="dialog" aria-expanded={pos !== null}
        onClick={(e) => {
          e.stopPropagation()
          const r = e.currentTarget.getBoundingClientRect()
          setPos(pos ? null : { top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - POPOVER_WIDTH - 8)) })
        }}
        className={`inline-flex h-[26px] w-[22px] shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${on || pos ? 'bg-blue-100 text-brand-dark' : 'text-slate-400 hover:bg-slate-200/70 hover:text-slate-600'}`}>
        <ChevronsUpDown aria-hidden="true" size={15} strokeWidth={2.2} />
      </button>
      {pos && (
        <div role="dialog" aria-label={`Filter by ${label.toLowerCase()}`} style={{ top: pos.top, left: pos.left, width: POPOVER_WIDTH }} onClick={(e) => e.stopPropagation()}
          className="fixed z-50 flex flex-col gap-1 rounded-2xl border border-line bg-white p-3 text-left text-sm font-normal text-ink shadow-xl">
          <b className="px-2 pb-1 text-[13px]">{label}</b>
          <div className="flex max-h-64 flex-col overflow-y-auto">
            {options.map(([value, text]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-slate-100">
                <input type="checkbox" checked={selected.includes(value)} onChange={() => toggle(value)} className="h-4 w-4 accent-[#2563EB]" />
                <span>{text}</span>
              </label>
            ))}
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-line px-1 pt-2">
            <button type="button" onClick={() => onChange([])} className="text-[13px] font-bold text-slate-600 hover:underline">Clear</button>
            <button type="button" onClick={() => setPos(null)} className="h-8 rounded-full bg-brand px-4 text-[13px] font-bold text-white">Done</button>
          </div>
        </div>
      )}
    </span>
  )
}

/** A header that sorts when clicked: newest first or oldest first. */
export function SortButton({ label, descending, onToggle }: { label: string; descending: boolean; onToggle: () => void }) {
  const Arrow = descending ? ArrowDown : ArrowUp
  return (
    <button type="button" onClick={onToggle} aria-label={`Sort by ${label.toLowerCase()}, ${descending ? 'newest first' : 'oldest first'}`}
      className="inline-flex items-center gap-1.5 rounded-lg font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
      {label}<Arrow aria-hidden="true" size={14} className="text-brand-dark" />
    </button>
  )
}

/** The blue chips above a table that say what is filtered. Click one to drop that value. */
export function FilterChips({ values, columns, onChange, onClear }: {
  values: ColumnValues
  columns: Record<string, { title: string; options: FilterOption[] }>
  onChange: (key: string, ticked: string[]) => void
  onClear: () => void
}) {
  const chips = Object.entries(columns).flatMap(([key, col]) =>
    (values[key] ?? []).map((value) => ({ key, value, text: `${col.title}: ${col.options.find(([v]) => v === value)?.[1] ?? value}` })))
  if (chips.length === 0) return null
  return (
    <div role="group" aria-label="Active filters" className="flex flex-wrap items-center gap-2">
      <span className="text-[13px] font-bold text-muted">Filtered by</span>
      {chips.map((c) => (
        <button key={`${c.key}:${c.value}`} type="button" aria-label={`Remove filter ${c.text}`} onClick={() => onChange(c.key, (values[c.key] ?? []).filter((v) => v !== c.value))}
          className="inline-flex h-[30px] items-center gap-2 rounded-full border border-blue-200 bg-blue-50 pl-3 pr-2.5 text-[13px] font-bold text-brand-dark hover:bg-blue-100">
          {c.text}<X aria-hidden="true" size={12} strokeWidth={2.6} />
        </button>
      ))}
      <button type="button" onClick={onClear} className="h-[30px] rounded-full px-2.5 text-[13px] font-bold text-slate-600 underline">Clear all</button>
    </div>
  )
}
