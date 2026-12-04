import { useCallback, useState } from 'react'

/** Ids of notifications already read, remembered in this browser under `key`. Keeps the last 200. */
export function useReadIds(key: string): [string[], (ids: string[]) => void] {
  const [ids, setIds] = useState<string[]>(() => {
    try { const v = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
  })
  const markRead = useCallback((more: string[]) => {
    setIds((prev) => {
      const next = [...prev, ...more.filter((id) => !prev.includes(id))].slice(-200)
      try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* private window: forgotten on reload */ }
      return next
    })
  }, [key])
  return [ids, markRead]
}
