import { Check, Minus } from 'lucide-react'
import { useFormik } from 'formik'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as yup from 'yup'
import { api } from '../api/client'
import { useSession } from '../auth/context'
import { fieldError, pinField } from '../lib/forms'
import { WEAK_PIN_MESSAGE, isWeakPin } from '../lib/pin'
import { Button } from './controls'
import { FieldMsg } from './FieldMsg'
import { reportError, toast } from './toast'

const pinSchema = yup.object({
  current: pinField('your current PIN'),
  next: pinField('a new PIN')
    .test('strong', WEAK_PIN_MESSAGE, (v) => !v || !isWeakPin(v))
    .test('different', 'Choose a PIN different from your current one.', (v, ctx) => !v || v !== ctx.parent.current),
  again: yup.string().default('').required('Type the new PIN again').test('match', 'The two new PINs do not match.', (v, ctx) => v === ctx.parent.next),
})

/** Change your own PIN. Every device is signed out afterwards, so the person signs in again with the new one. */
export function ChangePinCard({ description }: { description: string }) {
  const { endSession } = useSession()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  const f = useFormik({
    initialValues: { current: '', next: '', again: '' },
    validationSchema: pinSchema,
    validateOnMount: true,
    onSubmit: async (v, { setFieldValue, setFieldTouched }) => {
      setError(null)
      try {
        await api('/auth/change-pin', { method: 'POST', body: { currentPin: v.current, newPin: v.next } })
        // The server signs every device out when the PIN changes.
        endSession()
        toast.success('PIN changed', { description: 'Sign in again with your new PIN.' })
        navigate('/login', { replace: true })
      } catch (err) {
        setError(reportError(err, 'PIN not changed', 'Could not change your PIN.'))
        void setFieldValue('current', '', false); void setFieldTouched('current', false, false)
      }
    },
  })
  const { current, next, again } = f.values
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4)
  const rules: [string, boolean | null][] = [
    ['4 digits', next.length === 0 ? null : /^[0-9]{4}$/.test(next)],
    ['Not repeated or in a sequence (1111, 1234, 4321)', next.length < 4 ? null : !isWeakPin(next)],
    ['Different from your current PIN', next.length < 4 || current.length < 4 ? null : next !== current],
    ['Both new PINs match', again.length === 0 ? null : again === next],
  ]
  const fields = [['pc-cur', 'current', 'Current PIN', 'current-password'], ['pc-p1', 'next', 'New PIN', 'new-password'], ['pc-p2', 'again', 'Type it again', 'new-password']] as const

  const INPUT = 'h-[52px] w-full rounded-[14px] border border-slate-300 px-4 text-xl font-bold tracking-[0.4em] focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200'
  return (
    <form onSubmit={f.handleSubmit} noValidate aria-label="Change PIN" className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-6">
      <div><h2 className="text-lg font-extrabold">Change PIN</h2><span className="text-sm text-slate-600">{description}</span></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {fields.map(([id, name, label, auto]) => {
          const msg = fieldError(f, name)
          return (
            <div key={id} className="flex flex-col gap-1.5"><label htmlFor={id} className="text-sm font-semibold">{label} <span aria-hidden="true" className="text-rose-600">*</span></label>
              <input id={id} name={name} type="password" inputMode="numeric" autoComplete={auto} maxLength={4} value={f.values[name]} onChange={(e) => { void f.setFieldValue(name, digits(e.target.value)) }} onBlur={f.handleBlur}
                placeholder="••••" aria-required="true" aria-invalid={msg ? true : undefined} aria-describedby={`${id}-err`} className={`${INPUT} ${msg ? 'border-[#E11D48]' : ''}`} />
              <FieldMsg id={`${id}-err`}>{msg}</FieldMsg></div>
          )
        })}
      </div>
      <ul aria-label="PIN rules" className="flex flex-col gap-1.5 text-sm">
        {rules.map(([text, ok]) => (
          <li key={text} className={`flex items-center gap-2 ${ok === false ? 'font-semibold text-[#B91C1C]' : ok ? 'text-teal-700' : 'text-slate-600'}`}>
            <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100">{ok ? <Check size={13} /> : ok === false ? <span className="text-xs font-bold">!</span> : <Minus size={13} />}</span>{text}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm font-medium text-[#BE123C]">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={f.isSubmitting} disabled={!f.isValid}>Change PIN</Button>
        <span className="text-[13px] text-slate-600">Other devices are signed out when you change it. Forgot it? Use Forgot PIN on the sign-in page.</span>
      </div>
    </form>
  )
}
