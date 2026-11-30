import { CheckCircle2, Eye, EyeOff } from 'lucide-react'
import { useFormik } from 'formik'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as yup from 'yup'
import { ApiError, api, newIdempotencyKey } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { formatDateTime } from '../../shared/lib/dates'
import { amountField, fieldError, pinField, textField, tzPhoneField } from '../../shared/lib/forms'
import { amountOf, compareAmounts, formatTzs, normalizeAmount, subtractAmounts } from '../../shared/lib/money'
import { maskPhone, toE164Tz } from '../../shared/lib/phone'
import { PageHeader } from '../../shared/ui/console'
import { Button, ErrorState, LoadingState } from '../../shared/ui/controls'
import { FieldMsg } from '../../shared/ui/FieldMsg'
import { toast } from '../../shared/ui/toast'
import type { AgentOverview } from './AgentHome'

type Amount = number | string
interface CashInResult {
  transactionReference: string
  status: string
  currency: string
  amount: Amount
  fee: Amount
  commission: Amount
  customer: { phone: string; newBalance: Amount }
  agent: { agentAccountNumber: string; newFloatBalance: Amount; newCommissionBalance: Amount }
  createdAt: string
}

const schema = yup.object({
  phone: tzPhoneField('the customer’s phone'),
  account: textField('The wallet account number', 6, 20).matches(/^\d+$/, 'The account number is digits only'),
  amount: amountField({ min: '1000.00', label: 'the cash received' }),
  pin: pinField('your agent PIN'),
})

const INPUT = 'h-[52px] rounded-[14px] border border-slate-300 px-4 text-[17px] font-semibold text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200'
const BAD = 'border-[#E11D48]'

export default function AgentCashIn() {
  const overview = useApi<AgentOverview>((signal) => api('/agent/dashboard/overview', { signal }), [])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPin, setShowPin] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const ready = Boolean(overview.data)
  // A refresh must start empty: the browser may restore old values into the fields after the page loads.
  useEffect(() => {
    if (!ready) return
    const clear = () => formRef.current?.reset()
    const timers = [window.setTimeout(clear, 0), window.setTimeout(clear, 200)]
    return () => timers.forEach(window.clearTimeout)
  }, [ready])
  const [receipt, setReceipt] = useState<CashInResult | null>(null)
  // One key per attempt: it is created on the first submit and reused if the same attempt is re-sent.
  const attemptKey = useRef('')
  const inFlight = useRef(false)

  const f = useFormik({
    initialValues: { phone: '', account: '', amount: '', pin: '' },
    validationSchema: schema,
    validateOnMount: true,
    onSubmit: async (v, { setFieldValue, setFieldTouched }) => {
      const float = overview.data?.wallets.floatAccount
      if (!float || inFlight.current) return // a double tap cannot post twice
      inFlight.current = true
      if (!attemptKey.current) attemptKey.current = newIdempotencyKey()
      setBusy(true); setError(null)
      try {
        const result = await api<CashInResult>('/transactions/cash-in', {
          method: 'POST',
          idempotencyKey: attemptKey.current,
          body: { agentAccountNumber: float.accountNumber, accountNumber: v.account.trim(), amount: normalizeAmount(v.amount), phone: toE164Tz(v.phone), agentPin: v.pin },
        })
        setReceipt(result)
        toast.success('Cash-in complete', { description: 'The receipt is on screen.' })
      } catch (err) {
        void setFieldValue('pin', '', false); void setFieldTouched('pin', false, false)
        attemptKey.current = '' // a failed attempt may be corrected and retried as a new attempt
        const msg = err instanceof ApiError ? err.message : 'Could not complete the cash-in.'
        setError(msg)
        toast.error('Cash-in failed', { description: msg })
      } finally {
        inFlight.current = false
        setBusy(false)
      }
    },
  })
  const err = (name: keyof typeof f.values) => fieldError(f, name)

  if (overview.loading && !overview.data) return <LoadingState />
  if (overview.error && !overview.data) return <ErrorState error={overview.error} onRetry={overview.reload} />
  const float = overview.data!.wallets.floatAccount
  const clean = normalizeAmount(f.values.amount)
  const amountOk = clean !== '' && compareAmounts(clean, '1000.00') >= 0
  const floatAfter = amountOk ? subtractAmounts(amountOf(float.balance), clean) : null // display only; the server is the authority

  function reset() { f.resetForm(); setReceipt(null); setError(null); attemptKey.current = ''; overview.reload() }

  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <PageHeader title="Cash-in" subtitle="Customer gives you cash, you move it from your float to their wallet." />

      {receipt ? (
        <section aria-label="Receipt" className="flex max-w-xl flex-col gap-3 rounded-2xl border border-line bg-white p-6">
          <div className="flex items-center gap-2 text-[#16A34A]"><CheckCircle2 aria-hidden="true" size={24} /><h2 className="text-lg font-extrabold">Cash-in complete</h2></div>
          <dl className="flex flex-col gap-2 text-sm">
            {[['Reference', receipt.transactionReference], ['Date', formatDateTime(receipt.createdAt)], ['Customer', maskPhone(receipt.customer.phone)],
              ['Amount', formatTzs(receipt.amount)], ['Fee', formatTzs(receipt.fee)], ['Your commission', formatTzs(receipt.commission)],
              ['Your float now', formatTzs(receipt.agent.newFloatBalance)]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-line pb-2 last:border-0"><dt className="text-muted">{k}</dt><dd className="text-right font-bold">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-2 flex gap-2">
            <Button block onClick={reset}>New cash-in</Button>
            <Link to="/agent" className="inline-flex h-9 items-center rounded-full border border-line px-4 text-sm font-bold hover:bg-slate-50">Dashboard</Link>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">

          <form ref={formRef} autoComplete="off" noValidate onSubmit={f.handleSubmit} className="flex flex-col gap-[18px] rounded-2xl border border-line bg-white p-7">
            <div className="flex flex-col gap-1.5"><label htmlFor="ci-phone" className="text-sm font-semibold">Customer phone <span aria-hidden="true" className="text-rose-600">*</span></label>
              <input id="ci-phone" name="phone" aria-required="true" aria-invalid={err('phone') ? true : undefined} aria-describedby="ci-phone-err" inputMode="tel" autoComplete="off"
                value={f.values.phone} onChange={f.handleChange} onBlur={f.handleBlur} placeholder="0712 345 678" className={`${INPUT} ${err('phone') ? BAD : ''}`} />
              <FieldMsg id="ci-phone-err">{err('phone')}</FieldMsg>
            </div>

            <div className="flex flex-col gap-1.5"><label htmlFor="ci-acc" className="text-sm font-semibold">Customer wallet account number <span aria-hidden="true" className="text-rose-600">*</span></label>
              <input id="ci-acc" name="account" aria-required="true" aria-invalid={err('account') ? true : undefined} aria-describedby="ci-acc-err" inputMode="numeric" autoComplete="off"
                value={f.values.account} onChange={f.handleChange} onBlur={f.handleBlur} className={`${INPUT} ${err('account') ? BAD : ''}`} />
              <FieldMsg id="ci-acc-err">{err('account')}</FieldMsg>
              <span className="text-[13px] text-slate-600">Ask the customer to show it in their app. Name lookup arrives with send money.</span>
            </div>

            <div className="flex flex-col gap-1.5"><label htmlFor="ci-amt" className="text-sm font-semibold">Cash received <span aria-hidden="true" className="text-rose-600">*</span></label>
              <input id="ci-amt" name="amount" aria-required="true" aria-invalid={err('amount') ? true : undefined} aria-describedby="ci-amt-err" inputMode="decimal" autoComplete="off"
                value={f.values.amount} onChange={f.handleChange} onBlur={f.handleBlur} placeholder="50,000"
                className={`h-[60px] rounded-[14px] border-2 px-4 text-[28px] font-extrabold text-ink shadow-[0_0_0_4px_#DBEAFE] focus-visible:outline-none ${err('amount') ? BAD : 'border-brand'}`} />
              <FieldMsg id="ci-amt-err">{err('amount')}</FieldMsg>
              <span className="text-[13px] text-slate-600">Minimum 1,000 TZS</span>
            </div>

            <div className="flex flex-wrap items-start gap-3">
              <div className="flex flex-col gap-1.5"><label htmlFor="ci-pin" className="text-sm font-semibold">Your agent PIN <span aria-hidden="true" className="text-rose-600">*</span></label>
                <div className="relative w-44">
                  <input id="ci-pin" name="pin" aria-required="true" aria-invalid={err('pin') ? true : undefined} aria-describedby="ci-pin-err" type={showPin ? 'text' : 'password'} inputMode="numeric"
                    autoComplete="new-password" maxLength={4} value={f.values.pin} onChange={(e) => { void f.setFieldValue('pin', e.target.value.replace(/\D/g, '')) }} onBlur={f.handleBlur}
                    className={`${INPUT} w-full pr-11 tracking-[0.3em] ${err('pin') ? BAD : ''}`} />
                  <button type="button" onClick={() => setShowPin((v) => !v)} aria-label={showPin ? 'Hide PIN' : 'Show PIN'} aria-pressed={showPin}
                    className="absolute right-2 top-[26px] flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                    {showPin ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                  </button>
                </div>
                <FieldMsg id="ci-pin-err">{err('pin')}</FieldMsg>
              </div>
              <div className="pt-[26px]"><Button type="submit" loading={busy} disabled={!f.isValid} className="h-[52px] rounded-[14px] px-8 text-[15px]">Confirm</Button></div>
            </div>
            {error && <p role="alert" className="text-sm font-medium text-[#BE123C]">{error}</p>}
          </form>

          <aside className="flex flex-col gap-4">
            <div className="flex flex-col rounded-2xl bg-ink p-6 text-white">
              <span className="mb-2 text-sm font-bold text-slate-400">Before you confirm</span>
              <div className="flex justify-between py-3 text-base"><span className="text-slate-300">Customer receives</span><b>{amountOk ? formatTzs(clean) : '—'}</b></div>
              <div className="flex justify-between border-t border-slate-800 py-3 text-base"><span className="text-slate-300">Your float after</span><b>{floatAfter ? formatTzs(floatAfter) : '—'}</b></div>
              <div className="flex justify-between border-t border-slate-800 py-3 text-base"><span className="text-slate-300">Your commission</span><b className="text-accent">On receipt</b></div>
              <div className="flex justify-between border-t border-slate-800 py-3 text-base"><span className="text-slate-300">Customer fee</span><b>On receipt</b></div>
            </div>
            <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-5">
              <span className="text-[15px] font-extrabold">Good practice</span>
              <span className="text-sm leading-relaxed text-slate-600">Count the cash before you confirm. Ask the customer to say their name. Never ask for their PIN: cash-in never needs it.</span>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
