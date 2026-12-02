import { formatDateTime } from './dates'
import { formatTzs } from './money'

/** The answer of GET /transactions/{reference}/statement. */
export interface TransactionStatement {
  reference: string
  type: string
  status: string
  date: string
  currency: string
  from: { name: string; accountNumber: string }
  to: { name: string; accountNumber: string }
  amount: number | string
  fee: number | string | null
  commission: number | string | null
  externalReference: string | null
  direction: 'IN' | 'OUT' | null
  ledger: { journalReference: string; accountName: string | null; accountNumber: string | null; entryType: 'DEBIT' | 'CREDIT'; amount: number | string }[]
  generatedAt: string
}

type RGB = [number, number, number]
const BRAND: RGB = [37, 99, 235]
const INK: RGB = [15, 23, 42]
const MUTED: RGB = [100, 116, 139]
const LINE: RGB = [226, 232, 240]
const SOFT: RGB = [241, 245, 249]

const label = (t: string) => t.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())

/** A bank-style statement of one transaction: the parties, the charges and the ledger lines it posted. */
export async function downloadTransactionStatementPdf(s: TransactionStatement, surface: string): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 16
  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2])
  const text = (c: RGB) => doc.setTextColor(c[0], c[1], c[2])
  const stroke = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2])
  const money = (v: number | string | null) => `${s.currency} ${formatTzs(v ?? 0, { symbol: false })}`

  // ---- letterhead
  fill(BRAND); doc.rect(0, 0, W, 46, 'F')
  fill([29, 78, 216]); doc.rect(0, 40, W, 6, 'F')
  fill([255, 255, 255]); doc.roundedRect(M, 12, 17, 17, 4, 4, 'F')
  text(BRAND); doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.text('W', M + 8.5, 24, { align: 'center' })
  text([255, 255, 255]); doc.setFontSize(21); doc.text('WalletPesa', M + 23, 21)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); text([191, 219, 254]); doc.text(`${surface}  |  Transaction statement`, M + 23, 27.5)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); text([255, 255, 255]); doc.text('STATEMENT', W - M, 19, { align: 'right' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); text([191, 219, 254]); doc.text(s.reference, W - M, 25, { align: 'right' })
  doc.text(formatDateTime(s.date), W - M, 30, { align: 'right' })

  // ---- amount
  let y = 62
  text(MUTED); doc.setFontSize(9); doc.text(label(s.type).toUpperCase(), M, y)
  text(INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(30); doc.text(money(s.amount), M, y + 13)
  doc.setFontSize(9); text(MUTED); doc.setFont('helvetica', 'normal')
  doc.text(`${s.status}${s.direction ? `  |  Money ${s.direction === 'IN' ? 'in' : 'out'}` : ''}`, W - M, y + 13, { align: 'right' })

  // ---- from / to
  y += 26
  const colW = (W - 2 * M - 10) / 2
  const party = (x: number, caption: string, p: { name: string; accountNumber: string }) => {
    fill(SOFT); stroke(LINE); doc.roundedRect(x, y, colW, 27, 3, 3, 'FD')
    text(MUTED); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.text(caption, x + 5, y + 7)
    text(INK); doc.setFontSize(11.5); doc.text(doc.splitTextToSize(p.name || '-', colW - 10)[0], x + 5, y + 15)
    text(MUTED); doc.setFont('courier', 'normal'); doc.setFontSize(9.5); doc.text(p.accountNumber || '-', x + 5, y + 21.5)
  }
  party(M, 'FROM', s.from)
  party(M + colW + 10, 'TO', s.to)

  // ---- details and charges
  y += 40
  text(INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Summary', M, y)
  const rows: [string, string][] = [
    ['Reference', s.reference], ['Type', label(s.type)], ['Date and time', formatDateTime(s.date)], ['Status', s.status],
    ...(s.externalReference ? [['External reference', s.externalReference] as [string, string]] : []),
    ['Amount', money(s.amount)], ['Fee', money(s.fee)], ['Commission', money(s.commission)],
  ]
  rows.forEach(([k, v], i) => {
    const ry = y + 10 + i * 7.5
    stroke(LINE); doc.line(M, ry + 3, W - M, ry + 3)
    text(MUTED); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.text(k, M, ry)
    text(INK); doc.setFont('helvetica', 'bold'); doc.text(v, W - M, ry, { align: 'right' })
  })
  y += 10 + rows.length * 7.5 + 6

  // ---- ledger lines
  text(INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Ledger entries', M, y)
  y += 5
  if (s.ledger.length === 0) {
    text(MUTED); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.text('No ledger entries could be matched to this transaction.', M, y + 6)
  } else {
    fill(SOFT); doc.rect(M, y, W - 2 * M, 8, 'F')
    text(MUTED); doc.setFont('helvetica', 'bold'); doc.setFontSize(8)
    doc.text('ACCOUNT', M + 3, y + 5.3); doc.text('ENTRY', 112, y + 5.3); doc.text('DEBIT', 150, y + 5.3, { align: 'right' }); doc.text('CREDIT', W - M - 3, y + 5.3, { align: 'right' })
    s.ledger.forEach((l, i) => {
      const ry = y + 14 + i * 9
      stroke(LINE); doc.line(M, ry + 4.5, W - M, ry + 4.5)
      text(INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.text(doc.splitTextToSize(l.accountName ?? '-', 88)[0], M + 3, ry)
      text(MUTED); doc.setFont('courier', 'normal'); doc.setFontSize(8); doc.text(l.accountNumber ?? '', M + 3, ry + 3.6)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(l.entryType === 'DEBIT' ? 'Debit' : 'Credit', 112, ry)
      text(INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5)
      if (l.entryType === 'DEBIT') doc.text(formatTzs(l.amount, { symbol: false }), 150, ry, { align: 'right' })
      else doc.text(formatTzs(l.amount, { symbol: false }), W - M - 3, ry, { align: 'right' })
    })
    y += 14 + s.ledger.length * 9
    text(MUTED); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(`Ledger reference ${s.ledger[0].journalReference}. Debits equal credits.`, M, y + 2)
  }

  // ---- footer
  const fy = 268
  stroke(LINE); doc.line(M, fy, W - M, fy)
  text(MUTED); doc.setFont('helvetica', 'normal'); doc.setFontSize(8)
  doc.text('This statement was generated electronically by WalletPesa and is valid without a signature.', M, fy + 6)
  doc.text(`Generated ${formatDateTime(s.generatedAt)}`, M, fy + 11)
  fill(BRAND); doc.rect(0, 291, W, 6, 'F')
  text([255, 255, 255]); doc.setFontSize(7.5); doc.text('WalletPesa  |  Send, withdraw and keep every statement', W / 2, 294.8, { align: 'center' })

  doc.save(`${s.reference}-statement.pdf`)
}
