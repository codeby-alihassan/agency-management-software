import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isToday, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDesktop } from '@/lib/hooks'
import { iso } from '@/lib/dates'
import { money } from '@/lib/money'
import type { CalEvent } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Empty, Panel, Skeleton } from '@/components/ui/bits'
import { quick } from '@/app/quick'
import { cn } from '@/lib/cn'
import { eventKinds as kinds, PlanNav } from './shared'

export default function Calendar() {
  const nav = useNavigate()
  const desktop = useDesktop()
  const { company, can } = useCompany()
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [picked, setPicked] = useState<Date>(new Date())
  const weekStartsOn = (company.settings?.week_start ?? 1) as 0 | 1
  const gridFrom = startOfWeek(month, { weekStartsOn })
  const gridTo = endOfWeek(endOfMonth(month), { weekStartsOn })
  const q = useApi<CalEvent[]>('calendar', { from: iso(gridFrom), to: iso(gridTo) })
  const days = eachDayOfInterval({ start: gridFrom, end: gridTo })
  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>()
    for (const e of q.data ?? []) m.set(e.date, [...(m.get(e.date) ?? []), e])
    return m
  }, [q.data])
  const dayEvents = byDay.get(iso(picked)) ?? []

  const header = (
    <div className="mb-4 flex items-center gap-2">
      <h2 className="flex-1 text-xl font-semibold">{format(month, 'MMMM yyyy')}</h2>
      <Button size="sm" variant="quiet" onClick={() => { setMonth(startOfMonth(new Date())); setPicked(new Date()) }}>Today</Button>
      <IconButton label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft className="size-5" /></IconButton>
      <IconButton label="Next month" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight className="size-5" /></IconButton>
    </div>
  )

  return (
    <Page width={desktop ? 'wide' : 'normal'}>
      <PageHeader title="Calendar" actions={can('plan.edit') && (
        <>
          <Button variant="secondary" onClick={() => quick.open({ type: 'task', preset: { due_date: iso(picked) } })}>Task</Button>
          <Button variant="primary" onClick={() => quick.open({ type: 'meeting', preset: { starts_at: new Date(`${iso(picked)}T11:00`).toISOString() } })}>Meeting</Button>
        </>
      )} />
      <PlanNav />
      {header}
      {q.isPending ? <Skeleton className="h-96" /> : (
        <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
          {/* Titles show in the cells only when the month is wide enough to read them; otherwise dots */}
          <Panel className="@container overflow-hidden">
            <div className="grid grid-cols-7 border-b border-rule text-center text-xs text-slate">
              {days.slice(0, 7).map((d) => (
                <div key={d.toISOString()} className="py-2"><span className="@2xl:hidden">{format(d, 'EEEEE')}</span><span className="hidden @2xl:inline">{format(d, 'EEE')}</span></div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const ev = byDay.get(iso(d)) ?? []
                const sel = isSameDay(d, picked)
                return (
                  <button key={d.toISOString()} type="button" onClick={() => setPicked(d)} aria-pressed={sel}
                    aria-label={`${format(d, 'EEEE d MMMM')}${ev.length ? `, ${ev.length} items` : ''}`}
                    className={cn('flex min-h-14 min-w-0 flex-col items-stretch gap-1 border-r border-b border-rule p-1 text-left transition-colors last:border-r-0 @2xl:min-h-28 [&:nth-child(7n)]:border-r-0',
                      !isSameMonth(d, month) && 'bg-sunk/40 text-faint', sel && 'bg-indigo-soft')}>
                    <span className={cn('num inline-flex size-7 items-center justify-center self-center rounded-full text-sm @2xl:self-start', isToday(d) && 'bg-ink font-semibold text-on-ink')}>{format(d, 'd')}</span>
                    {ev.length > 0 && (
                      <>
                        <span className="hidden min-w-0 flex-col gap-0.5 @2xl:flex">
                          {ev.slice(0, 3).map((e) => (
                            <span key={e.type + e.id} className={cn('flex min-w-0 items-center gap-1 rounded px-1 text-xs', e.done && 'text-faint line-through')}>
                              <span className={cn('size-1.5 shrink-0 rounded-full', kinds[e.type].dot)} />{e.time && <span className="num shrink-0 text-faint">{e.time}</span>}<span className="truncate">{e.title}</span>
                            </span>
                          ))}
                          {ev.length > 3 && <span className="px-1 text-xs text-slate">{ev.length - 3} more</span>}
                        </span>
                        <span className="flex justify-center gap-0.5 @2xl:hidden">{ev.slice(0, 3).map((e) => <span key={e.type + e.id} className={cn('size-1.5 rounded-full', kinds[e.type].dot)} />)}</span>
                      </>
                    )}
                  </button>
                )
              })}
            </div>
          </Panel>
          <section>
            <h3 className="mb-2 px-1 font-semibold">{isToday(picked) ? 'Today' : format(picked, 'EEEE d MMMM')}</h3>
            {dayEvents.length === 0 ? <Empty title="Nothing on this day" /> : (
              <Panel className="ledger overflow-hidden">
                {dayEvents.map((e) => (
                  <button key={e.type + e.id} type="button" onClick={() => nav(e.link)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-sunk/60">
                    <span className={cn('mt-2 size-2 shrink-0 rounded-full', kinds[e.type].dot)} />
                    <span className="min-w-0 flex-1">
                      <span className={cn('block font-medium', e.done && 'text-faint line-through')}>{e.title}</span>
                      <span className="block text-sm text-slate">{[kinds[e.type].label, e.time && format(parseISO(`${e.date}T${e.time}`), 'h:mm a'), e.assignee_name, e.amount ? money(e.amount) : null].filter(Boolean).join(' · ')}</span>
                    </span>
                  </button>
                ))}
              </Panel>
            )}
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-slate" aria-label="Legend">
              {Object.values(kinds).filter((k, i, a) => a.findIndex((x) => x.label === k.label) === i).map((k) => (
                <li key={k.label} className="flex items-center gap-1.5"><span className={cn('size-2 rounded-full', k.dot)} />{k.label}</li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Page>
  )
}
