import { formatDateTime } from './dates'
import { formatTzs } from './money'

/** The answer of GET /statements/accounts/{accountNumber}. Lines come newest first. */
export interface AccountStatement {
  wallet: string
  walletName: string
  accountNumber: string
  currency: string
  openingBalance: number | string
  totalIn: number | string
  totalOut: number | string
  closingBalance: number | string
  lines: { date: string; reference: string; type: string; description: string; moneyIn: number | string; moneyOut: number | string; balance: number | string }[]
}

type RGB = [number, number, number]
const BRAND: RGB = [37, 99, 235]
const INK: RGB = [15, 23, 42]
const MUTED: RGB = [100, 116, 139]
const LINE: RGB = [226, 232, 240]
const SOFT: RGB = [241, 245, 249]

/** A bank-style account statement: letterhead, the period, opening and closing balance, then every movement oldest first with a running balance. */
export async function downloadAccountStatementPdf(s: AccountStatement, period: { from: string; to: string }, surface: string): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 14
  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2])
  const text = (c: RGB) => doc.setTextColor(c[0], c[1], c[2])
  const stroke = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2])
  const num = (v: number | string) => formatTzs(v, { symbol: false })
  const span = period.from || period.to ? `${period.from || 'the start'} to ${period.to || 'today'}` : 'All time'
  const now = formatDateTime(new Date().toISOString())

  const letterhead = () => {
    fill(BRAND); doc.rect(0, 0, W, 34, 'F')
    fill([255, 255, 255]); doc.roundedRect(M, 8, 14, 14, 3.5, 3.5, 'F')
    text(BRAND); doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text('W', M + 7, 18, { align: 'center' })
    text([255, 255, 255]); doc.setFontSize(18); doc.text('WalletPesa', M + 19, 16.5)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); text([191, 219, 254]); doc.text(`${surface}  |  Account statement`, M + 19, 22.5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); text([255, 255, 255]); doc.text('STATEMENT', W - M, 15, { align: 'right' })
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); text([191, 219, 254]); doc.text(span, W - M, 21, { align: 'right' })
  }
  const footer = (page: number, pages: number) => {
    stroke(LINE); doc.line(M, 280, W - M, 280)
    text(MUTED); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5)
    doc.text('Generated electronically by WalletPesa. Valid without a signature. Demo / sandbox money.', M, 285)
    doc.text(`Generated ${now}   |   Page ${page} of ${pages}`, W - M, 285, { align: 'right' })
  }

  // ---- first page: account and balances
  letterhead()
  let y = 46
  text(MUTED); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.text('ACCOUNT', M, y)
  text(INK); doc.setFontSize(15); doc.text(s.walletName || '-', M, y + 7)
  text(MUTED); doc.setFont('courier', 'normal'); doc.setFontSize(10); doc.text(`${s.accountNumber}   ${s.currency}`, M, y + 13)

  y += 20
  const boxW = (W - 2 * M - 12) / 4
  const boxes: [string, string, RGB][] = [['OPENING BALANCE', num(s.openingBalance), INK], ['MONEY IN', `+ ${num(s.totalIn)}`, [15, 118, 110]], ['MONEY OUT', `- ${num(s.totalOut)}`, [190, 18, 60]], ['CLOSING BALANCE', num(s.closingBalance), INK]]
  boxes.forEach(([k, v, c], i) => {
    const x = M + i * (boxW + 4)
    fill(SOFT); stroke(LINE); doc.roundedRect(x, y, boxW, 19, 2.5, 2.5, 'FD')
    text(MUTED); doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); doc.text(k, x + 4, y + 6.5)
    text(c); doc.setFontSize(10.5); doc.text(v, x + 4, y + 14)
  })

  // ---- table
  y += 28
  const COLS = { date: M + 2, desc: M + 36, inn: 150, out: 171, bal: W - M - 2 }
  const header = () => {
    fill(SOFT); doc.rect(M, y, W - 2 * M, 8, 'F')
    text(MUTED); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5)
    doc.text('DATE', COLS.date, y + 5.3); doc.text('DESCRIPTION', COLS.desc, y + 5.3)
    doc.text('IN', COLS.inn, y + 5.3, { align: 'right' }); doc.text('OUT', COLS.out, y + 5.3, { align: 'right' }); doc.text('BALANCE', COLS.bal, y + 5.3, { align: 'right' })
    y += 8
  }
  header()
  const rows = [...s.lines].reverse()
  if (rows.length === 0) {
    text(MUTED); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.text('No movements in this period.', M + 2, y + 9)
  }
  const ROW = 10.5
  for (const l of rows) {
    if (y + ROW > 274) { doc.addPage(); letterhead(); y = 44; header() }
    stroke(LINE); doc.line(M, y + ROW, W - M, y + ROW)
    text(INK); doc.setFont('helvetica', 'normal'); doc.setFontSize(8)
    doc.text(formatDateTime(l.date).split(' ').slice(0, 3).join(' '), COLS.date, y + 4.3)
    text(MUTED); doc.setFontSize(7); doc.text(formatDateTime(l.date).split(' ').slice(3).join(' '), COLS.date, y + 8.2)
    text(INK); doc.setFontSize(8.2); doc.text(doc.splitTextToSize(l.description || l.type, 78)[0], COLS.desc, y + 4.3)
    text(MUTED); doc.setFont('courier', 'normal'); doc.setFontSize(6.6); doc.text(l.reference, COLS.desc, y + 8.2)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.4)
    if (Number(l.moneyIn) > 0) { text([15, 118, 110]); doc.text(num(l.moneyIn), COLS.inn, y + 5.2, { align: 'right' }) }
    if (Number(l.moneyOut) > 0) { text([190, 18, 60]); doc.text(num(l.moneyOut), COLS.out, y + 5.2, { align: 'right' }) }
    text(INK); doc.text(num(l.balance), COLS.bal, y + 5.2, { align: 'right' })
    y += ROW
  }

  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) { doc.setPage(p); footer(p, pages) }
  doc.save(`statement-${s.accountNumber}.pdf`)
}
