import { Eye, EyeOff, Lock } from 'lucide-react'
import { useId, useRef, useState, type ClipboardEvent, type InputHTMLAttributes, type KeyboardEvent } from 'react'

const BOX = 'flex h-[52px] items-center gap-2.5 rounded-xl border bg-white px-3.5 focus-within:ring-4 focus-within:ring-blue-200'
const border = (bad: boolean) => (bad ? 'border-[#DC2626]' : 'border-slate-300 focus-within:border-brand')

export function FieldError({ id, children }: { id: string; children?: string | null }) {
  return <span id={id} role="alert" className="min-h-[16px] text-xs font-semibold text-[#DC2626]">{children}</span>
}

interface PhoneFieldProps { value: string; onChange: (v: string) => void; error?: string | null; hint?: string; id?: string }

/** The Tanzanian flag as a picture, because flag emoji do not render on Windows. */
function TzFlag() {
  return (
    <svg viewBox="0 0 30 20" width="24" height="16" aria-hidden="true" className="shrink-0 rounded-[3px] shadow-[0_0_0_1px_rgba(15,23,42,0.12)]">
      <defs><clipPath id="tz-flag"><rect width="30" height="20" rx="2" /></clipPath></defs>
      <g clipPath="url(#tz-flag)">
        <rect width="30" height="20" fill="#1EB53A" />
        <polygon points="30,0 30,20 0,20" fill="#00A3DD" />
        <line x1="-2" y1="22" x2="32" y2="-2" stroke="#FCD116" strokeWidth="8.5" />
        <line x1="-2" y1="22" x2="32" y2="-2" stroke="#111827" strokeWidth="5.5" />
      </g>
    </svg>
  )
}

/** The national number only: no leading 0 and no 255, because the +255 is already shown. "0712 345 678" becomes "712 345 678". */
function nationalNumber(input: string): string {
  let d = input.replace(/\D/g, '')
  if (d.startsWith('255')) d = d.slice(3)
  else if (d.startsWith('0')) d = d.slice(1)
  d = d.slice(0, 9)
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ')
}

/** Flag and +255 in front, then the national number. A typed or pasted leading 0 is dropped. */
export function PhoneField({ value, onChange, error, hint, id }: PhoneFieldProps) {
  const auto = useId()
  const inputId = id ?? auto
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold">Phone number<span aria-hidden="true" className="text-[#DC2626]"> *</span></label>
      <div className={`${BOX} ${border(Boolean(error))} gap-2 px-3`}>
        <span className="flex items-center gap-1.5 border-r border-line pr-2 text-sm font-semibold text-slate-700"><TzFlag />+255</span>
        <input id={inputId} type="tel" inputMode="tel" autoComplete="tel-national" value={nationalNumber(value)} onChange={(e) => onChange(nationalNumber(e.target.value))} placeholder="712 345 678"
          aria-invalid={error ? true : undefined} aria-describedby={`${inputId}-hint ${inputId}-err`}
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-[15px] font-medium text-ink outline-none" />
      </div>
      {hint && !error && <span id={`${inputId}-hint`} className="text-[13px] text-slate-600">{hint}</span>}
      <FieldError id={`${inputId}-err`}>{error}</FieldError>
    </div>
  )
}

interface PinFieldProps {
  label: string
  value: string
  onChange: (v: string) => void
  error?: string | null
  autoComplete: 'current-password' | 'new-password'
  /** Controlled outside so one toggle can reveal several PIN fields. */
  visible?: boolean
  onToggleVisible?: () => void
  /** Shown on the right of the label row, e.g. "Forgot PIN?". */
  aside?: React.ReactNode
  withLock?: boolean
}

/** A typed 4-digit PIN field. Digits only; masked unless the person chooses to show it. */
export function PinField({ label, value, onChange, error, autoComplete, visible, onToggleVisible, aside, withLock }: PinFieldProps) {
  const id = useId()
  const [localVisible, setLocalVisible] = useState(false)
  const shown = visible ?? localVisible
  const toggle = onToggleVisible ?? (() => setLocalVisible((v) => !v))
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between"><label htmlFor={id} className="text-sm font-semibold">{label}<span aria-hidden="true" className="text-[#DC2626]"> *</span></label>{aside}</div>
      <div className={`${BOX} ${border(Boolean(error))}`}>
        {withLock && <Lock aria-hidden="true" size={18} className="text-muted" />}
        <input id={id} type={shown ? 'text' : 'password'} inputMode="numeric" maxLength={4} autoComplete={autoComplete} value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="4 digits"
          aria-invalid={error ? true : undefined} aria-describedby={`${id}-err`}
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-lg font-semibold tracking-[0.4em] text-ink outline-none placeholder:tracking-normal placeholder:text-base placeholder:font-normal" />
        <button type="button" onClick={toggle} aria-pressed={shown} aria-label={shown ? 'Hide PIN' : 'Show PIN'} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">{shown ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}</button>
      </div>
      <FieldError id={`${id}-err`}>{error}</FieldError>
    </div>
  )
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: string
  value: string
  onChange: (v: string) => void
  error?: string | null
  hint?: string
  optional?: boolean
}

export function TextField({ label, value, onChange, error, hint, optional, id, ...rest }: TextFieldProps) {
  const auto = useId()
  const inputId = id ?? auto
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold">{label}{optional ? <span className="font-normal text-slate-500"> (optional)</span> : <span aria-hidden="true" className="text-[#DC2626]"> *</span>}</label>
      <input id={inputId} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={`${inputId}-hint ${inputId}-err`}
        className={`h-[50px] w-full min-w-0 rounded-xl border bg-white px-3.5 text-base font-medium text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${error ? 'border-[#DC2626]' : 'border-slate-300 focus-visible:border-brand'}`} {...rest} />
      {hint && !error && <span id={`${inputId}-hint`} className="text-xs text-slate-600">{hint}</span>}
      <FieldError id={`${inputId}-err`}>{error}</FieldError>
    </div>
  )
}

const digitsOnly = (v: string) => v.replace(/\D/g, '')

/**
 * The one-time code as separate boxes: typing moves to the next box, Backspace goes back, arrows move around,
 * and pasting a whole code fills them all. The first box carries the id so a <label htmlFor> still works.
 */
export function CodeBoxes({ id, value, onChange, invalid, length = 6, autoFocus }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; length?: number; autoFocus?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const focus = (i: number) => { const el = refs.current[Math.max(0, Math.min(length - 1, i))]; el?.focus(); el?.select() }
  const change = (i: number, text: string) => {
    const d = digitsOnly(text).slice(-1)
    if (!d) { onChange(value.slice(0, i) + value.slice(i + 1)); return }
    const at = Math.min(i, value.length)
    onChange((value.slice(0, at) + d + value.slice(at + 1)).slice(0, length))
    focus(at + 1)
  }
  const key = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !value[i] && i > 0) { e.preventDefault(); onChange(value.slice(0, i - 1) + value.slice(i)); focus(i - 1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); focus(i - 1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); focus(i + 1) }
  }
  const paste = (i: number, e: ClipboardEvent<HTMLInputElement>) => {
    const d = digitsOnly(e.clipboardData.getData('text'))
    if (!d) return
    e.preventDefault()
    const next = (value.slice(0, Math.min(i, value.length)) + d).slice(0, length)
    onChange(next)
    focus(next.length >= length ? length - 1 : next.length)
  }
  return (
    <div role="group" aria-label={`${length}-digit code`} className={`flex justify-between gap-2 sm:gap-3 ${invalid ? '[animation:otp-shake_0.4s_ease]' : ''}`}>
      {Array.from({ length }, (_, i) => {
        const filled = Boolean(value[i])
        return (
          <input key={i} id={i === 0 ? id : `${id}-${i + 1}`} ref={(el) => { refs.current[i] = el }} value={value[i] ?? ''} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} autoFocus={autoFocus && i === 0}
            aria-label={`Digit ${i + 1} of ${length}`} aria-invalid={invalid ? true : undefined}
            onChange={(e) => change(i, e.target.value)} onKeyDown={(e) => key(i, e)} onPaste={(e) => paste(i, e)} onFocus={(e) => e.currentTarget.select()}
            className={`h-[58px] min-w-0 flex-1 rounded-xl border-2 text-center text-[24px] font-extrabold text-ink transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 ${invalid ? 'border-[#DC2626] bg-red-50/40 focus-visible:ring-red-100' : filled ? 'border-brand bg-blue-50/50 focus-visible:ring-blue-200' : 'border-slate-300 bg-white focus-visible:border-brand focus-visible:ring-blue-200'}`} />
        )
      })}
    </div>
  )
}
