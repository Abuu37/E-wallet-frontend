import { FileText } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api/client'
import { downloadAccountStatementPdf, type AccountStatement } from '../lib/accountStatementPdf'
import { Button } from './controls'
import { toast } from './toast'

/** Downloads the signed-in person's own wallet statement (PDF) for the dates given. Empty dates mean everything. */
export function MyStatementButton({ from, to, surface, account, choose }: { from?: string; to?: string; surface: string; account?: 'FLOAT' | 'COMMISSION'; choose?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [pick, setPick] = useState<'FLOAT' | 'COMMISSION'>(account ?? 'FLOAT')
  const bad = Boolean(from && to && to < from)
  async function run() {
    setBusy(true)
    try {
      const s = await api<AccountStatement>('/statements/me', { query: { from: from || undefined, to: to || undefined, account: choose ? pick : account } })
      await downloadAccountStatementPdf(s, { from: from ?? '', to: to ?? '' }, surface)
      toast.success('Statement saved', { description: `statement-${s.accountNumber}.pdf` })
    } catch { toast.error('Could not create the statement', { description: 'Please try again.' }) } finally { setBusy(false) }
  }
  const button = <Button variant="secondary" loading={busy} disabled={bad} onClick={() => void run()}><FileText aria-hidden="true" size={16} /> Statement (PDF)</Button>
  if (!choose) return button
  return (
    <span className="flex items-center gap-2">
      <select aria-label="Statement account" value={pick} onChange={(e) => setPick(e.target.value as 'FLOAT' | 'COMMISSION')} className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold">
        <option value="FLOAT">Float account</option><option value="COMMISSION">Commission account</option></select>
      {button}
    </span>
  )
}
