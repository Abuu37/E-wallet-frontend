import { formatDateTime } from './dates'

/** Everything a receipt shows. Built by whichever screen opens the receipt, so customer, agent and staff receipts share one design. */
export interface ReceiptData {
  reference: string
  typeLabel: string
  status: string
  createdAt: string
  amount: number | string
  fee: number | string | null
  /** Left out (null) for a customer, who earns no commission. */
  commission: number | string | null
  /** "Your commission" for an agent, "Agent commission" for staff. */
  commissionLabel: string
  fromName: string
  fromAccount: string
  toName: string
  toAccount: string
  /** The screen the receipt came from: "Customer app", "Agent portal" or "Staff console". */
  surface: string
  /** An extra row, for example the agent's business name. */
  extra?: { label: string; value: string }
  externalReference?: string | null
  /** A closing line such as "Total debited", shown in bold under the charges. */
  total?: { label: string; value: number | string }
  /** Marks the receipt as test money. */
  demo?: boolean
}

type RGB = [number, number, number]
const NAVY: RGB = [11, 31, 74]
const BRAND: RGB = [37, 99, 235]
const INK: RGB = [15, 23, 42]
const MUTED: RGB = [100, 116, 139]
const LINE: RGB = [203, 213, 225]
const SOFT: RGB = [246, 248, 251]
const STATUS: Record<string, { text: RGB; label: string }> = {
  COMPLETED: { text: [21, 128, 61], label: 'COMPLETED' },
  SUCCESS: { text: [21, 128, 61], label: 'COMPLETED' },
  PENDING: { text: [180, 83, 9], label: 'PENDING' },
  FAILED: { text: [185, 28, 28], label: 'FAILED' },
}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const SCALES: [number, string][] = [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]

function words(n: number): string {
  if (n < 20) return ONES[n]
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${words(n % 100)}` : ''}`
  for (const [size, name] of SCALES) {
    if (n >= size) return `${words(Math.floor(n / size))} ${name}${n % size ? `${n % size < 100 ? ' and ' : ' '}${words(n % size)}` : ''}`
  }
  return String(n)
}

/** "Tanzanian shillings one thousand five hundred only", the way a bank writes an amount. */
function amountInWords(value: number): string {
  const whole = Math.floor(Math.abs(value))
  const cents = Math.round((Math.abs(value) - whole) * 100)
  const text = `Tanzanian shillings ${words(whole)}${cents ? ` and ${words(cents)} cents` : ''} only`
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** jsPDF's built-in fonts only know Latin letters, so a masked number such as "0617 *** 843" keeps a plain star. */
const clean = (v: string) => v.replace(/[•·●]/g, '*').replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, '')
const tzs = (v: number | string | null | undefined) => `TZS ${Number(v ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** A corporate-bank style PDF receipt: letterhead, the amount in figures and words, a table of particulars and a declaration. */
export async function downloadReceiptPdf(t: ReceiptData): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 16
  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2])
  const text = (c: RGB) => doc.setTextColor(c[0], c[1], c[2])
  const stroke = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2])
  const font = (style: 'normal' | 'bold' | 'italic', size: number, family = 'helvetica') => { doc.setFont(family, style); doc.setFontSize(size) }
  const when = clean(formatDateTime(t.createdAt))
  const status = STATUS[t.status] ?? { text: MUTED, label: t.status }

  // ---- letterhead
  fill(NAVY); doc.rect(0, 0, W, 7, 'F')
  fill(BRAND); doc.rect(0, 7, W, 1.4, 'F')
  fill(BRAND); doc.roundedRect(M, 16, 15, 15, 3, 3, 'F')
  text([255, 255, 255]); font('bold', 16); doc.text('W', M + 7.5, 26.2, { align: 'center' })
  text(NAVY); font('bold', 19); doc.text('WalletPesa', M + 20, 24)
  text(MUTED); font('normal', 8.5); doc.text('Digital wallet and agent network', M + 20, 29.5)
  text(NAVY); font('bold', 13); doc.text('TRANSACTION RECEIPT', W - M, 22, { align: 'right' })
  text(MUTED); font('normal', 8.5)
  doc.text(`Receipt no. ${t.reference}`, W - M, 27.5, { align: 'right' })
  doc.text(`Issued ${clean(formatDateTime(new Date().toISOString()))}`, W - M, 32, { align: 'right' })
  stroke(NAVY); doc.setLineWidth(0.6); doc.line(M, 38, W - M, 38); doc.setLineWidth(0.2)

  // ---- amount
  let y = 46
  stroke(LINE); fill([255, 255, 255]); doc.roundedRect(M, y, W - 2 * M, 33, 2, 2, 'FD')
  fill(BRAND); doc.rect(M, y, 2.2, 33, 'F')
  text(MUTED); font('bold', 8); doc.text(clean(t.typeLabel).toUpperCase(), M + 8, y + 8)
  text(INK); font('bold', 25); doc.text(tzs(t.amount), M + 8, y + 19.5)
  text(MUTED); font('italic', 8.5)
  doc.text(doc.splitTextToSize(amountInWords(Number(t.amount)), W - 2 * M - 62), M + 8, y + 27)
  // a stamp for the status
  const sx = W - M - 46
  stroke(status.text); doc.setLineWidth(0.7); doc.roundedRect(sx, y + 8, 38, 15, 2, 2, 'S'); doc.setLineWidth(0.25); doc.roundedRect(sx + 1.3, y + 9.3, 35.4, 12.4, 1.4, 1.4, 'S'); doc.setLineWidth(0.2)
  text(status.text); font('bold', 11); doc.text(status.label, sx + 19, y + 17.6, { align: 'center' })

  // ---- particulars
  y += 43
  text(NAVY); font('bold', 9.5); doc.text('TRANSACTION PARTICULARS', M, y)
  y += 3.5
  fill(NAVY); doc.rect(M, y, W - 2 * M, 8, 'F')
  text([255, 255, 255]); font('bold', 8.5); doc.text('Description', M + 4, y + 5.4); doc.text('Details', W - M - 4, y + 5.4, { align: 'right' })
  y += 8

  interface Row { label: string; value: string; sub?: string; bold?: boolean; strong?: boolean }
  const rows: Row[] = [
    { label: 'Transaction reference', value: t.reference },
    { label: 'Transaction type', value: clean(t.typeLabel) },
    { label: 'Date and time', value: when },
    { label: 'Status', value: status.label },
    { label: 'From', value: clean(t.fromName || '-'), sub: clean(t.fromAccount || '') },
    { label: 'To', value: clean(t.toName || '-'), sub: clean(t.toAccount || '') },
    ...(t.externalReference ? [{ label: 'External reference', value: clean(t.externalReference) }] : []),
    ...(t.extra ? [{ label: clean(t.extra.label), value: clean(t.extra.value) }] : []),
    { label: 'Amount', value: tzs(t.amount), bold: true },
    ...(t.fee !== null ? [{ label: 'Transaction fee', value: tzs(t.fee), bold: true }] : []),
    ...(t.commission !== null ? [{ label: clean(t.commissionLabel), value: tzs(t.commission), bold: true }] : []),
    ...(t.total ? [{ label: clean(t.total.label), value: tzs(t.total.value), bold: true, strong: true }] : []),
  ]
  rows.forEach((r, i) => {
    const h = r.sub ? 13 : 9.5
    if (r.strong) fill([232, 240, 254]); else if (i % 2 === 0) fill(SOFT); else fill([255, 255, 255])
    doc.rect(M, y, W - 2 * M, h, 'F')
    stroke(LINE); doc.line(M, y + h, W - M, y + h)
    const mid = y + (r.sub ? 5.3 : h / 2 + 1.5)
    text(r.strong ? NAVY : MUTED); font(r.strong ? 'bold' : 'normal', 9.5); doc.text(r.label, M + 4, mid)
    text(r.strong ? NAVY : INK); font(r.bold || r.label === 'Status' ? 'bold' : 'normal', r.strong ? 10.5 : 9.5)
    if (r.label === 'Status') text(status.text)
    doc.text(r.value, W - M - 4, mid, { align: 'right' })
    if (r.sub) { text(MUTED); font('normal', 8.5, 'courier'); doc.text(r.sub, W - M - 4, mid + 5, { align: 'right' }) }
    y += h
  })
  stroke(NAVY); doc.setLineWidth(0.5); doc.line(M, y, W - M, y); doc.setLineWidth(0.2)

  // ---- declaration
  y += 8
  const dh = 22
  stroke(LINE); fill([255, 255, 255]); doc.roundedRect(M, y, W - 2 * M, dh, 2, 2, 'FD')
  text(NAVY); font('bold', 8.5); doc.text('DECLARATION', M + 5, y + 6.5)
  text(MUTED); font('normal', 8)
  doc.text(doc.splitTextToSize('This is a computer-generated receipt issued by WalletPesa and is valid without a signature or stamp. Please keep the receipt number above and quote it in any enquiry about this transaction.', W - 2 * M - 10), M + 5, y + 11.5)

  // ---- footer
  const fy = 270
  stroke(LINE); doc.line(M, fy, W - M, fy)
  text(MUTED); font('normal', 7.5)
  doc.text(`${clean(t.surface)}  |  Receipt ${t.reference}`, M, fy + 5)
  doc.text('Page 1 of 1', W - M, fy + 5, { align: 'right' })
  if (t.demo !== false) {
    fill([254, 243, 199]); doc.roundedRect(W / 2 - 24, fy + 1.6, 48, 6, 3, 3, 'F')
    text([146, 64, 14]); font('bold', 7); doc.text('DEMO  |  SANDBOX MONEY', W / 2, fy + 5.6, { align: 'center' })
  }
  fill(NAVY); doc.rect(0, 287, W, 10, 'F')
  fill(BRAND); doc.rect(0, 287, W, 1, 'F')
  text([255, 255, 255]); font('normal', 7.5); doc.text('WalletPesa  |  Send money, withdraw cash and keep every receipt', W / 2, 293.4, { align: 'center' })

  doc.save(`${t.reference}.pdf`)
}
