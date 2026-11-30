/** Three soft circles that breathe and turn together. The one loading picture used across the app. */
export function Loader({ size = 96, label = 'Loading…' }: { size?: number; label?: string }) {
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

/** The whole screen, for the first load after a refresh. */
export function PageLoader({ label }: { label?: string }) {
  return <div className="flex min-h-screen items-center justify-center bg-surface"><Loader size={112} label={label} /></div>
}
