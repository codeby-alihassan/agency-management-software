import { Link } from 'react-router'
import { format, isToday, isTomorrow, parseISO } from 'date-fns'
import { CalendarClock, CheckSquare, Gavel, MapPin, Mic } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useLocalState } from '@/lib/hooks'
import type { Meeting } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { AvatarStack, Empty, Panel, RowsSkeleton, Segmented } from '@/components/ui/bits'
import { quick } from '@/app/quick'
import { PlanNav } from './shared'

export function meetingWhen(iso: string) {
  const d = parseISO(iso)
  const dayPart = isToday(d) ? 'Today' : isTomorrow(d) ? 'Tomorrow' : format(d, 'EEE d MMM')
  return `${dayPart}, ${format(d, 'h:mm a')}`
}

export function MeetingRow({ m }: { m: Meeting }) {
  const d = parseISO(m.starts_at)
  return (
    <Link to={`/plan/meetings/${m.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-sunk/60">
      <div className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-sunk py-1.5">
        <span className="text-xs text-slate">{format(d, 'MMM')}</span>
        <span className="num text-lg leading-tight font-semibold">{format(d, 'd')}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{m.title}</p>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-slate">
          <span>{format(d, 'EEE, h:mm a')}</span>
          {m.location && <span className="flex items-center gap-1 truncate"><MapPin className="size-3.5" />{m.location}</span>}
          {m.decision_count > 0 && <span className="flex items-center gap-1"><Gavel className="size-3.5" />{m.decision_count}</span>}
          {m.task_count > 0 && <span className="flex items-center gap-1"><CheckSquare className="size-3.5" />{m.task_count}</span>}
          {m.voice_count > 0 && <span className="flex items-center gap-1"><Mic className="size-3.5" />{m.voice_count}</span>}
        </p>
      </div>
      {m.attendees.length > 0 && <AvatarStack people={m.attendees} />}
    </Link>
  )
}

export default function Meetings() {
  const { can } = useCompany()
  const [when, setWhen] = useLocalState<'upcoming' | 'past'>('cos.meetings.when', 'upcoming')
  const list = useApi<Meeting[]>('list_meetings', { when })
  return (
    <Page>
      <PageHeader title="Meetings" actions={can('plan.edit') && <Button variant="primary" onClick={() => quick.open({ type: 'meeting' })}>New meeting</Button>} />
      <PlanNav />
      <Segmented className="mb-4" value={when} onChange={setWhen} options={[{ value: 'upcoming', label: 'Coming up' }, { value: 'past', label: 'Past' }]} />
      {list.isPending ? <RowsSkeleton /> : !list.data?.length ? (
        <Empty icon={<CalendarClock />} title={when === 'upcoming' ? 'No meetings coming up' : 'No past meetings'} action={when === 'upcoming' && can('plan.edit') && <Button variant="primary" onClick={() => quick.open({ type: 'meeting' })}>Plan a meeting</Button>}>
          {when === 'upcoming' && 'Keep the agenda, notes, decisions and action items of every meeting in one place.'}
        </Empty>
      ) : (
        <Panel className="ledger overflow-hidden">{list.data.map((m) => <MeetingRow key={m.id} m={m} />)}</Panel>
      )}
    </Page>
  )
}
