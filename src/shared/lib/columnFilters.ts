import { useCallback, useState } from 'react'

/** What is ticked in each filtered column, by column key. A column with nothing ticked is not filtered. */
export type ColumnValues = Record<string, string[]>

/** True when nothing is ticked in this column, or the value is one of the ticked ones. */
export const columnMatches = (values: ColumnValues, key: string, value: string | null | undefined) => {
  const ticked = values[key]
  return !ticked || ticked.length === 0 || (value != null && ticked.includes(value))
}

/** The state behind the filter buttons in table headers. */
export function useColumnFilters() {
  const [values, setValues] = useState<ColumnValues>({})
  const set = useCallback((key: string, ticked: string[]) => setValues((v) => ({ ...v, [key]: ticked })), [])
  const clear = useCallback(() => setValues({}), [])
  const active = Object.values(values).some((ticked) => ticked.length > 0)
  return { values, set, clear, active }
}
