import { FileText } from 'lucide-react'
import { useState } from 'react'
import { sortRows, useSort } from '../../../shared/lib/sorting'
import { SortHeader } from '../../../shared/ui/ColumnFilter'
import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { formatDateTime } from '../../../shared/lib/dates'
import { formatTzs } from '../../../shared/lib/money'
import { EmptyState, ErrorState, LoadingState } from '../../../shared/ui/controls'
import { Modal } from '../../../shared/ui/Modal'

type Amount = number | string

export type StatementWallet = 'ESCROW' | 'REVENUE' | 'COMPANY_FUNDING' | 'COMMISSION'

interface Statement {
  wallet: string
  walletName: string
  accountNumber: string
  currency: string
  openingBalance: Amount
  totalIn: Amount
  totalOut: Amount
  closingBalance: Amount
  lines: { date: string; reference: string; type: string; description: string; moneyIn: Amount; moneyOut: Amount; balance: Amount }[]
}

const STATEMENT_TITLE: Record<StatementWallet, string> = {
  ESCROW: 'Escrow bank',
  REVENUE: 'Fee revenue',
  COMPANY_FUNDING: 'Company funding',
  COMMISSION: 'Commission pool',
}

const SORT: Record<string, (l: Statement['lines'][number]) => string | number | null> = {
  date: (l) => Date.parse(l.date), ref: (l) => l.reference, what: (l) => l.description, in: (l) => Number(l.moneyIn), out: (l) => Number(l.moneyOut), balance: (l) => Number(l.balance),
}

/** A bank-style statement for one company wallet: every movement, money in and out, and the balance after each. */
export function StatementModal({ wallet, onClose }: { wallet: StatementWallet; onClose: () => void }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const sort = useSort()
  const state = useApi<Statement>((signal) => api('/treasury/statement', { query: { wallet, from: from || undefined, to: to || undefined }, signal }), [wallet, from, to], 30_000)
  const s = state.data
  const dateInput = 'h-[38px] rounded-[10px] border border-line px-2.5 text-[13px] font-medium text-ink'

  return (
    <Modal open icon={FileText} radius="small" width={960} title={`${STATEMENT_TITLE[wallet]} statement`} subtitle={state.data ? `Account ${state.data.accountNumber} · every movement, with the balance after each one` : 'Every movement, with the balance after each one'} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-2.5">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">From<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={dateInput} /></label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">To<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={dateInput} /></label>
          {(from || to) && <button type="button" onClick={() => { setFrom(''); setTo('') }} className="h-[38px] rounded-[10px] px-3 text-[13px] font-semibold text-brand-dark hover:underline">Clear dates</button>}
        </div>

        {state.loading && !s ? <LoadingState /> : state.error && !s ? <ErrorState error={state.error} onRetry={state.reload} /> : s && (
          <>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" aria-label="Statement totals">
              {([['Opening balance', s.openingBalance, ''], ['Money in', s.totalIn, 'text-teal-700'], ['Money out', s.totalOut, 'text-rose-700'], ['Closing balance', s.closingBalance, '']] as const).map(([label, value, tone]) => (
                <div key={label} className="rounded-xl border border-line bg-surface p-3.5">
                  <span className="text-xs font-semibold text-muted">{label}</span>
                  <p className={`text-base font-extrabold tabular-nums ${tone}`}>{formatTzs(value)}</p>
                </div>
              ))}
            </div>

            {s.lines.length === 0 ? <EmptyState title="No movements" description="Nothing was recorded for this wallet in this period." /> : (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead><tr className="bg-surface text-xs text-muted"><th className="px-4 py-2 font-semibold"><SortHeader label="Date" k="date" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="Reference" k="ref" sort={sort.sort} onSort={sort.toggle} /></th><th className="font-semibold"><SortHeader label="What happened" k="what" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Money in" k="in" sort={sort.sort} onSort={sort.toggle} /></th><th className="text-right font-semibold"><SortHeader label="Money out" k="out" sort={sort.sort} onSort={sort.toggle} /></th><th className="px-4 text-right font-semibold"><SortHeader label="Balance" k="balance" sort={sort.sort} onSort={sort.toggle} /></th></tr></thead>
                  <tbody>
                    {sortRows(s.lines, sort.sort, SORT).map((l, i) => (
                      <tr key={`${l.reference}-${i}`} className="border-t border-line align-top">
                        <td className="whitespace-nowrap px-4 py-2.5 text-xs text-muted">{formatDateTime(l.date)}</td>
                        <td className="font-mono text-xs">{l.reference}</td>
                        <td className="max-w-[260px] text-[13px]">{l.description}</td>
                        <td className="text-right font-semibold tabular-nums text-teal-700">{Number(l.moneyIn) > 0 ? formatTzs(l.moneyIn, { symbol: false }) : ''}</td>
                        <td className="text-right font-semibold tabular-nums text-rose-700">{Number(l.moneyOut) > 0 ? formatTzs(l.moneyOut, { symbol: false }) : ''}</td>
                        <td className="px-4 text-right font-bold tabular-nums">{formatTzs(l.balance, { symbol: false })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-muted">Newest first. Amounts are in {s.currency}. The last balance is what the wallet holds now.</p>
          </>
        )}
      </div>
    </Modal>
  )
}
