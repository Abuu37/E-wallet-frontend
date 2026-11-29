import { useCallback, useState } from 'react'

export type SortDir = 'asc' | 'desc'
export interface SortState { key: string; dir: SortDir }

/** Which column a table is sorted by. The first click goes low to high, the next one reverses it, and so on. */
export function useSort() {
  const [sort, setSort] = useState<SortState | null>(null)
  const toggle = useCallback((key: string) => setSort((s) => (s && s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })), [])
  return { sort, toggle }
}

type Cell = string | number | null | undefined

/** Sorts a copy of the rows by the chosen column. Numbers sort by value, text by letters (digits counted as numbers). Empty cells go last. */
export function sortRows<T>(rows: T[], sort: SortState | null, columns: Record<string, (row: T) => Cell>): T[] {
  const read = sort ? columns[sort.key] : undefined
  if (!sort || !read) return rows
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = read(a)
    const y = read(b)
    const xEmpty = x == null || (typeof x === 'number' && Number.isNaN(x))
    const yEmpty = y == null || (typeof y === 'number' && Number.isNaN(y))
    if (xEmpty && yEmpty) return 0
    if (xEmpty) return 1
    if (yEmpty) return -1
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * sign
    return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) * sign
  })
}
