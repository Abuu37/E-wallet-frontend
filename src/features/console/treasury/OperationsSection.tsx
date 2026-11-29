import { MoreVertical } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ApiError, api, newIdempotencyKey } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { formatDate, formatDateTime, formatTime } from '../../../shared/lib/dates'
import { formatTzs, normalizeAmount } from '../../../shared/lib/money'
import { Button, EmptyState, ErrorState, Field, LoadingState } from '../../../shared/ui/controls'
import { Modal } from '../../../shared/ui/Modal'
import { DetailRow, SidePanel, StatusBadge } from '../../../shared/ui/SidePanel'
import { toast } from '../../../shared/ui/toast'

type OpType = 'SWEEP' | 'REVERSAL' | 'ADJUSTMENT_PAY_IN' | 'ADJUSTMENT_CHARGE'

interface Operation {
  id: string; opRef: string; type: OpType; amount: number | string; reason: string; targetReference: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED'; requestedBy: string; decidedBy: string | null; decisionNote: string | null
  resultReference: string | null; createdAt: string; decidedAt: string | null; askedByYou: boolean
}

const LABEL: Record<OpType, string> = {
  SWEEP: 'Sweep fee revenue to the company bank',
  REVERSAL: 'Reverse a wrong transfer',
  ADJUSTMENT_PAY_IN: 'Escrow correction: company paid in',
  ADJUSTMENT_CHARGE: 'Escrow correction: bank charge',
}
const HELP: Record<OpType, string> = {
  SWEEP: 'Revenue and escrow both go down, and the money is paid to the company bank.',
  REVERSAL: 'A new opposite entry takes the amount back from the recipient and returns the fee. Nothing is edited or deleted.',
  ADJUSTMENT_PAY_IN: 'The company paid its own money into the escrow account: escrow and Company funding both go up. Fee revenue is not touched.',
  ADJUSTMENT_CHARGE: 'The bank took a charge from the escrow account: escrow and revenue both go down.',
}

/** Moves that need two different staff members: sweeps, reversals and escrow corrections (S02b). */
export function OperationsSection({ payIn = false, onPayInClosed }: { payIn?: boolean; onPayInClosed?: () => void } = {}) {
  const ops = useApi<Operation[]>((signal) => api('/treasury/operations', { query: { size: 50 }, signal }), [], 30_000)
  const [creating, setCreating] = useState(false)
  const [rejecting, setRejecting] = useState<Operation | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ id: string; top: number; right: number } | null>(null)
  const keys = useRef<Record<string, string>>({})

  async function approve(op: Operation) {
    setBusyId(op.id)
    keys.current[op.id] ??= newIdempotencyKey()
    try {
      await api(`/treasury/operations/${op.id}/approve`, { method: 'POST', idempotencyKey: keys.current[op.id] })
      toast.success('Approved', { description: `${op.opRef} moved ${formatTzs(op.amount, { symbol: false })} TZS.` })
      ops.reload()
    } catch (err) {
      delete keys.current[op.id]
      toast.error('Could not approve', { description: err instanceof ApiError ? err.message : 'Please try again.' })
    } finally { setBusyId(null) }
  }

  // The row menu closes on Escape, a click anywhere else, scrolling or resizing.
  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('click', close)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close) }
  }, [menu])

  const rows = ops.data ?? []
  const detail = rows.find((o) => o.id === detailId) ?? null
  const menuOp = rows.find((o) => o.id === menu?.id) ?? null
  const canDecide = (o: Operation) => o.status === 'PENDING' && !o.askedByYou
  return (
    <section aria-label="Two-person approvals" className="rounded-2xl border border-line bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
        <h2 className="text-base font-extrabold">Two-person approvals</h2>
        <Button onClick={() => setCreating(true)}>New request</Button>
      </div>
      {ops.loading && !ops.data ? <LoadingState /> : ops.error && !ops.data ? <ErrorState error={ops.error} onRetry={ops.reload} /> : rows.length === 0 ? (
        <EmptyState title="Nothing waiting" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead><tr className="text-xs text-muted">
              <th className="px-5 py-2 font-semibold">#</th><th className="font-semibold">Reference</th><th className="font-semibold">What</th><th className="font-semibold">Asked by</th>
              <th className="text-right font-semibold">Amount (TZS)</th><th className="pl-4 font-semibold">Approved by</th><th className="font-semibold">Date</th><th className="font-semibold">Status</th><th className="px-5 text-center font-semibold">Action</th>
            </tr></thead>
            <tbody>
              {rows.map((o, i) => (
                <tr key={o.id} onClick={() => setDetailId(o.id)} className="cursor-pointer border-t border-line align-middle hover:bg-slate-50">
                  <td className="px-5 py-3 text-muted">{i + 1}</td>
                  <td className="font-mono text-xs">{o.opRef}</td>
                  <td className="max-w-[260px] font-semibold">{LABEL[o.type]}</td>
                  <td>{o.requestedBy}{o.askedByYou && <span className="block text-xs text-muted">you</span>}</td>
                  <td className="text-right font-bold tabular-nums">{formatTzs(o.amount, { symbol: false })}</td>
                  <td className="pl-4">{o.status === 'APPROVED' && o.decidedBy ? o.decidedBy : <span className="text-muted">—</span>}</td>
                  <td className="whitespace-nowrap"><span className="block">{formatDate(o.createdAt)}</span><span className="text-[11px] text-muted">{formatTime(o.createdAt)}</span></td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="px-5 text-center">
                    <button type="button" aria-label={`Actions for ${o.opRef}`} aria-haspopup="menu" aria-expanded={menu?.id === o.id}
                      onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setMenu(menu?.id === o.id ? null : { id: o.id, top: r.bottom + 4, right: window.innerWidth - r.right }) }}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${menu?.id === o.id ? 'bg-slate-100' : 'bg-white'}`}>
                      <MoreVertical aria-hidden="true" size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {menu && menuOp && (
        <div role="menu" style={{ top: menu.top, right: menu.right }} onClick={(e) => e.stopPropagation()} className="fixed z-50 w-44 rounded-xl border border-line bg-white p-1.5 text-left shadow-xl">
          <button type="button" role="menuitem" onClick={() => { setMenu(null); setDetailId(menuOp.id) }} className="h-9 w-full rounded-lg px-2.5 text-left text-[13px] font-medium hover:bg-slate-50">View details</button>
          {canDecide(menuOp) && <button type="button" role="menuitem" onClick={() => { setMenu(null); void approve(menuOp) }} className="h-9 w-full rounded-lg px-2.5 text-left text-[13px] font-medium text-teal-800 hover:bg-slate-50">Approve</button>}
          {menuOp.status === 'PENDING' && <button type="button" role="menuitem" onClick={() => { setMenu(null); setRejecting(menuOp) }} className="h-9 w-full rounded-lg px-2.5 text-left text-[13px] font-medium text-rose-700 hover:bg-slate-50">{menuOp.askedByYou ? 'Withdraw request' : 'Reject'}</button>}
        </div>
      )}
      <SidePanel open={Boolean(detail)} title={detail ? LABEL[detail.type] : ''} subtitle={detail?.opRef} onClose={() => setDetailId(null)}
        footer={detail && (detail.status === 'PENDING' ? (detail.askedByYou ? (
          <div className="flex flex-col gap-2"><p className="text-center text-xs text-muted">Waiting for a second staff member to approve it.</p>
            <Button block variant="secondary" onClick={() => setRejecting(detail)}>Withdraw request</Button></div>
        ) : (
          <div className="flex gap-3"><Button block loading={busyId === detail.id} onClick={() => void approve(detail)}>Approve</Button>
            <Button block variant="danger" disabled={busyId === detail.id} onClick={() => setRejecting(detail)}>Reject</Button></div>
        )) : <Button block onClick={() => setDetailId(null)}>Done</Button>)}>
        {detail && (
          <div>
            <DetailRow label="Amount">{formatTzs(detail.amount)}</DetailRow>
            <DetailRow label="Status"><StatusBadge status={detail.status} /></DetailRow>
            <DetailRow label="What happens">{HELP[detail.type]}</DetailRow>
            <DetailRow label="Reason">{detail.reason}</DetailRow>
            {detail.targetReference && <DetailRow label="Transfer reversed">{detail.targetReference}</DetailRow>}
            <DetailRow label="Asked by">{detail.requestedBy}{detail.askedByYou ? ' (you)' : ''}</DetailRow>
            <DetailRow label="Asked on">{formatDateTime(detail.createdAt)}</DetailRow>
            {detail.status === 'APPROVED' && <DetailRow label="Approved by">{detail.decidedBy ?? '—'}</DetailRow>}
            {detail.status === 'REJECTED' && <DetailRow label={detail.decidedBy ? 'Rejected by' : 'Withdrawn by'}>{detail.decidedBy ?? detail.requestedBy}</DetailRow>}
            {detail.decidedAt && <DetailRow label="Decided on">{formatDateTime(detail.decidedAt)}</DetailRow>}
            {detail.decisionNote && <DetailRow label="Note">{detail.decisionNote}</DetailRow>}
            {detail.resultReference && <DetailRow label="Result reference">{detail.resultReference}</DetailRow>}
          </div>
        )}
      </SidePanel>
      {(creating || payIn) && <NewOperation initialType={payIn && !creating ? 'ADJUSTMENT_PAY_IN' : 'SWEEP'}
        onClose={() => { setCreating(false); onPayInClosed?.() }} onDone={() => { setCreating(false); onPayInClosed?.(); ops.reload() }} />}
      {rejecting && <RejectDialog op={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); ops.reload() }} />}
    </section>
  )
}

function NewOperation({ initialType, onClose, onDone }: { initialType: OpType; onClose: () => void; onDone: () => void }) {
  const [type, setType] = useState<OpType>(initialType)
  const [amount, setAmount] = useState('')
  const [target, setTarget] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [key] = useState(newIdempotencyKey)
  const clean = normalizeAmount(amount)
  const reversal = type === 'REVERSAL'
  const valid = reason.trim().length >= 3 && (reversal ? target.trim().length >= 6 : clean !== '' && Number(clean) > 0)

  async function submit() {
    setBusy(true); setError(null)
    try {
      await api('/treasury/operations', { method: 'POST', idempotencyKey: key, body: { type, amount: reversal ? undefined : clean, reason: reason.trim(), targetReference: reversal ? target.trim() : undefined } })
      toast.success('Request sent', { description: 'A second staff member must approve it before any money moves.' })
      onDone()
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not send the request.'
      setError(msg); toast.error('Request not sent', { description: msg })
    } finally { setBusy(false) }
  }

  return (
    <Modal open radius="small" width={480} title={type === 'ADJUSTMENT_PAY_IN' ? 'Company pay-in' : 'New request'} subtitle="Needs a second staff member" onClose={onClose}
      footer={<div className="flex flex-col gap-3">{error && <p role="alert" className="text-sm font-medium text-[#BE123C]">{error}</p>}
        <Button block loading={busy} disabled={!valid} onClick={() => void submit()}>Send for approval</Button></div>}>
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">What do you need?
          <select value={type} onChange={(e) => setType(e.target.value as OpType)} className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal">
            {(Object.keys(LABEL) as OpType[]).map((t) => <option key={t} value={t}>{LABEL[t]}</option>)}</select></label>
        <p className="rounded-xl bg-surface p-3 text-sm text-slate-600">{HELP[type]}</p>
        {reversal
          ? <Field label="Transfer reference" value={target} onChange={(e) => setTarget(e.target.value)} hint="e.g. TRF-20261126-AB12CD34. The amount is taken from the transfer." />
          : <Field label="Amount (TZS)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} hint="Whole shillings, e.g. 500,000" />}
        <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} hint="The second person reads this before approving." />
      </div>
    </Modal>
  )
}

function RejectDialog({ op, onClose, onDone }: { op: Operation; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const own = op.askedByYou

  async function submit() {
    setBusy(true)
    try {
      await api(`/treasury/operations/${op.id}/reject`, { method: 'POST', body: { reason: reason.trim() } })
      toast.warning(own ? 'Request withdrawn' : 'Request rejected', { description: 'No money moved.' })
      onDone()
    } catch (err) {
      toast.error('Could not reject', { description: err instanceof ApiError ? err.message : 'Please try again.' })
    } finally { setBusy(false) }
  }

  return (
    <Modal open radius="small" width={440} title={own ? 'Withdraw this request?' : 'Reject this request?'} subtitle={op.opRef} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Keep it</Button><Button variant="danger" loading={busy} disabled={reason.trim().length < 3} onClick={() => void submit()}>{own ? 'Withdraw' : 'Reject'}</Button></>}>
      <label className="flex flex-col gap-1.5 pb-2 text-sm font-semibold">Why?
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} className="rounded-xl border border-slate-300 p-3 text-sm font-normal" /></label>
    </Modal>
  )
}
