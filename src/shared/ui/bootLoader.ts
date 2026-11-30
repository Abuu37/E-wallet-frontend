import { useEffect, useSyncExternalStore } from 'react'

/** How many loading screens are on the page right now. The boot overlay waits for this to reach zero, so a refresh shows one loader, not one per layer. */
let pending = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const subscribePending = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const readPending = () => pending

/** A loading screen calls this while it is mounted. */
export function useRegisterLoading(): void {
  useEffect(() => {
    pending += 1; emit()
    return () => { pending -= 1; emit() }
  }, [])
}

export function usePendingLoads(): number {
  return useSyncExternalStore(subscribePending, readPending)
}
