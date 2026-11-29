import { ArrowDown } from 'lucide-react'
import type { DateRange } from '../lib/columnFilters'
import type { SortState } from '../lib/sorting'
import { DateField, SelectField } from './console'

export type FilterOption = [value: string, label: string]

/**
 * The toggle in a table header. Click once to sort the column low to high, click again to reverse it.
 * The arrow points down until the column is sorted, then up (low to high) or down (high to low).
 */
export function SortHeader({ label, k, sort, onSort }: { label: string; k: string; sort: SortState | null; onSort: (key: string) => void }) {
  const active = sort?.key === k
  const ascending = active && sort.dir === 'asc'
  const next = !active ? 'low to high' : ascending ? 'high to low' : 'low to high'
  return (
    <button type="button" onClick={() => onSort(k)} aria-label={`Sort by ${label}: ${next}`}
      className="inline-flex items-center gap-1.5 rounded-md font-semibold hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
      {label}
      <ArrowDown aria-hidden="true" size={14} strokeWidth={2.4} className={`shrink-0 transition-transform duration-200 ${active ? 'text-brand-dark' : 'text-blue-300'} ${ascending ? 'rotate-180' : ''}`} />
    </button>
  )
}

/** A dropdown filter beside the search. It shows one choice; "All" clears it. */
export function ColumnSelect({ id, label, allLabel, options, selected, onChange }: {
  id: string; label: string; allLabel: string; options: FilterOption[]; selected: string[]; onChange: (ticked: string[]) => void
}) {
  const many = selected.length > 1
  const value = many ? '__many' : (selected[0] ?? '')
  const choices: FilterOption[] = [['', allLabel], ...(many ? [['__many', `${selected.length} chosen`] as FilterOption] : []), ...options]
  return <SelectField id={id} label={label} value={value} onChange={(v) => { if (v !== '__many') onChange(v ? [v] : []) }} options={choices} />
}

/** A single-day filter beside the search. It sets the start and the end of the range to that day. */
export function ColumnDate({ id, label, range, onChange }: { id: string; label: string; range: DateRange; onChange: (range: DateRange) => void }) {
  return <DateField id={id} label={label} value={range.from && range.from === range.to ? range.from : ''} onChange={(day) => onChange({ from: day, to: day })} />
}
