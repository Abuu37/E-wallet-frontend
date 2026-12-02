import { FileText } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api/client'
import { downloadAccountStatementPdf, type AccountStatement } from '../lib/accountStatementPdf'
import { Button } from './controls'
import { toast } from './toast'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d) }

/** A period and a Download button for one wallet's bank-style statement (PDF). With several wallets, the person picks which. */
export function AccountStatementSection({ accounts, surface }: { accounts: { label: string; accountNumber: string }[]; surface: string }) {
  const [from, setFrom] = useState(daysAgo(30))
  const [to, setTo] = useState(iso(new Date()))
  const [pick, setPick] = useState(0)
  const [busy, setBusy] = useState(false)
  const account = accounts[pick]
  const bad = Boolean(from && to && to < from)

  async function download() {
    if (!account || bad) return
    setBusy(true)
    try {
      const qs = new URLSearchParams()
      if (from) qs.set('from', from)
      if (to) qs.set('to', to)
      const s = await api<AccountStatement>(`/statements/accounts/${encodeURIComponent(account.accountNumber)}?${qs}`)
      await downloadAccountStatementPdf(s, { from, to }, surface)
      toast.success('Statement saved', { description: `statement-${account.accountNumber}.pdf` })
    } catch { toast.error('Could not create the statement', { description: 'Please try again.' }) } finally { setBusy(false) }
  }

  const input = 'h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200'
  return (
    <section aria-label="Account statement" className="mt-5 rounded-2xl border border-line bg-white p-4">
      <h3 className="mb-0.5 flex items-center gap-2 text-sm font-extrabold"><FileText aria-hidden="true" size={16} className="text-brand" /> Account statement</h3>
      <p className="mb-3 text-xs text-muted">Every movement with the opening, running and closing balance, as a PDF.</p>
      {accounts.length > 1 && (
        <label className="mb-3 flex flex-col gap-1 text-xs font-semibold">Account
          <select value={pick} onChange={(e) => setPick(Number(e.target.value))} className={input}>
            {accounts.map((a, i) => <option key={a.accountNumber} value={i}>{a.label} · {a.accountNumber}</option>)}
          </select></label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs font-semibold">From<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={input} /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold">To<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={input} /></label>
      </div>
      {bad && <p role="alert" className="mt-2 text-xs font-semibold text-[#BE123C]">The end date is before the start date.</p>}
      <Button block className="mt-3" loading={busy} disabled={!account || bad} onClick={() => void download()}><FileText aria-hidden="true" size={16} /> Download statement (PDF)</Button>
    </section>
  )
}
