import type { ChangeEvent, FocusEvent } from 'react'
import { FieldMsg } from './FieldMsg'

interface Props {
  id: string
  name: string
  label: string
  value: string
  onChange: (e: ChangeEvent<HTMLTextAreaElement>) => void
  onBlur: (e: FocusEvent<HTMLTextAreaElement>) => void
  error?: string
  rows?: number
  maxLength?: number
  placeholder?: string
  /** Shown as a red star after the label. Almost every reason is required. */
  required?: boolean
}

/** The reason box used by lock, suspend, reject and approve dialogs: label, text area and the red error, wired to Formik. */
export function ReasonBox({ id, name, label, value, onChange, onBlur, error, rows = 2, maxLength = 255, placeholder, required = true }: Props) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}{required && <> <span aria-hidden="true" className="text-rose-600">*</span></>}</label>
      <textarea id={id} name={name} value={value} onChange={onChange} onBlur={onBlur} rows={rows} maxLength={maxLength} placeholder={placeholder}
        aria-required={required} aria-invalid={error ? true : undefined} aria-describedby={`${id}-err`}
        className={`rounded-xl border p-3 text-sm font-normal focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${error ? 'border-[#E11D48]' : 'border-slate-300 focus-visible:border-brand'}`} />
      <FieldMsg id={`${id}-err`}>{error}</FieldMsg>
    </div>
  )
}
