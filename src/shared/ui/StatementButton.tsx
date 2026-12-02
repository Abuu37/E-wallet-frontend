import { FileText } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api/client'
import { downloadTransactionStatementPdf, type TransactionStatement } from '../lib/statementPdf'
import { Button } from './controls'
import { toast } from './toast'

/** Downloads the bank-style statement (PDF) of one transaction from the statements API. */
export function StatementButton({ reference, surface }: { reference: string; surface: string }) {
  const [busy, setBusy] = useState(false)
  async function run() {
    setBusy(true)
    try {
      const s = await api<TransactionStatement>(`/transactions/${encodeURIComponent(reference)}/statement`)
      await downloadTransactionStatementPdf(s, surface)
      toast.success('Statement saved', { description: `${reference}-statement.pdf` })
    } catch { toast.error('Could not create the statement', { description: 'Please try again.' }) } finally { setBusy(false) }
  }
  return <Button variant="secondary" loading={busy} onClick={() => void run()}><FileText aria-hidden="true" size={16} /> Statement</Button>
}
