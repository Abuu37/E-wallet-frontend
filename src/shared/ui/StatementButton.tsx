import { FileText } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api/client'
import { downloadTransactionStatementPdf, type TransactionStatement } from '../lib/statementPdf'
import { Button } from './controls'
import { toast } from './toast'

/** The server masks account numbers (••0419). Your own wallet number is yours to see, so it is put back in full where the last four digits match. */
function showOwn(s: TransactionStatement, own?: string): TransactionStatement {
  if (!own) return s
  const fix = (a: string | null) => (a && /[•*]/.test(a) && a.slice(-4) === own.slice(-4) ? own : a)
  return {
    ...s,
    from: { ...s.from, accountNumber: fix(s.from.accountNumber) ?? '' },
    to: { ...s.to, accountNumber: fix(s.to.accountNumber) ?? '' },
    ledger: s.ledger.map((l) => ({ ...l, accountNumber: fix(l.accountNumber) })),
  }
}

/** Downloads the bank-style statement (PDF) of one transaction from the statements API. */
export function StatementButton({ reference, surface, ownAccount }: { reference: string; surface: string; /** The signed-in person's own wallet number. */ ownAccount?: string }) {
  const [busy, setBusy] = useState(false)
  async function run() {
    setBusy(true)
    try {
      const s = await api<TransactionStatement>(`/transactions/${encodeURIComponent(reference)}/statement`)
      await downloadTransactionStatementPdf(showOwn(s, ownAccount), surface)
      toast.success('Statement saved', { description: `${reference}-statement.pdf` })
    } catch { toast.error('Could not create the statement', { description: 'Please try again.' }) } finally { setBusy(false) }
  }
  return <Button variant="secondary" loading={busy} onClick={() => void run()}><FileText aria-hidden="true" size={16} /> Statement</Button>
}
