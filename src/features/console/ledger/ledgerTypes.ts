export interface Line { accountName: string | null; accountNumber: string | null; accountType: string | null; entryType: 'DEBIT' | 'CREDIT'; amount: number | string }
export interface Entry { reference: string; type: string; description: string; postedBy: string | null; postedAt: string; total: number | string; lines: Line[] }

/** The holder's name without the wallet kind. "Mshamu Mosha — Float" becomes "Mshamu Mosha", because the account type column already says Agent float. */
export const holderName = (name: string | null) => (name ? name.split(' — ')[0] : '—')

export const typeLabel = (t: string) => t.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
