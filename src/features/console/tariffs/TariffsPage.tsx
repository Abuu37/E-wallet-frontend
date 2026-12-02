import { ArrowDownToLine, ArrowUpFromLine, Calculator, Check, Landmark, Layers, Plus, Send, Tag, TriangleAlert, type LucideIcon } from 'lucide-react'
import { sortRows, useSort } from '../../../shared/lib/sorting'
import { SortHeader } from '../../../shared/ui/ColumnFilter'
import { useMemo, useState } from 'react'
import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { amountOf, formatTzs, normalizeAmount, subtractAmounts } from '../../../shared/lib/money'
import { Button, EmptyState, ErrorState, LoadingState } from '../../../shared/ui/controls'
import { PageHeader, TableCard } from '../../../shared/ui/console'

const SORT: Record<string, (b: Band) => string | number | null> = {
  from: (b) => Number(b.minAmount), to: (b) => Number(b.maxAmount), fee: (b) => Number(b.fee), commission: (b) => Number(b.agentCommission), status: (b) => (b.active ? 'Live' : 'Inactive'),
}

interface Band {
  id: string
  transactionType: string
  minAmount: number | string
  maxAmount: number | string
  fee: number | string
  agentCommission: number | string
  active: boolean
}

const TYPE_LABEL: Record<string, string> = { CASH_IN: 'Cash-in', CASH_OUT: 'Cash-out', TRANSFER: 'Send money', BANK_TOP_UP: 'Bank top-up', BANK_TOPUP: 'Bank top-up' }
const label = (t: string) => TYPE_LABEL[t] ?? t.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
const PRESETS = ['5000', '40000', '250000']
const TYPE_ICON: Record<string, LucideIcon> = { CASH_IN: ArrowDownToLine, CASH_OUT: ArrowUpFromLine, TRANSFER: Send, BANK_WITHDRAWAL: Landmark, BANK_WITHDRAW: Landmark, BANK_TOP_UP: Landmark, BANK_TOPUP: Landmark }

/** Hundredths of a shilling as a BigInt, so band edges are compared exactly. */
function cents(value: number | string): bigint {
  const [w, f] = normalizeAmount(amountOf(value)).replace('-', '').split('.')
  return BigInt(w + f)
}

/** Live bands of one type must start where the previous one ended, with no gap and no overlap. */
function coverage(bands: Band[]): { ok: boolean; text: string } {
  const live = bands.filter((b) => b.active).sort((a, b) => (cents(a.minAmount) < cents(b.minAmount) ? -1 : 1))
  if (live.length === 0) return { ok: false, text: 'No live band: customers cannot use this service' }
  for (let i = 1; i < live.length; i++) {
    const prevEnd = cents(live[i - 1].maxAmount)
    const start = cents(live[i].minAmount)
    if (start <= prevEnd) return { ok: false, text: `Bands overlap near ${formatTzs(live[i].minAmount, { symbol: false })}` }
    if (start > prevEnd + 100n) return { ok: false, text: `Gap between ${formatTzs(live[i - 1].maxAmount, { symbol: false })} and ${formatTzs(live[i].minAmount, { symbol: false })}` }
  }
  return { ok: true, text: `Bands cover ${formatTzs(live[0].minAmount, { symbol: false })} – ${formatTzs(live[live.length - 1].maxAmount, { symbol: false })} with no gaps or overlaps` }
}

export default function TariffsPage() {
  const state = useApi<Band[]>((signal) => api('/tariffs', { signal }), [])
  const [selected, setSelected] = useState<string | null>(null)
  const sort = useSort()
  const [preview, setPreview] = useState('40000')

  const bands = useMemo(() => state.data ?? [], [state.data])
  const types = useMemo(() => [...new Set(bands.map((b) => b.transactionType))], [bands])
  const type = selected && types.includes(selected) ? selected : types[0]
  const ofType = useMemo(() => bands.filter((b) => b.transactionType === type).sort((a, b) => (cents(a.minAmount) < cents(b.minAmount) ? -1 : 1)), [bands, type])

  if (state.loading && !state.data) return <LoadingState />
  if (state.error && !state.data) return <ErrorState error={state.error} onRetry={state.reload} />

  const check = coverage(ofType)
  const amount = normalizeAmount(preview)
  const hit = amount ? ofType.find((b) => b.active && cents(b.minAmount) <= cents(amount) && cents(amount) <= cents(b.maxAmount)) : undefined

  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <PageHeader title="Tariffs" subtitle="Fees customers pay and commission agents earn, by amount band"
        action={<Button disabled title="Changing a band needs a second approver and an effective date. That workflow is coming soon."><Plus aria-hidden="true" size={16} /> New band</Button>} />

      {types.length === 0 ? <EmptyState title="No tariff bands are configured" /> : (
        <>
          <div role="tablist" aria-label="Transaction type" style={{ gridTemplateColumns: `repeat(${types.length}, minmax(0, 1fr))`, width: `min(100%, ${types.length * 11.5}rem)` }}
            className="relative grid rounded-full border border-line bg-white p-1">
            {/* The blue pill slides to the chosen type. */}
            <span aria-hidden="true" style={{ width: `calc((100% - 8px) / ${types.length})`, transform: `translateX(${Math.max(0, types.indexOf(type)) * 100}%)` }}
              className="absolute inset-y-1 left-1 rounded-full bg-brand shadow-sm transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none" />
            {types.map((t) => {
              const Icon = TYPE_ICON[t] ?? Tag
              return (
                <button key={t} type="button" role="tab" aria-selected={t === type} onClick={() => setSelected(t)}
                  className={`relative z-10 inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-bold transition-colors duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${t === type ? 'text-white' : 'text-slate-600 hover:text-ink'}`}>
                  <Icon aria-hidden="true" size={16} />{label(t)}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <TableCard title={`${label(type)} fee bands`} icon={Layers}>
              <div className="overflow-x-auto px-3">
                <table className="w-full min-w-[520px] border-collapse text-sm">
                  <thead><tr className="text-left text-slate-600"><th className="px-2 py-3 font-bold"><SortHeader label="From" k="from" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-2 font-bold"><SortHeader label="To" k="to" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-2 text-right font-bold"><SortHeader label="Customer fee" k="fee" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-2 text-right font-bold"><SortHeader label="Agent commission" k="commission" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-2 font-bold"><SortHeader label="Status" k="status" sort={sort.sort} onSort={sort.toggle} /></th></tr></thead>
                  <tbody>
                    {sortRows(ofType, sort.sort, SORT).map((b) => (
                      <tr key={b.id} className="border-t border-slate-100 transition-colors hover:bg-blue-50/40">
                        <td className="px-2 py-3.5 font-bold">{formatTzs(b.minAmount, { symbol: false })}</td>
                        <td className="px-2 font-bold">{formatTzs(b.maxAmount, { symbol: false })}</td>
                        <td className="px-2 text-right font-extrabold">{formatTzs(b.fee, { symbol: false })}</td>
                        <td className="px-2 text-right font-extrabold text-brand-dark">{formatTzs(b.agentCommission, { symbol: false })}</td>
                        <td className="px-2"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${b.active ? 'bg-blue-50 text-brand-dark' : 'bg-slate-100 text-slate-700'}`}>{b.active ? 'Live' : 'Inactive'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div role="status" className={`m-4 mt-3 flex items-center gap-2.5 rounded-[14px] px-3.5 py-3 text-sm font-semibold ${check.ok ? 'bg-blue-50 text-brand-dark' : 'bg-amber-50 text-amber-900'}`}>
                {check.ok ? <Check aria-hidden="true" size={18} /> : <TriangleAlert aria-hidden="true" size={18} />}{check.text}
              </div>
            </TableCard>

            <aside className="flex flex-col gap-3.5 rounded-3xl bg-gradient-to-br from-blue-600 to-blue-800 p-6 text-white shadow-[0_20px_40px_-20px_rgba(37,99,235,0.6)]">
              <h2 className="flex items-center gap-3 text-lg font-extrabold">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20"><Calculator aria-hidden="true" size={20} /></span>Fee preview
              </h2>
              <label htmlFor="tf-amt" className="text-sm text-blue-100">Amount (TZS)</label>
              <input id="tf-amt" inputMode="decimal" value={preview} onChange={(e) => setPreview(e.target.value)}
                className="h-[52px] rounded-[14px] border border-white/25 bg-white/10 px-4 text-[22px] font-extrabold text-white placeholder:text-blue-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40" />
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button key={p} type="button" onClick={() => setPreview(p)} className="h-9 rounded-full border border-white/25 bg-white/10 px-3 text-[13px] font-bold transition-colors hover:bg-white hover:text-brand-dark focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40">{formatTzs(p, { symbol: false })}</button>
                ))}
              </div>
              {amount === '' ? <p className="border-t border-white/20 pt-3 text-sm text-blue-100">Enter an amount to see the fee.</p>
                : !hit ? <p role="status" className="border-t border-white/20 pt-3 text-sm font-semibold text-amber-200">No live band covers this amount.</p> : (
                  <>
                    <div className="flex justify-between border-t border-white/20 py-3 text-base"><span className="text-blue-100">Customer pays</span><b>{formatTzs(hit.fee)}</b></div>
                    <div className="flex justify-between border-t border-white/20 py-3 text-base"><span className="text-blue-100">Agent earns</span><b className="text-sky-200">{formatTzs(hit.agentCommission)}</b></div>
                    <div className="flex justify-between border-t border-white/20 py-3 text-base"><span className="text-blue-100">WalletPesa keeps</span><b>{formatTzs(subtractAmounts(amountOf(hit.fee), amountOf(hit.agentCommission)))}</b></div>
                  </>
                )}
              <p className="text-[13px] leading-relaxed text-blue-100">Changes will need a second approver and an effective date. Customers see the new fee from that date on every confirm screen.</p>
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
