import { ArrowDown, ArrowUp, ChevronsUpDown, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { ColumnValues, DateRange } from '../lib/columnFilters'
import { formatDate } from '../lib/dates'

export type FilterOption = [value: string, label: string]

const POPOVER_WIDTH = 256

/** The small chevron button in a header and the popover it opens. Closes on Escape, a click elsewhere, scrolling or resizing. */
function FilterShell({ label, active, hideLabel = false, children }: { label: string; active: boolean; hideLabel?: boolean; children: (close: () => void) => ReactNode }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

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

  return (
    <span className="flex items-center justify-between gap-2">
      {!hideLabel && <span>{label}</span>}
      <button type="button" aria-label={`Filter by ${label.toLowerCase()}`} aria-haspopup="dialog" aria-expanded={pos !== null}
        onClick={(e) => {
          e.stopPropagation()
          const r = e.currentTarget.getBoundingClientRect()
          setPos(pos ? null : { top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - POPOVER_WIDTH - 8)) })
        }}
        className={`inline-flex h-[26px] w-[22px] shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${active || pos ? 'bg-blue-100 text-brand-dark' : 'text-slate-400 hover:bg-slate-200/70 hover:text-slate-600'}`}>
        <ChevronsUpDown aria-hidden="true" size={15} strokeWidth={2.2} />
      </button>
      {pos && (
        <div role="dialog" aria-label={`Filter by ${label.toLowerCase()}`} style={{ top: pos.top, left: pos.left, width: POPOVER_WIDTH }} onClick={(e) => e.stopPropagation()}
          className="fixed z-50 flex flex-col gap-1 rounded-2xl border border-line bg-white p-3 text-left text-sm font-normal text-ink shadow-xl">
          <b className="px-2 pb-1 text-[13px]">{label}</b>
          {children(() => setPos(null))}
        </div>
      )}
    </span>
  )
}

function Footer({ onClear, onDone }: { onClear: () => void; onDone: () => void }) {
  return (
    <div className="mt-1 flex items-center justify-between border-t border-line px-1 pt-2">
      <button type="button" onClick={onClear} className="text-[13px] font-bold text-slate-600 hover:underline">Clear</button>
      <button type="button" onClick={onDone} className="h-8 rounded-full bg-brand px-4 text-[13px] font-bold text-white">Done</button>
    </div>
  )
}

/** A chevron in a table header. It opens a list of checkboxes; the column narrows to what is ticked. */
export function HeaderFilter({ label, options, selected, onChange }: { label: string; options: FilterOption[]; selected: string[]; onChange: (ticked: string[]) => void }) {
  const toggle = (value: string) => onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value])
  return (
    <FilterShell label={label} active={selected.length > 0}>
      {(close) => (
        <>
          <div className="flex max-h-64 flex-col overflow-y-auto">
            {options.map(([value, text]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-slate-100">
                <input type="checkbox" checked={selected.includes(value)} onChange={() => toggle(value)} className="h-4 w-4 accent-[#2563EB]" />
                <span>{text}</span>
              </label>
            ))}
          </div>
          <Footer onClear={() => onChange([])} onDone={close} />
        </>
      )}
    </FilterShell>
  )
}

const DATE_INPUT = 'h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200'

/** The same chevron for a date column: pick a start and an end day. Either can be left empty. */
export function DateRangeFilter({ label, range, onChange, hideLabel }: { label: string; range: DateRange; onChange: (range: DateRange) => void; hideLabel?: boolean }) {
  const id = label.toLowerCase().replace(/\s+/g, '-')
  return (
    <FilterShell label={label} active={Boolean(range.from || range.to)} hideLabel={hideLabel}>
      {(close) => (
        <>
          <div className="flex flex-col gap-3 px-2 pb-1 pt-1">
            <label className="flex flex-col gap-1 text-xs font-semibold" htmlFor={`${id}-from`}>From
              <input id={`${id}-from`} type="date" value={range.from} max={range.to || undefined} onChange={(e) => onChange({ ...range, from: e.target.value })} className={DATE_INPUT} /></label>
            <label className="flex flex-col gap-1 text-xs font-semibold" htmlFor={`${id}-to`}>To
              <input id={`${id}-to`} type="date" value={range.to} min={range.from || undefined} onChange={(e) => onChange({ ...range, to: e.target.value })} className={DATE_INPUT} /></label>
          </div>
          <Footer onClear={() => onChange({ from: '', to: '' })} onDone={close} />
        </>
      )}
    </FilterShell>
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

const rangeText = (title: string, r: DateRange) =>
  `${title}: ${r.from && r.to ? `${formatDate(r.from)} to ${formatDate(r.to)}` : r.from ? `from ${formatDate(r.from)}` : `until ${formatDate(r.to)}`}`

/** The blue chips above a table that say what is filtered. Click one to drop it. */
export function FilterChips({ values, columns, onChange, onClear, ranges, rangeTitles, onRange }: {
  values: ColumnValues
  columns: Record<string, { title: string; options: FilterOption[] }>
  onChange: (key: string, ticked: string[]) => void
  onClear: () => void
  ranges?: Record<string, DateRange>
  rangeTitles?: Record<string, string>
  onRange?: (key: string, range: DateRange) => void
}) {
  const chips: { id: string; text: string; remove: () => void }[] = [
    ...Object.entries(columns).flatMap(([key, col]) => (values[key] ?? []).map((value) => ({
      id: `${key}:${value}`, text: `${col.title}: ${col.options.find(([v]) => v === value)?.[1] ?? value}`,
      remove: () => onChange(key, (values[key] ?? []).filter((v) => v !== value)),
    }))),
    ...Object.entries(rangeTitles ?? {}).flatMap(([key, title]) => {
      const r = ranges?.[key]
      return r && (r.from || r.to) ? [{ id: `range:${key}`, text: rangeText(title, r), remove: () => onRange?.(key, { from: '', to: '' }) }] : []
    }),
  ]
  if (chips.length === 0) return null
  return (
    <div role="group" aria-label="Active filters" className="flex flex-wrap items-center gap-2">
      <span className="text-[13px] font-bold text-muted">Filtered by</span>
      {chips.map((c) => (
        <button key={c.id} type="button" aria-label={`Remove filter ${c.text}`} onClick={c.remove}
          className="inline-flex h-[30px] items-center gap-2 rounded-full border border-blue-200 bg-blue-50 pl-3 pr-2.5 text-[13px] font-bold text-brand-dark hover:bg-blue-100">
          {c.text}<X aria-hidden="true" size={12} strokeWidth={2.6} />
        </button>
      ))}
      <button type="button" onClick={onClear} className="h-[30px] rounded-full px-2.5 text-[13px] font-bold text-slate-600 underline">Clear all</button>
    </div>
  )
}
