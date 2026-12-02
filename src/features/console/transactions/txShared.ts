import { downloadCsv } from '../../../shared/lib/csv'
import { formatDateTime } from '../../../shared/lib/dates'
import { amountOf } from '../../../shared/lib/money'

/** One row of a transaction list, as the staff endpoints return it. */
export interface TxItem {
  reference: string
  type: string
  amount: number | string
  fee: number | string | null
  commission: number | string | null
  status: string
  createdAt: string
  fromAccountNumber: string | null
  fromAccountName: string | null
  toAccountNumber: string | null
  toAccountName: string | null
}

export interface TxDetail extends TxItem { externalReference: string | null }

const TYPE_LABEL: Record<string, string> = {
  CASH_IN: 'Cash-in', CASH_OUT: 'Cash-out', SERVICE_FEE: 'Service fee', SERVICE_COMMISSION: 'Agent commission',
  FLOAT_TOPUP: 'Float top-up (approved)', FLOAT_BANK_TOPUP: 'Float top-up (bank)', FLOAT_BANK_WITHDRAWAL: 'Float to bank',
  COMMISSION_BANK_WITHDRAWAL: 'Commission to bank', BANK_TOPUP: 'Bank top-up', BANK_WITHDRAWAL: 'Bank withdrawal',
  COMPANY_PAY_IN: 'Company pay-in', POOL_REFILL: 'Commission pool funding', SWEEP: 'Sweep to company bank', BANK_CHARGE: 'Bank charge',
}

export const txLabel = (t: string) => TYPE_LABEL[t] ?? t.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())

export function exportTxCsv(fileName: string, rows: TxItem[]) {
  downloadCsv(fileName,
    ['Transaction ID', 'Type', 'From', 'From account', 'To', 'To account', 'Amount (TZS)', 'Fee (TZS)', 'Commission (TZS)', 'Status', 'Date'],
    rows.map((t) => [t.reference, txLabel(t.type), t.fromAccountName, t.fromAccountNumber, t.toAccountName, t.toAccountNumber,
      amountOf(t.amount), amountOf(t.fee), amountOf(t.commission), t.status, formatDateTime(t.createdAt)]))
}
