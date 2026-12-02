import { ArrowDown, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Banknote, Building2, CalendarDays, Coins, Copy, Download, Droplet, Hash, Landmark, Phone, Receipt, Send, Store, User, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { downloadReceiptPdf, type ReceiptData } from '../lib/receiptPdf'
import { formatDateTime } from '../lib/dates'
import { formatTzs } from '../lib/money'
import { Button } from './controls'
import { StatementButton } from './StatementButton'
import { StatusBadge } from './SidePanel'
import { toast } from './toast'

/** What the drawer shows, whichever screen it came from. */
export interface TxDrawerData {
  reference: string
  type: string
  status: string
  createdAt: string
  amount: number | string
  fee: number | string | null
  commission: number | string | null
  fromName: string
  fromAccount: string
  toName: string
  toAccount: string
  phone?: string
  externalReference?: string | null
}

type Theme = { hero: string; icon: LucideIcon; fromIcon: LucideIcon; toIcon: LucideIcon }
const THEMES: Record<string, Theme> = {
  CASH_IN: { hero: 'from-teal-600 to-teal-800', icon: ArrowDownToLine, fromIcon: Store, toIcon: User },
  CASH_OUT: { hero: 'from-indigo-600 to-indigo-800', icon: ArrowUpFromLine, fromIcon: User, toIcon: Store },
  TRANSFER: { hero: 'from-violet-600 to-violet-800', icon: Send, fromIcon: User, toIcon: User },
  SERVICE_FEE: { hero: 'from-amber-500 to-amber-700', icon: Receipt, fromIcon: User, toIcon: Building2 },
  SERVICE_COMMISSION: { hero: 'from-teal-600 to-teal-800', icon: Coins, fromIcon: Building2, toIcon: Store },
  COMPANY_PAY_IN: { hero: 'from-blue-600 to-blue-800', icon: Building2, fromIcon: Landmark, toIcon: Building2 },
  POOL_REFILL: { hero: 'from-teal-600 to-teal-800', icon: Coins, fromIcon: Building2, toIcon: Building2 },
  SWEEP: { hero: 'from-slate-700 to-slate-900', icon: Landmark, fromIcon: Building2, toIcon: Landmark },
  BANK_CHARGE: { hero: 'from-rose-600 to-rose-800', icon: Receipt, fromIcon: Building2, toIcon: Landmark },
}
/** Colour and icons by kind of transaction, so a glance tells a cash-in from a top-up from a payout. */
function themeOf(type: string): Theme {
  if (THEMES[type]) return THEMES[type]
  if (type.endsWith('TOPUP')) return { hero: 'from-blue-600 to-blue-800', icon: Droplet, fromIcon: Landmark, toIcon: Store }
  if (type.includes('WITHDRAWAL')) return { hero: 'from-slate-700 to-slate-900', icon: Send, fromIcon: Store, toIcon: Landmark }
  return { hero: 'from-blue-600 to-blue-800', icon: ArrowLeftRight, fromIcon: Landmark, toIcon: Store }
}

function Party({ caption, name, account, Icon, tone }: { caption: string; name: string; account: string; Icon: LucideIcon; tone: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon aria-hidden="true" size={20} /></span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[11px] font-bold uppercase tracking-wide text-muted">{caption}</span>
        <b className="truncate text-[15px]">{name || '—'}</b>
        <span className="font-mono text-xs text-muted">{account}</span>
      </span>
    </div>
  )
}

function Line({ icon: Icon, tone, label, value, strong }: { icon: LucideIcon; tone: string; label: string; value: ReactNode; strong?: string }) {
  return (
    <div className="flex items-center gap-3 py-2.5 text-sm">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon aria-hidden="true" size={16} /></span>
      <span className="flex-1 text-muted">{label}</span>
      <b className={`text-right ${strong ?? ''}`}>{value}</b>
    </div>
  )
}

/** The drawer header icon: coloured by the kind of transaction. */
export function TxIcon({ type }: { type: string }) {
  const th = themeOf(type)
  const Icon = th.icon
  return <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${th.hero} text-white shadow-sm`}><Icon aria-hidden="true" size={22} /></span>
}

/** The line under the drawer title: the kind of transaction as a pill, then the date. */
export function TxMeta({ typeLabel, createdAt }: { typeLabel: string; createdAt: string }) {
  return <span className="flex items-center gap-1.5 text-xs font-semibold text-muted"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{typeLabel}</span>{formatDateTime(createdAt)}</span>
}

/** The body of the transaction drawer: coloured top card, From and To cards, the money lines and the reference. */
export function TxDrawerBody({ tx, typeLabel, commissionLabel }: { tx: TxDrawerData; typeLabel: string; commissionLabel: string }) {
  const th = themeOf(tx.type)
  const HeroIcon = th.icon
  return (
    <div className="flex flex-col gap-4">
      <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${th.hero} p-5 text-white`}>
        <HeroIcon aria-hidden="true" size={96} className="absolute -right-4 -top-3 text-white/10" />
        <div className="relative flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20"><HeroIcon aria-hidden="true" size={18} /></span>
            <span className="text-sm font-semibold text-white/90">{typeLabel}</span>
            <span className="ml-auto"><StatusBadge status={tx.status} /></span>
          </div>
          <b className="text-[32px] font-extrabold leading-none tracking-tight">{formatTzs(tx.amount, { symbol: false })} <span className="text-base font-semibold text-white/80">TZS</span></b>
          <span className="flex items-center gap-1.5 text-[13px] text-white/80"><CalendarDays aria-hidden="true" size={14} />{formatDateTime(tx.createdAt)}</span>
        </div>
      </div>

      <div className="flex flex-col items-stretch">
        <Party caption="From" name={tx.fromName} account={tx.fromAccount} Icon={th.fromIcon} tone="bg-blue-50 text-brand" />
        <span className="z-10 -my-2 flex justify-center"><span className="flex h-7 w-7 items-center justify-center rounded-full border border-line bg-white text-brand shadow-sm"><ArrowDown aria-hidden="true" size={14} /></span></span>
        <Party caption="To" name={tx.toName} account={tx.toAccount} Icon={th.toIcon} tone="bg-teal-50 text-teal-700" />
      </div>

      <div className="rounded-2xl border border-line bg-white px-4 py-1.5">
        <Line icon={Banknote} tone="bg-blue-50 text-brand" label="Amount" value={formatTzs(tx.amount)} />
        <div className="border-t border-line"><Line icon={Receipt} tone="bg-amber-50 text-amber-700" label="Customer fee" value={formatTzs(tx.fee ?? 0)} /></div>
        <div className="border-t border-line"><Line icon={Coins} tone="bg-teal-50 text-teal-700" label={commissionLabel} value={formatTzs(tx.commission ?? 0)} strong="text-teal-700" /></div>
      </div>

      <div className="rounded-2xl bg-surface px-4 py-1.5">
        <Line icon={Hash} tone="bg-white text-slate-600" label="Reference" value={<span className="font-mono text-xs">{tx.reference}</span>} />
        {tx.externalReference && <div className="border-t border-line"><Line icon={Hash} tone="bg-white text-slate-600" label="External reference" value={<span className="font-mono text-xs">{tx.externalReference}</span>} /></div>}
        {tx.phone && <div className="border-t border-line"><Line icon={Phone} tone="bg-white text-slate-600" label="Phone" value={tx.phone} /></div>}
      </div>
    </div>
  )
}

/** Copy reference, Receipt (PDF) and Statement (PDF), the footer of the transaction drawer. */
export function TxDrawerFooter({ reference, receipt, surface }: { reference: string; receipt: () => Promise<ReceiptData>; surface: string }) {
  const [saving, setSaving] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(reference); toast.success('Reference copied', { description: reference }) } catch { toast.error('Could not copy', { description: 'Select it and copy by hand.' }) }
  }
  async function download() {
    setSaving(true)
    try {
      await downloadReceiptPdf(await receipt())
      toast.success('Receipt saved', { description: `${reference}.pdf` })
    } catch { toast.error('Could not create the receipt', { description: 'Please try again.' }) } finally { setSaving(false) }
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => void copy()}><Copy aria-hidden="true" size={16} /> Copy reference</Button>
      <Button loading={saving} onClick={() => void download()}><Download aria-hidden="true" size={16} /> Receipt</Button>
      <StatementButton reference={reference} surface={surface} />
    </div>
  )
}
