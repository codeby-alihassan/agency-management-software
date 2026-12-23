import { Link, useSearchParams } from 'react-router'
import { format, isToday, isTomorrow, parseISO } from 'date-fns'
import { CalendarClock, CheckSquare, ChevronRight, Gavel, MapPin, Mic, Plus } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDesktop } from '@/lib/hooks'
import type { Meeting } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { AvatarStack, Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { quick } from '@/app/quick'

export function meetingWhen(iso: string) {
  const d = parseISO(iso)
  const dayPart = isToday(d) ? 'Today' : isTomorrow(d) ? 'Tomorrow' : format(d, 'EEE d MMM')
  return `${dayPart}, ${format(d, 'h:mm a')}`
}

export function MeetingRow({ m }: { m: Meeting }) {
  const d = parseISO(m.starts_at)
  const today = isToday(d)
  return (
    <Link to={`/plan/meetings/${m.id}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-sunk/60 active:bg-sunk">
      <div className={today ? 'flex w-12 shrink-0 flex-col items-center rounded-xl bg-ink py-1.5 text-on-ink' : 'flex w-12 shrink-0 flex-col items-center rounded-xl bg-sunk py-1.5'}>
        <span className={today ? 'text-xs' : 'text-xs text-slate'}>{format(d, 'MMM')}</span>
        <span className="num text-lg leading-tight font-semibold">{format(d, 'd')}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{m.title}</p>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-slate">
          <span>{today ? `Today, ${format(d, 'h:mm a')}` : format(d, 'EEE, h:mm a')}</span>
          {m.location && <span className="flex min-w-0 items-center gap-1 truncate"><MapPin className="size-3.5 shrink-0" />{m.location}</span>}
          {m.decision_count > 0 && <span className="flex items-center gap-1" aria-label={`${m.decision_count} decisions`}><Gavel className="size-3.5" />{m.decision_count}</span>}
          {m.task_count > 0 && <span className="flex items-center gap-1" aria-label={`${m.task_count} tasks`}><CheckSquare className="size-3.5" />{m.task_count}</span>}
          {m.voice_count > 0 && <span className="flex items-center gap-1" aria-label={`${m.voice_count} recordings`}><Mic className="size-3.5" />{m.voice_count}</span>}
        </p>
      </div>
      {m.attendees.length > 0 && <AvatarStack people={m.attendees} />}
      <ChevronRight className="hidden size-4 shrink-0 text-faint sm:block" aria-hidden />
    </Link>
  )
}

type When = 'upcoming' | 'past'

export default function Meetings() {
  const { can } = useCompany()
  const desktop = useDesktop()
  const [params] = useSearchParams()
  // "Coming up" is the page itself; "Past meetings" is ?when=past (sub-pages in the menu)
  const when: When = params.get('when') === 'past' ? 'past' : 'upcoming'
  const list = useApi<Meeting[]>('list_meetings', { when })
  const add = () => quick.open({ type: 'meeting' })

  // one heading per month, in the order the meetings come
  const months: { key: string; items: Meeting[] }[] = []
  for (const m of list.data ?? []) {
    const key = format(parseISO(m.starts_at), 'MMMM yyyy')
    const last = months[months.length - 1]
    if (last?.key === key) last.items.push(m)
    else months.push({ key, items: [m] })
  }

  return (
    <Page>
      <PageHeader
        title="Meetings"
        sub={desktop ? (when === 'upcoming' ? 'Today and later, soonest first' : 'Before today, newest first') : undefined}
        actions={can('plan.edit') && (
          <>
            <IconButton label="New meeting" className="md:hidden" data-help="work.meetings.new" onClick={add}><Plus className="size-[22px]" /></IconButton>
            <Button variant="primary" className="hidden md:inline-flex" icon={<Plus className="size-4" />} data-help="work.meetings.new" onClick={add}>New meeting</Button>
          </>
        )}
      />
      {list.isPending ? <RowsSkeleton /> : !months.length ? (
        <Empty icon={<CalendarClock />} title={when === 'upcoming' ? 'No meetings coming up' : 'No past meetings'}
          action={when === 'upcoming' && can('plan.edit') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={add}>Plan a meeting</Button>}>
          {when === 'upcoming' && 'Keep the agenda, notes, decisions and action items of every meeting in one place.'}
        </Empty>
      ) : (
        <div className="flex flex-col gap-6">
          {months.map((g) => (
            <section key={g.key} aria-label={g.key}>
              <h3 className="mb-2 px-1 text-sm font-semibold">{g.key} <span className="num font-normal text-faint">{g.items.length}</span></h3>
              <Panel className="ledger overflow-hidden">{g.items.map((m) => <MeetingRow key={m.id} m={m} />)}</Panel>
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}
