import { ShieldCheck } from 'lucide-react'
import { columnMatches, inDateRange, useColumnFilters } from '../../../shared/lib/columnFilters'
import { DateRangeFilter, FilterChips, HeaderFilter } from '../../../shared/ui/ColumnFilter'
import { PAGE_SIZE } from '../../../shared/lib/paging'
import { Pager } from '../../../shared/ui/Pager'
import { useRef, useState } from 'react'
import { ApiError, api, newIdempotencyKey } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { formatDate, formatDateTime, formatTime } from '../../../shared/lib/dates'
import { formatTzs, normalizeAmount } from '../../../shared/lib/money'
import { Button, EmptyState, ErrorState, Field, LoadingState } from '../../../shared/ui/controls'
import { Modal } from '../../../shared/ui/Modal'
import { RowMenu } from '../../../shared/ui/RowMenu'
import { TitleIcon } from '../../../shared/ui/console'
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
const NO_RANGE = { from: '', to: '' }
const ACTIVITY_OPTIONS = (Object.keys(LABEL) as OpType[]).map((k): [string, string] => [k, LABEL[k]])
const STATUS_OPTIONS: [string, string][] = [['PENDING', 'Pending'], ['APPROVED', 'Approved'], ['REJECTED', 'Rejected']]
const HELP: Record<OpType, string> = {
  SWEEP: 'Fee revenue is paid out to the company bank.',
  REVERSAL: 'The transfer is taken back and returned to the sender.',
  ADJUSTMENT_PAY_IN: 'The company paid its own money into the escrow account.',
  ADJUSTMENT_CHARGE: 'The bank took a charge from the escrow account.',
}

/** Moves that need two different staff members: sweeps, reversals and escrow corrections (S02b). */
export function OperationsSection({ payIn = false, onPayInClosed, visible = true }: { payIn?: boolean; onPayInClosed?: () => void; visible?: boolean } = {}) {
  const ops = useApi<Operation[]>((signal) => api('/treasury/operations', { query: { size: 50 }, signal }), [], 30_000)
  const [creating, setCreating] = useState(false)
  const [rejecting, setRejecting] = useState<Operation | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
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

  const cf = useColumnFilters()
  const [page, setPage] = useState(0)
  const everything = ops.data ?? []
  const rows = everything.filter((o) => columnMatches(cf.values, 'activity', o.type) && columnMatches(cf.values, 'status', o.status) && inDateRange(cf.ranges, 'date', o.createdAt))
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const shown = rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)
  const detail = rows.find((o) => o.id === detailId) ?? null
  const canDecide = (o: Operation) => o.status === 'PENDING' && !o.askedByYou
  const menuItems = (o: Operation) => [
    { label: 'View details', onSelect: () => setDetailId(o.id) },
    ...(canDecide(o) ? [{ label: 'Approve', tone: 'success' as const, onSelect: () => void approve(o) }] : []),
    ...(o.status === 'PENDING' ? [{ label: o.askedByYou ? 'Withdraw request' : 'Reject', tone: 'danger' as const, onSelect: () => setRejecting(o) }] : []),
  ]
  return (
    <>
    <section aria-label="Two-person approvals" hidden={!visible} className="animate-[tab-in_.22s_ease-out] rounded-2xl border border-line bg-white motion-reduce:animate-none">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
        <h2 className="flex items-center gap-2.5 text-base font-extrabold"><TitleIcon icon={ShieldCheck} />Two-person approvals</h2>
        <Button size="sm" onClick={() => setCreating(true)}>New request</Button>
      </div>
      <div className="px-5"><FilterChips values={cf.values} columns={{ activity: { title: 'Activity', options: ACTIVITY_OPTIONS }, status: { title: 'Status', options: STATUS_OPTIONS } }} onChange={cf.set} onClear={cf.clear} ranges={cf.ranges} rangeTitles={{ date: 'Date' }} onRange={cf.setRange} /></div>
      {ops.loading && !ops.data ? <LoadingState /> : ops.error && !ops.data ? <ErrorState error={ops.error} onRetry={ops.reload} /> : (
        <>
<div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead><tr className="text-xs text-muted">
              <th className="px-5 py-2 font-semibold">#</th><th className="font-semibold">Reference</th><th className="font-semibold"><HeaderFilter label="Activity" options={ACTIVITY_OPTIONS} selected={cf.values.activity ?? []} onChange={(v) => cf.set('activity', v)} /></th><th className="font-semibold">Initiated by</th>
              <th className="text-right font-semibold">Amount (TZS)</th><th className="pl-4 font-semibold">Approved by</th><th className="font-semibold"><DateRangeFilter label="Date" range={cf.ranges.date ?? NO_RANGE} onChange={(r) => cf.setRange('date', r)} /></th><th className="font-semibold"><HeaderFilter label="Status" options={STATUS_OPTIONS} selected={cf.values.status ?? []} onChange={(v) => cf.set('status', v)} /></th><th className="px-5 text-center font-semibold">Action</th>
            </tr></thead>
            <tbody>
              {shown.map((o, i) => (
                <tr key={o.id} onClick={() => setDetailId(o.id)} className="cursor-pointer border-t border-line align-middle hover:bg-slate-50">
                  <td className="px-5 py-3 text-muted">{current * PAGE_SIZE + i + 1}</td>
                  <td className="font-mono text-xs">{o.opRef}</td>
                  <td className="max-w-[260px] font-semibold">{LABEL[o.type]}</td>
                  <td>{o.requestedBy}</td>
                  <td className="text-right font-bold tabular-nums">{formatTzs(o.amount, { symbol: false })}</td>
                  <td className="pl-4">{o.status === 'APPROVED' && o.decidedBy ? o.decidedBy : <span className="text-muted">—</span>}</td>
                  <td className="whitespace-nowrap"><span className="block">{formatDate(o.createdAt)}</span><span className="text-[11px] text-muted">{formatTime(o.createdAt)}</span></td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="px-5 text-center"><RowMenu label={o.opRef} items={menuItems(o)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
          {rows.length === 0 && (everything.length === 0 ? <EmptyState title="Nothing waiting" /> : <EmptyState title="Nothing matches these filters." />)}
          <Pager page={current} pages={pages} onPage={setPage} />
        </>
      )}
    </section>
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
            <DetailRow label="Activity">{HELP[detail.type]}</DetailRow>
            <DetailRow label="Reason">{detail.reason}</DetailRow>
            {detail.targetReference && <DetailRow label="Transfer reversed">{detail.targetReference}</DetailRow>}
            <DetailRow label="Initiated by">{detail.requestedBy}</DetailRow>
            <DetailRow label="Initiated on">{formatDateTime(detail.createdAt)}</DetailRow>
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
    </>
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
