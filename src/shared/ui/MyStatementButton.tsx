import { FileText } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api/client'
import { downloadAccountStatementPdf, type AccountStatement } from '../lib/accountStatementPdf'
import { Button } from './controls'
import { toast } from './toast'

/** Downloads the signed-in person's own wallet statement (PDF) for the dates given. Empty dates mean everything. */
export function MyStatementButton({ from, to, surface, account }: { from?: string; to?: string; surface: string; account?: 'FLOAT' | 'COMMISSION' }) {
  const [busy, setBusy] = useState(false)
  const bad = Boolean(from && to && to < from)
  async function run() {
    setBusy(true)
    try {
      const s = await api<AccountStatement>('/statements/me', { query: { from: from || undefined, to: to || undefined, account } })
      await downloadAccountStatementPdf(s, { from: from ?? '', to: to ?? '' }, surface)
      toast.success('Statement saved', { description: `statement-${s.accountNumber}.pdf` })
    } catch { toast.error('Could not create the statement', { description: 'Please try again.' }) } finally { setBusy(false) }
  }
  return <Button variant="secondary" loading={busy} disabled={bad} onClick={() => void run()}><FileText aria-hidden="true" size={16} /> Statement (PDF)</Button>
}
