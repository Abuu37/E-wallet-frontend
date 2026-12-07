import { ArrowDownLeft, ArrowDownToLine, ArrowUpFromLine, ArrowUpRight, Banknote, CalendarDays, Copy, Download, Hash, KeyRound, Landmark, Receipt as ReceiptIcon, Search, Send, Share2, Tag, Wallet as WalletIcon, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useApi } from '../../shared/api/useApi'
import { dayInDar, formatDate, formatDateTime, formatTime, lastDays } from '../../shared/lib/dates'
import { formatTzs } from '../../shared/lib/money'
import { Button, EmptyState, ErrorState, LoadingState } from '../../shared/ui/controls'
import { Modal } from '../../shared/ui/Modal'
import { Avatar } from '../../shared/ui/console'
import { DetailCard, DetailRow, StatusBadge } from '../../shared/ui/SidePanel'
import { MyStatementButton } from '../../shared/ui/MyStatementButton'
import { StatementButton } from '../../shared/ui/StatementButton'
import { toast } from '../../shared/ui/toast'
import { downloadReceiptPdf } from '../../shared/lib/receiptPdf'
import { typeLabel, type MyTransaction, type MyTransactionList, type Profile, type Receipt, type Wallet } from './types'

const SIZE = 15
const TYPES: [string, string][] = [['', 'All types'], ['TRANSFER', 'Money sent and received'], ['CASH_IN', 'Cash-in at agent'], ['CASH_OUT', 'Withdrawals at agents'], ['BANK_TOPUP', 'Added from my bank'], ['BANK_WITHDRAWAL', 'Withdrawals to my bank']]

/** The icon and colour of a row: money in is teal, money out is blue, and the icon says what kind it was. */
function kindOf(t: { type: string; direction?: string | null }): { Icon: LucideIcon; tone: string } {
  const incoming = t.direction === 'IN'
  const Icon = t.type === 'TRANSFER' ? (incoming ? ArrowDownLeft : Send) : t.type === 'CASH_IN' ? ArrowDownToLine : t.type === 'CASH_OUT' ? ArrowUpFromLine : t.type.startsWith('BANK_') ? Landmark : incoming ? ArrowDownLeft : ArrowUpRight
  return { Icon, tone: incoming ? 'bg-teal-50 text-teal-700' : 'bg-blue-50 text-brand' }
}

/** Rows of one day under a heading: Today, Yesterday, then the date. */
function byDay(items: MyTransaction[]): { label: string; rows: MyTransaction[] }[] {
  const [yesterday, today] = lastDays(2)
  const groups: { key: string; label: string; rows: MyTransaction[] }[] = []
  for (const t of items) {
    const key = dayInDar(t.createdAt)
    let g = groups[groups.length - 1]
    if (!g || g.key !== key) { g = { key, label: key === today ? 'Today' : key === yesterday ? 'Yesterday' : formatDate(t.createdAt), rows: [] }; groups.push(g) }
    g.rows.push(t)
  }
  return groups
}

/** Transactions (W23) with filters, search and paging, and the receipt (W24). */
export default function TransactionsPage() {
  const [params, setParams] = useSearchParams()
  const [type, setType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const open = params.get('ref')

  const list = useApi<MyTransactionList>((signal) => api('/transactions/me', { query: { type, from, to, q: q.trim(), page, size: SIZE }, signal }), [type, from, to, q, page])
  const receipt = useApi<Receipt | null>((signal) => (open ? api(`/transactions/${open}`, { signal }) : Promise.resolve(null)), [open])

  const profile = useApi<Profile>((signal) => api('/customers/profile', { signal }), [])
  const wallet = useApi<Wallet>((signal) => api('/wallets/me', { signal }), [])

  const filtering = Boolean(type || from || to || q)
  const total = list.data?.totalElements ?? 0
  const pages = Math.max(1, Math.ceil(total / SIZE))
  const setFilter = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(0) }
  const r = receipt.data
  const incoming = r?.direction === 'IN'
  const mine = wallet.data?.accountNumber

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); toast.success('Reference copied', { description: text }) } catch { toast.error('Could not copy', { description: 'Select it and copy by hand.' }) }
  }

  function receiptLines(rc: Receipt): string[] {
    return [
      'WalletPesa receipt', '', `Reference: ${rc.reference}`, `Date: ${formatDateTime(rc.createdAt)}`, `Type: ${typeLabel({ type: rc.type, direction: rc.direction ?? 'OUT' })}`, ...(rc.type.startsWith('BANK_') ? ['Demo: Plaid Sandbox'] : []),
      `${rc.direction === 'IN' ? 'From' : 'To'}: ${rc.counterpartyName ?? ''} ${rc.counterpartyPhone ?? ''}`.trim(),
      `Amount: TZS ${formatTzs(rc.amount, { symbol: false })}`, `Fee: TZS ${formatTzs(rc.fee, { symbol: false })}`, `Status: ${rc.status}`,
      ...(rc.matchCode ? [`Withdrawal code: ${rc.matchCode}`] : []),
    ]
  }

  /** The phone's share sheet when there is one, otherwise the receipt text is copied. */
  async function share(rc: Receipt) {
    const text = receiptLines(rc).join('\n')
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'WalletPesa receipt', text }) } catch { /* the person closed the share sheet */ }
      return
    }
    try { await navigator.clipboard.writeText(text); toast.success('Receipt copied', { description: 'Paste it into a message to share it.' }) } catch { toast.error('Could not share', { description: 'Use Download instead.' }) }
  }

  /** The bank-style PDF: it names you on one side and the other person on the other. */
  async function download(rc: Receipt) {
    const me = profile.data?.fullName ?? 'You'
    const label = typeLabel({ type: rc.type, direction: rc.direction ?? 'OUT' })
    const other = [rc.counterpartyName ?? '', rc.counterpartyPhone ?? ''].filter(Boolean).join(' ')
    const out = rc.direction !== 'IN'
    try {
      await downloadReceiptPdf({
        reference: rc.reference, typeLabel: label, status: rc.status, createdAt: rc.createdAt, amount: rc.amount, fee: out ? rc.fee : null, commission: null, commissionLabel: '',
        fromName: out ? me : other, fromAccount: out ? (mine ?? rc.fromAccountNumber) : rc.fromAccountNumber, toName: out ? other : me, toAccount: out ? rc.toAccountNumber : (mine ?? rc.toAccountNumber),
        surface: 'Customer app', externalReference: rc.matchCode ? `Withdrawal code ${rc.matchCode}` : null,
        total: out ? { label: 'Total from your wallet', value: Number(rc.amount) + Number(rc.fee) } : undefined,
      })
      toast.success('Receipt saved', { description: `${rc.reference}.pdf` })
    } catch { toast.error('Could not create the receipt', { description: 'Please try again.' }) }
  }

  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-[26px] font-extrabold tracking-tight">Transactions</h1><p className="text-sm text-muted">{total} {total === 1 ? 'transaction' : 'transactions'}</p></div>
        <MyStatementButton from={from} to={to} surface="Customer app" /></div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1.4fr_1fr_1fr_auto]">
        <label className="relative"><span className="sr-only">Search</span><Search aria-hidden="true" size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setFilter(setQ)(e.target.value)} placeholder="Search reference or name" className="h-11 w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200" /></label>
        <label><span className="sr-only">Type</span><select value={type} onChange={(e) => setFilter(setType)(e.target.value)} className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold">{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label><span className="sr-only">From date</span><input type="date" value={from} max={to || undefined} onChange={(e) => setFilter(setFrom)(e.target.value)} className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm" /></label>
        <label><span className="sr-only">To date</span><input type="date" value={to} min={from || undefined} onChange={(e) => setFilter(setTo)(e.target.value)} className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm" /></label>
        <Button variant="ghost" disabled={!filtering} onClick={() => { setType(''); setFrom(''); setTo(''); setQ(''); setPage(0) }}>Clear</Button>
      </div>

      <section className="rounded-[22px] border border-line bg-white p-2 sm:p-4">
        {list.loading && !list.data ? <LoadingState /> : list.error && !list.data ? <ErrorState error={list.error} onRetry={list.reload} />
          : (list.data?.items.length ?? 0) === 0 ? <EmptyState title={filtering ? 'Nothing matches these filters' : 'No transactions yet'} description={filtering ? 'Try other dates or clear the filters.' : 'Cash in at an agent or send money to get started.'} />
            : (
              <div className="flex flex-col gap-1">
                {byDay(list.data!.items).map((g) => (
                  <section key={g.label} aria-label={g.label}>
                    <h2 className="px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-wider text-muted">{g.label}</h2>
                    <ul>
                      {g.rows.map((t) => {
                        const { Icon, tone } = kindOf(t)
                        return (
                          <li key={t.referenceNo} className="border-t border-slate-100 first:border-0">
                            <button type="button" onClick={() => setParams({ ref: t.referenceNo })} className="flex w-full items-center gap-3.5 rounded-xl px-3 py-3 text-left transition-colors hover:bg-blue-50/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200">
                              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon aria-hidden="true" size={19} /></span>
                              <span className="flex min-w-0 flex-1 flex-col"><b className="truncate text-[15px]">{typeLabel(t)}{t.counterpartyName ? ` · ${t.counterpartyName}` : ''}</b>
                                <span className="text-[13px] text-slate-600">{formatTime(t.createdAt)} · <span className="font-mono text-xs">{t.referenceNo}</span></span></span>
                              <span className="flex flex-col items-end gap-1"><b className={`text-base ${t.direction === 'IN' ? 'text-teal-700' : 'text-ink'}`}>{t.direction === 'IN' ? '+' : '−'}{formatTzs(t.amount, { symbol: false })}</b><StatusBadge status={t.status} label={t.status.charAt(0) + t.status.slice(1).toLowerCase()} /></span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
        {total > SIZE && (
          <div className="flex items-center justify-between border-t border-slate-100 px-3 pt-3 text-sm">
            <span className="text-muted">Page {page + 1} of {pages}</span>
            <div className="flex gap-2"><Button variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button><Button variant="secondary" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button></div>
          </div>
        )}
      </section>

      <Modal open={Boolean(open)} icon={ReceiptIcon} radius="small" width={500} title={r ? typeLabel({ type: r.type, direction: r.direction ?? 'OUT' }) : 'Receipt'} subtitle={r?.reference} onClose={() => setParams({})}
        footer={r ? <>
          <Button variant="secondary" onClick={() => void copy(r.reference)}><Copy aria-hidden="true" size={16} /> Copy reference</Button>
          <StatementButton reference={r.reference} surface="Customer app" ownAccount={mine} />
          <Button variant="secondary" onClick={() => void share(r)}><Share2 aria-hidden="true" size={16} /> Share</Button>
          <Button onClick={() => void download(r)}><Download aria-hidden="true" size={16} /> Download PDF</Button>
        </> : undefined}>
        {receipt.loading && !r ? <LoadingState /> : receipt.error && !r ? <ErrorState error={receipt.error} onRetry={receipt.reload} /> : r && (() => {
          const me = profile.data?.fullName ?? 'You'
          const them = r.counterpartyName ?? 'Other party'
          const parties: { caption: string; name: string; account: string; you: boolean }[] = incoming
            ? [{ caption: 'From', name: them, account: r.fromAccountNumber, you: false }, { caption: 'To', name: me, account: mine ?? r.toAccountNumber, you: true }]
            : [{ caption: 'From', name: me, account: mine ?? r.fromAccountNumber, you: true }, { caption: 'To', name: them, account: r.toAccountNumber, you: false }]
          const total = Number(r.amount) + Number(r.fee)
          return (
            <div className="pb-2">
              <div className="mb-4 flex flex-col items-center gap-2 rounded-2xl border border-line bg-white px-5 py-6 text-center">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${incoming ? 'bg-teal-50 text-teal-700' : 'bg-blue-50 text-brand'}`}>{incoming ? <ArrowDownLeft aria-hidden="true" size={22} /> : <ArrowUpRight aria-hidden="true" size={22} />}</span>
                <b className={`text-[32px] font-extrabold leading-none tracking-tight ${incoming ? 'text-teal-700' : 'text-ink'}`}>{incoming ? '+' : '−'}{formatTzs(r.amount, { symbol: false })} <span className="text-base font-semibold text-muted">TZS</span></b>
                <div className="flex flex-wrap items-center justify-center gap-2 text-[13px] text-muted">
                  <StatusBadge status={r.status} label={r.status.charAt(0) + r.status.slice(1).toLowerCase()} />
                  <span className="flex items-center gap-1.5"><CalendarDays aria-hidden="true" size={13} />{formatDateTime(r.createdAt)}</span>
                </div>
              </div>

              <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {parties.map((p) => (
                  <div key={p.caption} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3">
                    <Avatar name={p.name} size={40} />
                    <span className="flex min-w-0 flex-col"><span className="text-[11px] font-bold uppercase tracking-wider text-muted">{p.caption}{p.you ? ' · you' : ''}</span>
                      <b className="truncate text-sm">{p.name}</b>
                      <span className="font-mono text-xs text-slate-600">{p.account}</span></span>
                  </div>
                ))}
              </div>

              <DetailCard title="Details" icon={ReceiptIcon}>
                <DetailRow icon={Tag} label="Type">{typeLabel({ type: r.type, direction: r.direction ?? 'OUT' })}</DetailRow>
                {!incoming && <DetailRow icon={Banknote} label="Amount">{formatTzs(r.amount, { symbol: false })} TZS</DetailRow>}
                {!incoming && <DetailRow icon={ReceiptIcon} label="Fee">{formatTzs(r.fee, { symbol: false })} TZS</DetailRow>}
                {!incoming && <DetailRow icon={WalletIcon} label="Total from your wallet"><b>{formatTzs(total, { symbol: false })} TZS</b></DetailRow>}
                <DetailRow icon={Hash} label="Reference"><span className="font-mono text-xs">{r.reference}</span></DetailRow>
                {r.matchCode && <DetailRow icon={KeyRound} label="Withdrawal code"><span className="font-mono text-base tracking-widest">{r.matchCode}</span></DetailRow>}
              </DetailCard>
              {r.type.startsWith('BANK_') && <p className="rounded-xl bg-amber-50 px-3 py-2 text-center text-xs font-bold text-amber-800">Demo: Plaid Sandbox</p>}
            </div>
          )
        })()}
      </Modal>
    </div>
  )
}
