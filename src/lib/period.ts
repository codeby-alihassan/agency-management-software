import { endOfMonth, endOfYear, format, startOfMonth, startOfYear, subMonths } from 'date-fns'

export type PeriodKey = 'month' | 'last_month' | 'quarter' | 'year' | 'fy' | 'all'

export const periodOptions: { value: PeriodKey; label: string }[] = [
  { value: 'month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'quarter', label: '3 months' },
  { value: 'fy', label: 'This financial year' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
]

const f = (d: Date) => format(d, 'yyyy-MM-dd')

/** fyStart is the month number (1-12) the financial year begins. */
export function periodRange(key: PeriodKey, fyStart = 7, now = new Date()): { from?: string; to?: string; label: string } {
  switch (key) {
    case 'month':
      return { from: f(startOfMonth(now)), to: f(endOfMonth(now)), label: format(now, 'MMMM yyyy') }
    case 'last_month': {
      const d = subMonths(now, 1)
      return { from: f(startOfMonth(d)), to: f(endOfMonth(d)), label: format(d, 'MMMM yyyy') }
    }
    case 'quarter':
      return { from: f(startOfMonth(subMonths(now, 2))), to: f(endOfMonth(now)), label: 'Last 3 months' }
    case 'year':
      return { from: f(startOfYear(now)), to: f(endOfYear(now)), label: format(now, 'yyyy') }
    case 'fy': {
      const y = now.getMonth() + 1 >= fyStart ? now.getFullYear() : now.getFullYear() - 1
      const start = new Date(y, fyStart - 1, 1)
      const end = new Date(y + 1, fyStart - 1, 0)
      return { from: f(start), to: f(end), label: fyStart === 1 ? `${y}` : `FY ${y}-${String(y + 1).slice(2)}` }
    }
    case 'all':
      return { label: 'All time' }
  }
}
