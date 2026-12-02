import { Activity, Banknote, CalendarDays, Hash, Info, Landmark, MessageSquare, ShieldCheck, StickyNote, Undo2, UserCheck, UserRound, UserX, XCircle } from 'lucide-react'
import { useFormik } from 'formik'
import * as yup from 'yup'
import { amountField, fieldError, textField } from '../../../shared/lib/forms'
import { ReasonBox } from '../../../shared/ui/ReasonBox'
import { sortRows, useSort } from '../../../shared/lib/sorting'
import { SortHeader } from '../../../shared/ui/ColumnFilter'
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
import { DetailCard, DetailRow, SidePanel, StatusBadge } from '../../../shared/ui/SidePanel'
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
const SORT: Record<string, (o: Operation) => string | number | null> = {
  ref: (o) => o.opRef, type: (o) => LABEL[o.type], by: (o) => o.requestedBy, amount: (o) => Number(o.amount), approver: (o) => o.decidedBy, date: (o) => Date.parse(o.createdAt), status: (o) => o.status,
}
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

  const sort = useSort()
  const [page, setPage] = useState(0)
  const everything = ops.data ?? []
  const rows = sortRows(everything, sort.sort, SORT)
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
      {ops.loading && !ops.data ? <LoadingState /> : ops.error && !ops.data ? <ErrorState error={ops.error} onRetry={ops.reload} /> : (
        <>
<div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">#</th><th className="font-semibold"><SortHeader label="Reference" k="ref" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Activity" k="type" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Initiated by" k="by" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Amount (TZS)" k="amount" sort={sort.sort} onSort={sort.toggle} /></th><th className="pl-4 font-semibold"><SortHeader label="Approved by" k="approver" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Date" k="date" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Status" k="status" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-5 text-center font-semibold">Action</th></tr></thead>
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
      <SidePanel open={Boolean(detail)} icon={Landmark} title={detail?.opRef ?? ''} onClose={() => setDetailId(null)}
        footer={detail && (detail.status === 'PENDING' ? (detail.askedByYou ? (
          <div className="flex flex-col gap-2"><p className="text-center text-xs text-muted">Waiting for a second staff member to approve it.</p>
            <Button block variant="secondary" onClick={() => setRejecting(detail)}>Withdraw request</Button></div>
        ) : (
          <div className="flex gap-3"><Button block loading={busyId === detail.id} onClick={() => void approve(detail)}>Approve</Button>
            <Button block variant="danger" disabled={busyId === detail.id} onClick={() => setRejecting(detail)}>Reject</Button></div>
        )) : <Button block onClick={() => setDetailId(null)}>Done</Button>)}>
        {detail && (
          <DetailCard title="Request details" icon={Landmark}>
            <DetailRow icon={Landmark} label="Type">{LABEL[detail.type]}</DetailRow>
            <DetailRow icon={Banknote} label="Amount">{formatTzs(detail.amount)}</DetailRow>
            <DetailRow icon={Activity} label="Status"><StatusBadge status={detail.status} /></DetailRow>
            <DetailRow icon={Info} label="Activity">{HELP[detail.type]}</DetailRow>
            <DetailRow icon={MessageSquare} label="Reason">{detail.reason}</DetailRow>
            {detail.targetReference && <DetailRow icon={Undo2} label="Transfer reversed">{detail.targetReference}</DetailRow>}
            <DetailRow icon={UserRound} label="Initiated by">{detail.requestedBy}</DetailRow>
            <DetailRow icon={CalendarDays} label="Initiated on">{formatDateTime(detail.createdAt)}</DetailRow>
            {detail.status === 'APPROVED' && <DetailRow icon={UserCheck} label="Approved by">{detail.decidedBy ?? '—'}</DetailRow>}
            {detail.status === 'REJECTED' && <DetailRow icon={UserX} label={detail.decidedBy ? 'Rejected by' : 'Withdrawn by'}>{detail.decidedBy ?? detail.requestedBy}</DetailRow>}
            {detail.decidedAt && <DetailRow icon={CalendarDays} label="Decided on">{formatDateTime(detail.decidedAt)}</DetailRow>}
            {detail.decisionNote && <DetailRow icon={StickyNote} label="Note">{detail.decisionNote}</DetailRow>}
            {detail.resultReference && <DetailRow icon={Hash} label="Result reference">{detail.resultReference}</DetailRow>}
          </DetailCard>
        )}
      </SidePanel>
      {(creating || payIn) && <NewOperation initialType={payIn && !creating ? 'ADJUSTMENT_PAY_IN' : 'SWEEP'}
        onClose={() => { setCreating(false); onPayInClosed?.() }} onDone={() => { setCreating(false); onPayInClosed?.(); ops.reload() }} />}
      {rejecting && <RejectDialog op={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); ops.reload() }} />}
    </>
  )
}

type OpValues = { type: OpType; amount: string; target: string; reason: string }

function NewOperation({ initialType, onClose, onDone }: { initialType: OpType; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [key] = useState(newIdempotencyKey)
  const f = useFormik<OpValues>({
    initialValues: { type: initialType, amount: '', target: '', reason: '' },
    validateOnMount: true,
    validationSchema: yup.object({
      type: yup.string().required(),
      // A reversal names the transfer to undo; every other request names an amount.
      amount: yup.string().default('').when('type', { is: 'REVERSAL', then: (x) => x, otherwise: () => amountField({ label: 'an amount' }) }),
      target: yup.string().default('').trim().when('type', { is: 'REVERSAL', then: () => textField('The transfer reference', 6, 60), otherwise: (x) => x }),
      reason: textField('A reason', 3, 500),
    }),
    onSubmit: (v) => submit(v),
  })
  const type = f.values.type
  const reversal = type === 'REVERSAL'

  async function submit(v: OpValues) {
    setBusy(true); setError(null)
    try {
      await api('/treasury/operations', { method: 'POST', idempotencyKey: key, body: { type: v.type, amount: reversal ? undefined : normalizeAmount(v.amount), reason: v.reason.trim(), targetReference: reversal ? v.target.trim() : undefined } })
      toast.success('Request sent', { description: 'A second staff member must approve it before any money moves.' })
      onDone()
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not send the request.'
      setError(msg); toast.error('Request not sent', { description: msg })
    } finally { setBusy(false) }
  }

  return (
    <Modal open icon={Landmark} radius="small" width={480} title={type === 'ADJUSTMENT_PAY_IN' ? 'Company pay-in' : 'New request'} subtitle="Needs a second staff member" onClose={onClose}
      footer={<div className="flex flex-col gap-3">{error && <p role="alert" className="text-sm font-medium text-[#BE123C]">{error}</p>}
        <Button block loading={busy} disabled={!f.isValid} onClick={() => void f.submitForm()}>Send for approval</Button></div>}>
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">What do you need?
          <select name="type" value={type} onChange={f.handleChange} className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal">
            {(Object.keys(LABEL) as OpType[]).map((t) => <option key={t} value={t}>{LABEL[t]}</option>)}</select></label>
        <p className="rounded-xl bg-surface p-3 text-sm text-slate-600">{HELP[type]}</p>
        {reversal
          ? <Field label="Transfer reference" name="target" required value={f.values.target} onChange={f.handleChange} onBlur={f.handleBlur} error={fieldError(f, 'target')} hint="e.g. TRF-20261126-AB12CD34. The amount is taken from the transfer." />
          : <Field label="Amount (TZS)" name="amount" required inputMode="decimal" value={f.values.amount} onChange={f.handleChange} onBlur={f.handleBlur} error={fieldError(f, 'amount')} hint="Whole shillings, e.g. 500,000" />}
        <Field label="Reason" name="reason" required value={f.values.reason} onChange={f.handleChange} onBlur={f.handleBlur} error={fieldError(f, 'reason')} maxLength={500} hint="The second person reads this before approving." />
      </div>
    </Modal>
  )
}

function RejectDialog({ op, onClose, onDone }: { op: Operation; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const own = op.askedByYou
  const f = useFormik({ initialValues: { reason: '' }, validationSchema: yup.object({ reason: textField('A reason', 3, 500) }), validateOnMount: true, onSubmit: (v) => submit(v.reason) })

  async function submit(reason: string) {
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
    <Modal open icon={XCircle} radius="small" width={440} title={own ? 'Withdraw this request?' : 'Reject this request?'} subtitle={op.opRef} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Keep it</Button><Button variant="danger" loading={busy} disabled={!f.isValid} onClick={() => void f.submitForm()}>{own ? 'Withdraw' : 'Reject'}</Button></>}>
      <ReasonBox id="op-reject" name="reason" label="Why?" rows={3} maxLength={500} value={f.values.reason} onChange={f.handleChange} onBlur={f.handleBlur} error={fieldError(f, 'reason')} />
    </Modal>
  )
}
