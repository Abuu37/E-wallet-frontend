import { ArrowLeft, Banknote, Check, Hash, Landmark, Loader2, Plus, Receipt, ShieldAlert, ShieldCheck, Wallet as WalletIcon, WalletCards, type LucideIcon } from 'lucide-react'
import { useFormik } from 'formik'
import * as yup from 'yup'
import { pinField } from '../../shared/lib/forms'
import { useRef, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, newIdempotencyKey } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { amountOf, formatTzs, normalizeAmount } from '../../shared/lib/money'
import { Button } from '../../shared/ui/controls'
import { PinPad } from '../../shared/ui/PinPad'
import { toast } from '../../shared/ui/toast'
import { BankCard, NameCheck } from './banks'
import { CardHead, Line, StepBar } from './flowUi'
import { DEMO_LABEL, bankName, type BankBalance, type BankMoveResult, type LinkedBank } from './bankTypes'
import { useLinkBank } from './useLinkBank'
import type { KycInfo, Wallet } from './types'

type Step = 'form' | 'confirm' | 'processing' | 'done' | 'failed'
const STEPS: [Step, string, LucideIcon][] = [['form', 'Details', Banknote], ['confirm', 'Confirm', ShieldCheck]]
const CHIPS = ['20000', '50000', '100000', '150000']
const MIN = 1000

/** Add money from your own bank (W31 to W34): choose or link a bank, an amount, your PIN, done. Demo: Plaid Sandbox. */
export default function AddMoneyPage() {
  const navigate = useNavigate()
  const wallet = useApi<Wallet>((signal) => api('/wallets/me', { signal }), [])
  const kyc = useApi<KycInfo>((signal) => api('/kyc/status', { signal }), [])
  const banks = useApi<LinkedBank[]>((signal) => api('/banks', { signal }), [])

  const [step, setStep] = useState<Step>('form')
  const [bankId, setBankId] = useState('')
  const [result, setResult] = useState<BankMoveResult | null>(null)
  const [failure, setFailure] = useState('')
  const attemptKey = useRef('')

  const linker = useLinkBank((bank) => { setBankId(bank.id); banks.reload() })
  const list = banks.data ?? []
  const bank = list.find((b) => b.id === bankId) ?? list.find((b) => b.usable) ?? list[0]


  const balance = useApi<BankBalance | null>((signal) => (bank?.id && bank.usable ? api<BankBalance>(`/banks/${bank.id}/balance`, { signal }) : Promise.resolve(null)), [bank?.id, bank?.usable])

  const walletBalance = Number(amountOf(wallet.data?.balance ?? 0))
  const perPayment = kyc.data ? Number(amountOf(kyc.data.perPaymentLimit)) : Infinity
  const maxBalance = kyc.data ? Number(amountOf(kyc.data.maxBalance)) : Infinity
  const bankAvailable = balance.data ? Number(amountOf(balance.data.availableTzs)) : Infinity

  // The rules come from the limits above; Formik runs them on every keystroke.
  const schema = useMemo(() => yup.object({
    amount: yup.string().default('').test('amount', (v, ctx) => {
      if (!v || !v.trim()) return ctx.createError({ message: 'Enter the amount' })
      const n = normalizeAmount(v)
      const num = n ? Number(n) : 0
      if (!n || num <= 0) return ctx.createError({ message: 'Enter a valid amount, like 50,000' })
      if (num < MIN) return ctx.createError({ message: `The smallest amount is ${formatTzs(MIN, { symbol: false })} TZS.` })
      if (num > perPayment) return ctx.createError({ message: `This is over your ${formatTzs(perPayment, { symbol: false })} TZS per-payment limit.` })
      if (walletBalance + num > maxBalance) return ctx.createError({ message: `A wallet can hold at most ${formatTzs(maxBalance, { symbol: false })} TZS.` })
      if (num > bankAvailable) return ctx.createError({ message: `Your bank has ${formatTzs(bankAvailable, { symbol: false })} TZS available.` })
      return true
    }),
    pin: pinField('your PIN'),
  }), [walletBalance, perPayment, maxBalance, bankAvailable])
  const f = useFormik({ initialValues: { amount: '', pin: '' }, validationSchema: schema, validateOnMount: true, onSubmit: () => undefined })
  const amount = f.values.amount
  const pin = f.values.pin
  const setAmount = (v: string) => { void f.setFieldValue('amount', v) }
  const setPin = (v: string) => { void f.setFieldValue('pin', v) }
  const n = normalizeAmount(amount)
  const amountNum = n ? Number(n) : 0

  const amountError = amount.trim() || f.touched.amount ? (f.errors.amount ?? '') : ''
  const canContinue = Boolean(bank?.usable) && !f.errors.amount

  async function confirm() {
    if (pin.length !== 4 || !bank) return
    if (!attemptKey.current) attemptKey.current = newIdempotencyKey()
    setStep('processing')
    try {
      const r = await api<BankMoveResult>('/transactions/bank-topup', { method: 'POST', idempotencyKey: attemptKey.current, body: { linkedBankId: bank.id, amount: n, pin } })
      setResult(r); setStep('done'); wallet.reload(); kyc.reload()
      toast.success('Money added', { description: `${formatTzs(r.amount, { symbol: false })} TZS from ${r.bank}` })
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Something went wrong. Please try again.'
      setPin(''); attemptKey.current = ''
      if (/wrong pin/i.test(msg)) { toast.error('Wrong PIN', { description: 'Nothing was added. Try again.' }); setStep('confirm'); return }
      setFailure(msg); setStep('failed')
      toast.error('Could not add money', { description: msg })
    }
  }

  if ((wallet.loading && !wallet.data) || (banks.loading && !banks.data)) return <div className="p-10 text-center text-muted"><Loader2 aria-hidden="true" className="mx-auto animate-spin" /></div>

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 tabular-nums">
      {linker.launcher}
      {(step === 'form' || step === 'confirm') && (
        <div className="flex items-center gap-3">
          {step === 'confirm' && <button type="button" aria-label="Back" onClick={() => setStep('form')} className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white hover:bg-slate-50"><ArrowLeft aria-hidden="true" size={18} /></button>}
          <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white"><WalletCards size={22} /></span>
          <div className="flex-1"><h1 className="text-[26px] font-extrabold tracking-tight">Add money</h1><p className="text-sm text-muted">From your own bank, straight into your wallet</p></div>
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">{DEMO_LABEL}</span>
        </div>
      )}
      {(step === 'form' || step === 'confirm') && list.length > 0 && <div className="rounded-2xl border border-line bg-white px-5 py-4"><StepBar steps={STEPS} current={step} /></div>}

      {step === 'form' && (list.length === 0 ? (
        <section className="flex flex-col items-start gap-4 rounded-2xl border border-line bg-white p-6">
          <CardHead icon={Landmark} title="Link your bank" sub="One time, then adding money takes seconds." />
          <p className="text-sm text-slate-600">You sign in to your bank in Plaid&apos;s secure window. WalletPesa never sees your bank password, and the bank must be in your own name.</p>
          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">This is a demo on Plaid Sandbox. In the Plaid window pick any bank and sign in with <b>user_good</b> and <b>pass_good</b>.</p>
          <Button loading={linker.busy} onClick={linker.start}><Plus aria-hidden="true" size={16} /> Link a bank</Button>
        </section>
      ) : (
        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-6">
          <CardHead icon={Banknote} title="Add from your bank" sub="Pick the bank, then how much to add." />
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold" id="am-bank-label">From</span>
            <div role="radiogroup" aria-labelledby="am-bank-label" className="flex flex-col gap-2">
              {list.map((b) => <BankCard key={b.id} bank={b} selected={b.id === bank?.id} onSelect={() => setBankId(b.id)} />)}
            </div>
            <button type="button" onClick={linker.start} disabled={linker.busy} className="inline-flex w-fit items-center gap-1.5 text-sm font-bold text-brand-dark hover:underline"><Plus aria-hidden="true" size={15} /> Link another bank</button>
          </div>
          {bank && !bank.usable && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">The name on this account does not match your name on WalletPesa, so it cannot be used.</p>}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="am-amount" className="text-sm font-semibold">Amount (TZS) <span aria-hidden="true" className="text-rose-600">*</span></label>
            <input id="am-amount" name="amount" aria-required="true" onBlur={() => void f.setFieldTouched('amount', true)} inputMode="numeric" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" aria-invalid={amountError ? true : undefined}
              className={`h-16 w-full rounded-xl border bg-white px-4 text-3xl font-extrabold tracking-tight focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${amountError ? 'border-[#DC2626]' : 'border-slate-300 focus-visible:border-brand'}`} />
            <div className="flex flex-wrap gap-2">{CHIPS.map((c) => <button key={c} type="button" onClick={() => setAmount(c)} className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold hover:border-brand hover:bg-blue-50 hover:text-brand">{formatTzs(c, { symbol: false })}</button>)}</div>
            <p role={amountError ? 'alert' : undefined} className={`text-sm ${amountError ? 'font-semibold text-[#DC2626]' : 'text-muted'}`}>
              {amountError || (balance.data ? `Your bank has ${formatTzs(balance.data.availableTzs, { symbol: false })} TZS (demo rate 1 USD = ${formatTzs(balance.data.usdToTzs, { symbol: false })} TZS)` : `Wallet ${formatTzs(walletBalance, { symbol: false })} TZS`)}</p>
          </div>
          <dl className="flex flex-col divide-y divide-slate-100 rounded-2xl border border-line px-4 py-3 text-sm">
            <Line icon={Receipt} label="Fee">0 TZS</Line>
            <Line icon={WalletIcon} label="Your wallet after" strong>{formatTzs(walletBalance + amountNum, { symbol: false })} TZS</Line>
          </dl>
          <Button block disabled={!canContinue} onClick={() => { attemptKey.current = newIdempotencyKey(); setPin(''); setStep('confirm') }}>Continue</Button>
        </section>
      ))}

      {step === 'confirm' && bank && (
        <section className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-6">
          <CardHead icon={ShieldCheck} title="Confirm with your PIN" sub="Check the details, then approve." />
          <div className="flex flex-col items-center gap-1 text-center"><span className="text-sm text-muted">You are adding</span><b className="text-4xl font-extrabold tracking-tight">{formatTzs(amountNum, { symbol: false })} <span className="text-base font-semibold text-muted">TZS</span></b>
            <span className="text-sm">from <b>{bankName(bank)}</b></span><NameCheck check={bank.nameCheck} /></div>
          <dl className="flex flex-col divide-y divide-slate-100 rounded-2xl border border-line px-4 py-3 text-sm">
            <Line icon={Receipt} label="Fee">0 TZS</Line>
            <Line icon={WalletIcon} label="Wallet after">{formatTzs(walletBalance + amountNum, { symbol: false })} TZS</Line>
          </dl>
          <p className="-mb-2 text-center text-sm font-semibold">Enter your PIN to approve <span aria-hidden="true" className="text-rose-600">*</span></p>
          <PinPad value={pin} onChange={setPin} label="Enter your PIN to approve" />
          <Button block disabled={Boolean(f.errors.pin)} onClick={() => void confirm()}>Add {formatTzs(amountNum, { symbol: false })} TZS</Button>
          <p className="text-center text-xs text-muted">{DEMO_LABEL}: the matching debit appears on the Sandbox bank.</p>
        </section>
      )}

      {step === 'processing' && (
        <section role="status" aria-live="polite" className="flex flex-col items-center gap-4 rounded-2xl border border-line bg-white p-12 text-center">
          <Loader2 aria-hidden="true" className="animate-spin text-brand" size={44} />
          <h1 className="text-2xl font-extrabold">Adding money…</h1><p className="text-sm text-muted">Checking your bank and your PIN.</p>
        </section>
      )}

      {step === 'done' && result && (
        <section className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-7">
          <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-teal-100 text-teal-700 ring-8 ring-teal-50"><Check size={30} strokeWidth={3} /></span>
          <div><h1 className="text-[26px] font-extrabold tracking-tight">{formatTzs(result.amount, { symbol: false })} TZS added</h1><p className="text-sm text-slate-600">From {result.bank}. It is in your wallet now.</p></div>
          <dl className="flex flex-col divide-y divide-slate-100 rounded-2xl border border-line px-4 py-3 text-sm">
            <Line icon={WalletIcon} label="New balance">{formatTzs(result.balanceAfter, { symbol: false })} TZS</Line>
            <Line icon={Hash} label="Reference"><span className="font-mono text-xs">{result.reference}</span></Line>
          </dl>
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-center text-xs font-bold text-amber-800">{DEMO_LABEL}</p>
          <Button block onClick={() => navigate('/app')}>Done</Button>
        </section>
      )}

      {step === 'failed' && (
        <section className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-7">
          <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-700"><ShieldAlert size={28} /></span>
          <div><h1 className="text-[26px] font-extrabold tracking-tight">Money was not added</h1><p className="text-sm text-slate-600">Nothing left your bank and nothing changed in your wallet.</p></div>
          <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{failure}</p>
          <div className="flex flex-col gap-2.5 sm:flex-row"><Button block onClick={() => setStep('form')}>Try again</Button><Button block variant="secondary" onClick={() => navigate('/app')}>Back to dashboard</Button></div>
        </section>
      )}
    </div>
  )
}
