import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday, parseISO, differenceInCalendarDays } from 'date-fns'

const d = (v: string | Date) => (typeof v === 'string' ? parseISO(v) : v)

export const today = () => format(new Date(), 'yyyy-MM-dd')
export const iso = (v: Date) => format(v, 'yyyy-MM-dd')

export function day(v: string | Date | null | undefined) {
  if (!v) return ''
  const x = d(v)
  if (isToday(x)) return 'Today'
  if (isYesterday(x)) return 'Yesterday'
  if (isTomorrow(x)) return 'Tomorrow'
  return format(x, x.getFullYear() === new Date().getFullYear() ? 'd MMM' : 'd MMM yyyy')
}

export function dayLong(v: string | Date | null | undefined) {
  if (!v) return ''
  return format(d(v), 'EEEE, d MMMM yyyy')
}

export function dateTime(v: string | Date | null | undefined) {
  if (!v) return ''
  const x = d(v)
  return `${day(x)}, ${format(x, 'h:mm a')}`
}

export function time(v: string | Date | null | undefined) {
  if (!v) return ''
  return format(d(v), 'h:mm a')
}

export function ago(v: string | Date | null | undefined) {
  if (!v) return ''
  const x = d(v)
  const secs = (Date.now() - x.getTime()) / 1000
  if (secs < 45) return 'just now'
  return formatDistanceToNowStrict(x, { addSuffix: true })
}

export function dueLabel(v: string | null | undefined) {
  if (!v) return ''
  const diff = differenceInCalendarDays(d(v), new Date())
  if (diff === 0) return 'Due today'
  if (diff === 1) return 'Due tomorrow'
  if (diff === -1) return '1 day late'
  if (diff < 0) return `${-diff} days late`
  if (diff < 7) return `Due ${format(d(v), 'EEEE')}`
  return `Due ${day(v)}`
}

export function daysFrom(v: string | null | undefined) {
  if (!v) return null
  return differenceInCalendarDays(d(v), new Date())
}

export function monthLabel(ym: string) {
  return format(parseISO(ym + '-01'), 'MMM')
}

export function duration(ms: number | null | undefined) {
  if (!ms) return '0:00'
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export { format, parseISO }
