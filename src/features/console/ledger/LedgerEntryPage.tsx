import { ArrowLeft, BookOpen, CalendarDays, CheckCircle2, Hash, TriangleAlert, UserRound } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../../shared/api/client'
import { useApi } from '../../../shared/api/useApi'
import { formatDateTime } from '../../../shared/lib/dates'
import { formatTzs } from '../../../shared/lib/money'
import { ErrorState, LoadingState } from '../../../shared/ui/controls'
import { TableCard } from '../../../shared/ui/console'
import { holderName, typeLabel, type Entry } from './ledgerTypes'

/** One journal entry on its own page: what it was, who posted it, and the debit and credit lines. */
export default function LedgerEntryPage() {
  const { reference = '' } = useParams()
  const state = useApi<Entry>((signal) => api(`/ledger/journal/${encodeURIComponent(reference)}`, { signal }), [reference])
  const e = state.data
  const debit = e ? e.lines.filter((l) => l.entryType === 'DEBIT').reduce((s, l) => s + Number(l.amount), 0) : 0
  const credit = e ? e.lines.filter((l) => l.entryType === 'CREDIT').reduce((s, l) => s + Number(l.amount), 0) : 0

  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        <Link to="/console/ledger" className="font-semibold text-brand-dark no-underline hover:underline">Ledger</Link><span aria-hidden="true">/</span>
        <span>Journal</span><span aria-hidden="true">/</span><b className="font-mono text-xs text-ink">{reference}</b>
      </nav>

      {state.loading && !e ? <LoadingState /> : state.error && !e ? <ErrorState error={state.error} onRetry={state.reload} /> : e && (
        <>
          <section aria-label="Entry" className="flex flex-wrap items-center justify-between gap-5 border border-line bg-white p-5">
            <div className="flex min-w-0 items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-blue-800 text-white shadow-sm"><BookOpen aria-hidden="true" size={26} /></span>
              <div className="flex min-w-0 flex-col gap-1">
                <h1 className="break-all font-mono text-xl font-extrabold tracking-tight">{e.reference}</h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">{typeLabel(e.type)}</span>
                  <span className="flex items-center gap-1.5"><CalendarDays aria-hidden="true" size={14} />{formatDateTime(e.postedAt)}</span>
                  <span className="flex items-center gap-1.5"><UserRound aria-hidden="true" size={14} />Posted by <b className="font-mono text-xs text-ink">{e.postedBy ?? '—'}</b></span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex min-w-36 flex-col rounded-xl border border-brand bg-brand px-4 py-2.5 text-white"><span className="text-xs font-semibold text-blue-100">Entry amount</span><b className="text-lg tabular-nums">{formatTzs(e.total)}</b></div>
              <Link to="/console/ledger" className="group inline-flex h-9 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-ink no-underline transition-colors hover:border-brand hover:bg-brand hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200">
                <ArrowLeft aria-hidden="true" size={16} className="transition-transform duration-200 group-hover:-translate-x-1" />Back to ledger
              </Link>
            </div>
          </section>

          <section aria-label="Description" className="flex items-start gap-3 border border-line bg-white p-5 text-sm">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-brand"><Hash aria-hidden="true" size={17} /></span>
            <div className="flex flex-col gap-0.5"><span className="text-[13px] font-semibold text-muted">Description</span><b className="text-[15px]">{e.description}</b></div>
          </section>

          <TableCard title="Debit and credit lines" icon={BookOpen} square>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead><tr className="text-xs text-muted"><th className="px-5 py-2 font-semibold">Account name</th><th className="font-semibold">Account type</th><th className="font-semibold">Account number</th><th className="text-right font-semibold">Debit (TZS)</th><th className="px-5 text-right font-semibold">Credit (TZS)</th></tr></thead>
                <tbody>
                  {e.lines.map((l, i) => (
                    <tr key={i}>
                      <td className="px-5 py-3 font-bold">{holderName(l.accountName)}</td>
                      <td><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">{l.accountType ?? '—'}</span></td>
                      <td className="font-mono text-xs">{l.accountNumber ?? '—'}</td>
                      <td className="text-right font-semibold tabular-nums">{l.entryType === 'DEBIT' ? formatTzs(l.amount, { symbol: false }) : ''}</td>
                      <td className="px-5 text-right font-semibold tabular-nums">{l.entryType === 'CREDIT' ? formatTzs(l.amount, { symbol: false }) : ''}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-line bg-surface font-extrabold">
                    <td className="px-5 py-3" colSpan={3}>Total</td>
                    <td className="text-right tabular-nums">{formatTzs(debit, { symbol: false })}</td>
                    <td className="px-5 text-right tabular-nums">{formatTzs(credit, { symbol: false })}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className={`flex items-center gap-1.5 border-t border-line px-5 py-3 text-xs font-semibold ${debit === credit ? 'text-teal-700' : 'text-[#BE123C]'}`}>
              {debit === credit ? <><CheckCircle2 aria-hidden="true" size={14} /> Balanced: debits equal credits. This entry is part of the books and cannot be edited.</> : <><TriangleAlert aria-hidden="true" size={14} /> Not balanced</>}
            </p>
          </TableCard>
        </>
      )}
    </div>
  )
}
