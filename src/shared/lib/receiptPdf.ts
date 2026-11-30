import { formatDateTime } from './dates'
import { formatTzs } from './money'

/** Everything a receipt shows. Built by whichever screen opens the drawer, so agent and staff receipts share one design. */
export interface ReceiptData {
  reference: string
  typeLabel: string
  status: string
  createdAt: string
  amount: number | string
  fee: number | string | null
  commission: number | string | null
  /** "Your commission" for an agent, "Agent commission" for staff. */
  commissionLabel: string
  fromName: string
  fromAccount: string
  toName: string
  toAccount: string
  /** The screen the receipt came from: "Agent portal" or "Staff console". */
  surface: string
  /** An extra row, for example the agent's business name. */
  extra?: { label: string; value: string }
  externalReference?: string | null
}

type RGB = [number, number, number]
const BRAND: RGB = [37, 99, 235]
const INK: RGB = [15, 23, 42]
const MUTED: RGB = [100, 116, 139]
const LINE: RGB = [226, 232, 240]
const SOFT: RGB = [241, 245, 249]
const STATUS: Record<string, { fill: RGB; text: RGB }> = {
  COMPLETED: { fill: [220, 252, 231], text: [21, 128, 61] },
  SUCCESS: { fill: [220, 252, 231], text: [21, 128, 61] },
  PENDING: { fill: [254, 243, 199], text: [180, 83, 9] },
  FAILED: { fill: [254, 226, 226], text: [185, 28, 28] },
}

/** A bank-style PDF receipt: letterhead with the WalletPesa mark, the amount, who paid whom, and the money split. */
export async function downloadReceiptPdf(t: ReceiptData): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 16
  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2])
  const text = (c: RGB) => doc.setTextColor(c[0], c[1], c[2])
  const stroke = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2])
  const money = (v: number | string | null) => `TZS ${formatTzs(v ?? 0, { symbol: false })}`

  // ---- letterhead
  fill(BRAND); doc.rect(0, 0, W, 46, 'F')
  fill([29, 78, 216]); doc.rect(0, 40, W, 6, 'F')
  fill([255, 255, 255]); doc.roundedRect(M, 12, 17, 17, 4, 4, 'F')
  text(BRAND); doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.text('W', M + 8.5, 24, { align: 'center' })
  text([255, 255, 255]); doc.setFontSize(21); doc.text('WalletPesa', M + 23, 21)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); text([191, 219, 254]); doc.text(`${t.surface}  |  Transaction receipt`, M + 23, 27.5)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); text([255, 255, 255]); doc.text('RECEIPT', W - M, 19, { align: 'right' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); text([191, 219, 254]); doc.text(t.reference, W - M, 25, { align: 'right' })
  doc.text(formatDateTime(t.createdAt), W - M, 30, { align: 'right' })

  // ---- amount
  let y = 62
  text(MUTED); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(t.typeLabel.toUpperCase(), M, y)
  text(INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(30); doc.text(money(t.amount), M, y + 13)
  const st = STATUS[t.status] ?? { fill: SOFT, text: MUTED }
  doc.setFontSize(8.5); const pw = doc.getTextWidth(t.status) + 9
  fill(st.fill); doc.roundedRect(W - M - pw, y + 3, pw, 8, 4, 4, 'F')
  text(st.text); doc.text(t.status, W - M - pw / 2, y + 8.3, { align: 'center' })

  // ---- from / to
  y += 26
  const colW = (W - 2 * M - 10) / 2
  const party = (x: number, caption: string, name: string, account: string) => {
    fill(SOFT); stroke(LINE); doc.roundedRect(x, y, colW, 27, 3, 3, 'FD')
    text(MUTED); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.text(caption, x + 5, y + 7)
    text(INK); doc.setFontSize(11.5); doc.text(doc.splitTextToSize(name || '-', colW - 10)[0], x + 5, y + 15)
    text(MUTED); doc.setFont('courier', 'normal'); doc.setFontSize(9.5); doc.text(account || '-', x + 5, y + 21.5)
  }
  party(M, 'FROM', t.fromName, t.fromAccount)
  party(M + colW + 10, 'TO', t.toName, t.toAccount)
  fill(BRAND); doc.circle(W / 2, y + 13.5, 4.2, 'F')
  stroke([255, 255, 255]); doc.setLineWidth(0.6); doc.line(W / 2 - 1.8, y + 13.5, W / 2 + 1.6, y + 13.5); doc.line(W / 2 + 0.4, y + 11.9, W / 2 + 2, y + 13.5); doc.line(W / 2 + 0.4, y + 15.1, W / 2 + 2, y + 13.5)
  doc.setLineWidth(0.2)

  // ---- details
  y += 40
  text(INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Transaction details', M, y)
  y += 4
  const rows: [string, string][] = [
    ['Reference', t.reference],
    ['Type', t.typeLabel],
    ['Date and time', formatDateTime(t.createdAt)],
    ['Status', t.status],
    ...(t.externalReference ? [['External reference', t.externalReference] as [string, string]] : []),
    ...(t.extra ? [[t.extra.label, t.extra.value] as [string, string]] : []),
  ]
  rows.forEach(([k, v], i) => {
    const ry = y + 6 + i * 9
    stroke(LINE); doc.line(M, ry + 3.2, W - M, ry + 3.2)
    text(MUTED); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.text(k, M, ry)
    text(INK); doc.setFont('helvetica', 'bold'); doc.text(v, W - M, ry, { align: 'right' })
  })
  y += 6 + rows.length * 9 + 4

  // ---- money split
  fill(SOFT); stroke(LINE); doc.roundedRect(M, y, W - 2 * M, 38, 3, 3, 'FD')
  const split: [string, string, boolean][] = [
    ['Amount', money(t.amount), false],
    ['Customer fee', money(t.fee), false],
    [t.commissionLabel, money(t.commission), true],
  ]
  split.forEach(([k, v, hi], i) => {
    const ry = y + 11 + i * 10
    text(MUTED); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text(k, M + 6, ry)
    text(hi ? [15, 118, 110] : INK); doc.setFont('helvetica', 'bold'); doc.text(v, W - M - 6, ry, { align: 'right' })
  })

  // ---- footer
  const fy = 262
  stroke(LINE); doc.line(M, fy, W - M, fy)
  text(MUTED); doc.setFont('helvetica', 'normal'); doc.setFontSize(8)
  doc.text('This receipt was generated electronically by WalletPesa and is valid without a signature.', M, fy + 6)
  doc.text('Keep the reference above if a customer or WalletPesa asks about this transaction.', M, fy + 11)
  doc.text(`Generated ${formatDateTime(new Date().toISOString())}`, M, fy + 16)
  fill([254, 243, 199]); doc.roundedRect(W - M - 52, fy + 4, 52, 8, 4, 4, 'F')
  text([146, 64, 14]); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.text('DEMO  |  SANDBOX MONEY', W - M - 26, fy + 9.1, { align: 'center' })
  fill(BRAND); doc.rect(0, 291, W, 6, 'F')
  text([255, 255, 255]); doc.setFontSize(7.5); doc.text('WalletPesa  |  Send, withdraw and keep every receipt', W / 2, 294.8, { align: 'center' })

  doc.save(`${t.reference}.pdf`)
}
