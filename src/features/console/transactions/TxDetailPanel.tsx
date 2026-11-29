import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { formatDateTime } from '../../../shared/lib/dates'
import { formatTzs } from '../../../shared/lib/money'
import { ErrorState, LoadingState } from '../../../shared/ui/controls'
import { DetailRow, SidePanel, StatusBadge } from '../../../shared/ui/SidePanel'
import { txLabel, type TxDetail } from './txShared'

/** The drawer that shows one transaction in full. */
export function TxDetailPanel({ reference, onClose }: { reference: string; onClose: () => void }) {
  const detail = useApi<TxDetail>((signal) => api(`/transactions/${encodeURIComponent(reference)}`, { signal }), [reference])
  const t = detail.data
  return (
    <SidePanel open title={t ? `${formatTzs(t.amount)}` : 'Transaction'} subtitle={`${reference}${t ? ` · ${txLabel(t.type)}` : ''}`} onClose={onClose}>
      {detail.loading ? <LoadingState /> : detail.error ? <ErrorState error={detail.error} onRetry={detail.reload} /> : t && (
        <>
          <div className="mb-4"><StatusBadge status={t.status} /></div>
          <DetailRow label="Type">{txLabel(t.type)}</DetailRow>
          <DetailRow label="From">{t.fromAccountName ?? '—'}<br /><span className="text-xs font-normal text-muted">{t.fromAccountNumber}</span></DetailRow>
          <DetailRow label="To">{t.toAccountName ?? '—'}<br /><span className="text-xs font-normal text-muted">{t.toAccountNumber}</span></DetailRow>
          <DetailRow label="Amount">{formatTzs(t.amount)}</DetailRow>
          <DetailRow label="Customer fee">{formatTzs(t.fee)}</DetailRow>
          <DetailRow label="Agent commission">{formatTzs(t.commission)}</DetailRow>
          <DetailRow label="Date">{formatDateTime(t.createdAt)}</DetailRow>
          {t.externalReference && <DetailRow label="External reference">{t.externalReference}</DetailRow>}
          <p className="mt-4 text-xs text-muted">A transaction is a record of a balanced ledger entry. It cannot be edited or reversed here.</p>
        </>
      )}
    </SidePanel>
  )
}
