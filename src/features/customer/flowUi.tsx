import { Check, type LucideIcon } from 'lucide-react'

/** The three steps: finished ones are blue with a tick, the current one is a blue ring. */
export function StepBar<T extends string>({ steps, current }: { steps: [T, string, LucideIcon][]; current: T }) {
  const STEPS = steps
  const at = STEPS.findIndex(([id]) => id === current)
  return (
    <ol aria-label="Progress" className="flex items-center">
      {STEPS.map(([id, label, Icon], i) => (
        <li key={id} aria-current={i === at ? 'step' : undefined} className={`flex items-center ${i < STEPS.length - 1 ? 'flex-1' : ''}`}>
          <span className="flex items-center gap-2">
            <span className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-colors duration-300 ${i < at ? 'border-brand bg-brand text-white' : i === at ? 'border-brand bg-blue-50 text-brand' : 'border-slate-200 bg-white text-slate-400'}`}>
              {i < at ? <Check aria-hidden="true" size={16} strokeWidth={3} /> : <Icon aria-hidden="true" size={16} />}</span>
            <span className={`text-sm font-bold ${i <= at ? 'text-ink' : 'text-slate-400'}`}>{label}</span>
          </span>
          {i < STEPS.length - 1 && <span aria-hidden="true" className={`mx-3 h-0.5 flex-1 rounded-full transition-colors duration-300 ${i < at ? 'bg-brand' : 'bg-slate-200'}`} />}
        </li>
      ))}
    </ol>
  )
}

/** The title row of a card: an icon tile, a title and one line that says what to do. */
export function CardHead({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-line pb-4">
      <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-brand"><Icon size={21} /></span>
      <div className="flex flex-col"><h2 className="text-base font-extrabold">{title}</h2><span className="text-[13px] text-muted">{sub}</span></div>
    </div>
  )
}

/** One line of a summary: an icon, what it is, and the value. */
export function Line({ icon: Icon, label, strong, children }: { icon: LucideIcon; label: string; strong?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <dt className={`flex items-center gap-2.5 ${strong ? 'font-semibold text-ink' : 'text-muted'}`}><span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-brand"><Icon size={14} /></span>{label}</dt>
      <dd className={strong ? 'font-extrabold' : 'font-bold'}>{children}</dd>
    </div>
  )
}

