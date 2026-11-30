import { useEffect, useState } from 'react'
import { useSession } from '../auth/context'
import { markBooted, usePendingLoads } from './bootLoader'

/** Three soft circles that breathe and turn together. The one loading picture used across the app. */
export function Loader({ size = 140, label = 'Loading…' }: { size?: number; label?: string }) {
  return (
    <span role="status" aria-live="polite" className="inline-flex">
      <svg viewBox="0 0 160 160" width={size} height={size} aria-hidden="true" className="overflow-visible">
        <g className="wp-loader-turn" style={{ transformOrigin: '80px 88px' }}>
          <circle className="wp-loader-dot" style={{ animationDelay: '0s' }} cx="80" cy="51" r="27" fill="#4DD4F8" />
          <circle className="wp-loader-dot" style={{ animationDelay: '-.5s' }} cx="53" cy="111" r="30" fill="#0599CC" />
          <circle className="wp-loader-dot" style={{ animationDelay: '-1s' }} cx="114" cy="100" r="19" fill="#19BFC0" />
        </g>
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  )
}

const MIN_MS = 3000
const FADE_MS = 300
const SIGNED_IN_AREAS = /^\/(app|agent|console|change-pin)(\/|$)/

/**
 * The loader for a page refresh. It covers the screen from the first paint until the session is known,
 * every loading screen underneath has finished and at least MIN_MS has passed, so it appears once and fades away.
 * Public pages (home, sign-in) are not covered.
 */
export function BootOverlay() {
  const { status } = useSession()
  const pending = usePendingLoads()
  const [covered] = useState(() => SIGNED_IN_AREAS.test(window.location.pathname))
  const [minDone, setMinDone] = useState(!covered)
  const [settled, setSettled] = useState(!covered)
  const [gone, setGone] = useState(!covered)

  useEffect(() => {
    if (minDone) return
    const t = window.setTimeout(() => setMinDone(true), MIN_MS)
    return () => window.clearTimeout(t)
  }, [minDone])

  // The layers load one after another, so wait a beat at zero before deciding everything is ready.
  useEffect(() => {
    if (gone) return
    const t = window.setTimeout(() => setSettled(pending === 0), pending === 0 ? 350 : 0)
    return () => window.clearTimeout(t)
  }, [pending, gone])

  const leaving = status !== 'loading' && minDone && settled
  useEffect(() => { if (!covered) markBooted() }, [covered])
  useEffect(() => {
    if (!leaving) return
    const t = window.setTimeout(() => { markBooted(); setGone(true) }, FADE_MS)
    return () => window.clearTimeout(t)
  }, [leaving])

  if (gone) return null
  return (
    <div aria-hidden={leaving} className={`fixed inset-0 z-200 flex items-center justify-center bg-surface transition-opacity duration-300 ${leaving ? 'opacity-0' : 'opacity-100'}`}>
      <Loader size={176} />
    </div>
  )
}
