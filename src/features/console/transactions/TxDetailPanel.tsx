import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import type { ReceiptData } from '../../../shared/lib/receiptPdf'
import { formatTzs } from '../../../shared/lib/money'
import { ErrorState, LoadingState } from '../../../shared/ui/controls'
import { SidePanel } from '../../../shared/ui/SidePanel'
import { TxDrawerBody, TxDrawerFooter, TxIcon, TxMeta } from '../../../shared/ui/TxDrawer'
import { txLabel, type TxDetail } from './txShared'

const receiptOf = (t: TxDetail): ReceiptData => ({
  reference: t.reference, typeLabel: txLabel(t.type), status: t.status, createdAt: t.createdAt, amount: t.amount, fee: t.fee, commission: t.commission,
  commissionLabel: 'Agent commission', fromName: t.fromAccountName ?? '-', fromAccount: t.fromAccountNumber ?? '', toName: t.toAccountName ?? '-', toAccount: t.toAccountNumber ?? '',
  surface: 'Staff console', externalReference: t.externalReference,
})

/** The drawer that shows one transaction in full, with a PDF receipt. */
export function TxDetailPanel({ reference, onClose }: { reference: string; onClose: () => void }) {
  const detail = useApi<TxDetail>((signal) => api(`/transactions/${encodeURIComponent(reference)}`, { signal }), [reference])
  const t = detail.data
  return (
    <SidePanel open title={t ? `${formatTzs(t.amount)}` : 'Transaction'} subtitle={reference} onClose={onClose} leading={t ? <TxIcon type={t.type} /> : undefined} meta={t ? <TxMeta typeLabel={txLabel(t.type)} createdAt={t.createdAt} /> : undefined}
      footer={t ? <TxDrawerFooter reference={t.reference} receipt={() => Promise.resolve(receiptOf(t))} surface="Staff console" /> : undefined}>
      {detail.loading ? <LoadingState /> : detail.error ? <ErrorState error={detail.error} onRetry={detail.reload} /> : t && (
        <div className="flex flex-col gap-4">
          <TxDrawerBody tx={{ ...t, fromName: t.fromAccountName ?? '', fromAccount: t.fromAccountNumber ?? '', toName: t.toAccountName ?? '', toAccount: t.toAccountNumber ?? '' }}
            typeLabel={txLabel(t.type)} commissionLabel="Agent commission" />
          <p className="text-xs text-muted">A transaction is a record of a balanced ledger entry. It cannot be edited or reversed here.</p>
        </div>
      )}
    </SidePanel>
  )
}
