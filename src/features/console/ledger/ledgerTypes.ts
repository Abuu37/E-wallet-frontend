export interface Line { accountName: string | null; accountNumber: string | null; accountType: string | null; entryType: 'DEBIT' | 'CREDIT'; amount: number | string }
export interface Entry { reference: string; type: string; description: string; postedBy: string | null; postedAt: string; total: number | string; lines: Line[] }

export const typeLabel = (t: string) => t.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
