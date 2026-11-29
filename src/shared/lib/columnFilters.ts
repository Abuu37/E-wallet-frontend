import { useCallback, useState } from 'react'
import { dayInDar } from './dates'

/** What is ticked in each filtered column, by column key. A column with nothing ticked is not filtered. */
export type ColumnValues = Record<string, string[]>

/** A start and an end day (yyyy-MM-dd). Either can be empty. */
export interface DateRange { from: string; to: string }

/** True when nothing is ticked in this column, or the value is one of the ticked ones. */
export const columnMatches = (values: ColumnValues, key: string, value: string | null | undefined) => {
  const ticked = values[key]
  return !ticked || ticked.length === 0 || (value != null && ticked.includes(value))
}

/** True when the column has no date range, or the timestamp falls on a day inside it (Dar es Salaam days). */
export const inDateRange = (ranges: Record<string, DateRange>, key: string, timestamp: string | null | undefined) => {
  const r = ranges[key]
  if (!r || (!r.from && !r.to)) return true
  if (!timestamp) return false
  const day = dayInDar(timestamp)
  return (!r.from || day >= r.from) && (!r.to || day <= r.to)
}

/** The state behind the chevron buttons in table headers: ticked values and date ranges. */
export function useColumnFilters() {
  const [values, setValues] = useState<ColumnValues>({})
  const [ranges, setRanges] = useState<Record<string, DateRange>>({})
  const set = useCallback((key: string, ticked: string[]) => setValues((v) => ({ ...v, [key]: ticked })), [])
  const setRange = useCallback((key: string, range: DateRange) => setRanges((v) => ({ ...v, [key]: range })), [])
  const clear = useCallback(() => { setValues({}); setRanges({}) }, [])
  const active = Object.values(values).some((ticked) => ticked.length > 0) || Object.values(ranges).some((r) => r.from || r.to)
  return { values, ranges, set, setRange, clear, active }
}
