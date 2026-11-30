import * as yup from 'yup'
import { formatTzs, compareAmounts, normalizeAmount } from './money'
import { isTzMobile, tzDigits } from './phone'

/** Shared Yup pieces so every form words its rules the same way. The server stays the authority. */

interface AmountRules { min?: string; max?: string; label?: string }

/** A TZS amount typed by a person: "50,000" or "50000". Blank, zero and below-minimum values are rejected. */
export const amountField = ({ min, max, label = 'an amount' }: AmountRules = {}) => yup.string().default('').test('amount', (v, ctx) => {
  if (!v || !v.trim()) return ctx.createError({ message: `Enter ${label}` })
  const n = normalizeAmount(v)
  if (!n || compareAmounts(n, '0.00') <= 0) return ctx.createError({ message: 'Enter a valid amount, like 50,000' })
  if (min && compareAmounts(n, min) < 0) return ctx.createError({ message: `The minimum is ${formatTzs(min)}` })
  if (max && compareAmounts(n, max) > 0) return ctx.createError({ message: `The maximum is ${formatTzs(max)}` })
  return true
})

/** A 4-digit PIN. */
export const pinField = (label = 'your PIN') => yup.string().default('').required(`Enter ${label}`).matches(/^\d{4}$/, 'A PIN has 4 digits')

/** Free text with a length range, trimmed before it is counted. */
export const textField = (label: string, min = 1, max = 255) => yup.string().default('').trim()
  .required(`${label} is required`).min(min, `${label} needs at least ${min} characters`).max(max, `${label} can be at most ${max} characters`)

export const optionalText = (label: string, max = 255) => yup.string().default('').trim().max(max, `${label} can be at most ${max} characters`)

/** A Tanzanian mobile number typed in any common form (0712 345 678, +255 712 345 678, 712345678). */
export const tzPhoneField = (label = 'a phone number') => yup.string().default('').test('phone', (v, ctx) => {
  if (!tzDigits(v ?? '')) return ctx.createError({ message: `Enter ${label}` })
  return isTzMobile(v ?? '') || ctx.createError({ message: 'Use a Tanzanian mobile number: 9 digits starting with 6 or 7' })
})

export const emailField = yup.string().default('').trim().required('Enter an email').email('Enter a valid email, like name@example.com')

interface FormLike { touched: object; errors: object; submitCount: number }

/** The message for a field, once the person has touched it or tried to submit. */
export function fieldError(f: FormLike, name: string): string | undefined {
  const touched = (f.touched as Record<string, unknown>)[name]
  const err = (f.errors as Record<string, unknown>)[name]
  return (touched || f.submitCount > 0) && typeof err === 'string' ? err : undefined
}
