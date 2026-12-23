import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { addMonths, endOfMonth, format, isSameMonth, parseISO, startOfMonth } from 'date-fns'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Plus } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDesktop } from '@/lib/hooks'
import { daysFrom, iso, today } from '@/lib/dates'
import { money } from '@/lib/money'
import type { CalEvent } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { Menu } from '@/components/ui/menu'
import { quick } from '@/app/quick'
import { cn } from '@/lib/cn'
import { eventKinds as kinds } from './shared'

const addTask = (date: string) => quick.open({ type: 'task', preset: { due_date: date } })
const addMeeting = (date: string) => quick.open({ type: 'meeting', preset: { starts_at: new Date(`${date}T11:00`).toISOString() } })

function dayName(date: string) {
  const diff = daysFrom(date)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  return format(parseISO(date), 'EEEE')
}

/**
 * The month as an agenda: days stacked from top to bottom, only the ones that have something on
 * them (and today, always). In the current month the days already gone are folded away, so the
 * list starts at today.
 */
export default function Calendar() {
  const { can } = useCompany()
  const desktop = useDesktop()
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [showEarlier, setShowEarlier] = useState(false)
  const from = iso(month)
  const q = useApi<CalEvent[]>('calendar', { from, to: iso(endOfMonth(month)) })
  const todayIso = today()
  const thisMonth = isSameMonth(month, new Date())

  const days = useMemo(() => {
    const by = new Map<string, CalEvent[]>()
    for (const e of q.data ?? []) by.set(e.date, [...(by.get(e.date) ?? []), e])
    if (thisMonth && !by.has(todayIso)) by.set(todayIso, [])
    return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, events]) => ({ date, events }))
  }, [q.data, thisMonth, todayIso])
  const earlier = thisMonth ? days.filter((d) => d.date < todayIso) : []
  const shown = thisMonth && !showEarlier ? days.filter((d) => d.date >= todayIso) : days
  // adding from the top of the page: today in this month, else the first day of the month shown
  const addDate = thisMonth ? todayIso : from
  const edit = can('plan.edit')

  const go = (n: number) => {
    setMonth((m) => addMonths(m, n))
    setShowEarlier(false)
  }

  return (
    <Page>
      <PageHeader
        title="Calendar"
        sub={desktop ? 'Meetings, task dates, deadlines, payments and bills, day by day' : undefined}
        actions={edit && (
          <>
            <Menu label="Add to the calendar" items={[
              { label: 'New task', onSelect: () => addTask(addDate) },
              { label: 'New meeting', onSelect: () => addMeeting(addDate) },
            ]} trigger={<IconButton label="Add to the calendar" className="md:hidden"><Plus className="size-[22px]" /></IconButton>} />
            <Button className="hidden md:inline-flex" icon={<Plus className="size-4" />} data-help="work.calendar.task" onClick={() => addTask(addDate)}>Task</Button>
            <Button variant="primary" className="hidden md:inline-flex" icon={<Plus className="size-4" />} data-help="work.calendar.meeting" onClick={() => addMeeting(addDate)}>Meeting</Button>
          </>
        )}
      />

      <div className="mb-6 flex items-center gap-1 rounded-2xl bg-sheet p-1.5">
        <IconButton label="Previous month" data-help="work.calendar.prev" onClick={() => go(-1)}><ChevronLeft className="size-5" /></IconButton>
        <h2 className="min-w-0 flex-1 truncate text-center text-base font-semibold" aria-live="polite">{format(month, 'MMMM yyyy')}</h2>
        {!thisMonth && (
          <Button size="sm" variant="quiet" data-help="work.calendar.today" onClick={() => { setMonth(startOfMonth(new Date())); setShowEarlier(false) }}>Today</Button>
        )}
        <IconButton label="Next month" data-help="work.calendar.next" onClick={() => go(1)}><ChevronRight className="size-5" /></IconButton>
      </div>

      {q.isPending ? <RowsSkeleton rows={6} /> : (
        <div className="flex flex-col gap-6">
          {earlier.length > 0 && (
            <button type="button" onClick={() => setShowEarlier((v) => !v)} data-help="work.calendar.earlier" aria-expanded={showEarlier}
              className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-dashed border-rule-strong text-sm font-medium text-slate transition-colors hover:bg-sheet hover:text-ink">
              {showEarlier
                ? <><ChevronUp className="size-4" aria-hidden /> Hide earlier days</>
                : <><ChevronDown className="size-4" aria-hidden /> Show {earlier.length} earlier {earlier.length === 1 ? 'day' : 'days'} this month</>}
            </button>
          )}

          {shown.length === 0 ? (
            <Empty icon={<CalendarDays />} title="Nothing this month"
              action={edit && <Button icon={<Plus className="size-4" />} onClick={() => addMeeting(addDate)}>Plan a meeting</Button>}>
              Meetings, task due dates, project deadlines, payments and bills show up here.
            </Empty>
          ) : shown.map((d) => {
            const isToday = d.date === todayIso
            const past = d.date < todayIso
            const date = parseISO(d.date)
            return (
              <section key={d.date} aria-label={format(date, 'EEEE d MMMM')}>
                <div className="mb-2 flex min-h-8 items-center gap-2 px-1">
                  <h3 className="min-w-0 flex-1 truncate text-sm">
                    <span className={cn('font-semibold', isToday && 'text-indigo', past && 'text-slate')}>{dayName(d.date)}</span>
                    <span className="text-slate"> · {format(date, 'd MMMM')}</span>
                    {d.events.length > 0 && <span className="num text-faint"> · {d.events.length}</span>}
                  </h3>
                  {edit && (
                    <Menu label={`Add on ${format(date, 'd MMMM')}`} items={[
                      { label: 'Task on this day', onSelect: () => addTask(d.date) },
                      { label: 'Meeting on this day', onSelect: () => addMeeting(d.date) },
                    ]} trigger={<IconButton size="sm" label={`Add on ${format(date, 'd MMMM')}`}><Plus className="size-4" /></IconButton>} />
                  )}
                </div>
                {d.events.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-rule-strong px-4 py-3.5 text-sm text-slate">Nothing planned for today.</p>
                ) : (
                  <Panel className="ledger overflow-hidden">
                    {d.events.map((e) => <EventRow key={e.type + e.id} e={e} />)}
                  </Panel>
                )}
              </section>
            )
          })}
        </div>
      )}
    </Page>
  )
}

function EventRow({ e }: { e: CalEvent }) {
  const k = kinds[e.type]
  const meta = [e.time && format(parseISO(`${e.date}T${e.time}`), 'h:mm a'), e.assignee_name].filter(Boolean)
  return (
    <Link to={e.link} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunk/60 active:bg-sunk">
      <div className="min-w-0 flex-1">
        <p className={cn('truncate font-medium', e.done && 'text-faint line-through decoration-faint')}>{e.title}</p>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-slate">
          <span className={cn('size-2 shrink-0 rounded-full', k.dot)} aria-hidden />
          <span className="shrink-0">{k.label}{e.done && ', done'}</span>
          {meta.length > 0 && <span className="truncate">· {meta.join(' · ')}</span>}
        </p>
      </div>
      {e.amount ? <span className="num shrink-0 text-sm font-medium">{money(e.amount)}</span> : null}
      <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
    </Link>
  )
}
