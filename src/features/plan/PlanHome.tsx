import { Link } from 'react-router'
import { FileText, Gavel } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { ago, day, today } from '@/lib/dates'
import type { Decision, Doc, Goal, Meeting, Task } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Panel, RowsSkeleton, Section } from '@/components/ui/bits'
import { quick } from '@/app/quick'
import { QuickTask, TaskRow } from './TaskRow'
import { GoalCard } from './Goals'
import { MeetingRow } from './Meetings'
import { PlanNav } from './shared'

export default function PlanHome() {
  const { can, me } = useCompany()
  const tasks = useApi<Task[]>('list_tasks', { view: 'today', assignee_id: me.id })
  const meetings = useApi<Meeting[]>('list_meetings', { when: 'upcoming' })
  const goals = useApi<Goal[]>('list_goals', { status: 'active' })
  const decisions = useApi<Decision[]>('list_decisions', {})
  const docs = useApi<Doc[]>('list_docs', {})
  const open = (tasks.data ?? []).filter((t) => t.status !== 'done')
  const edit = can('plan.edit')
  return (
    <Page width="wide">
      <PageHeader title="Plan" actions={edit && (
        <>
          <Button variant="secondary" onClick={() => quick.open({ type: 'meeting' })}>Meeting</Button>
          <Button variant="primary" onClick={() => quick.open({ type: 'task' })}>Task</Button>
        </>
      )} />
      <PlanNav />
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-8">
          <Section title="My day" sub={open.length ? `${open.length} to do${open.some((t) => t.overdue) ? `, ${open.filter((t) => t.overdue).length} overdue` : ''}` : undefined}
            action={<Link to="/plan/tasks" className="text-sm font-medium text-indigo">All tasks</Link>}>
            {tasks.isPending ? <RowsSkeleton rows={3} /> : (
              <Panel className="ledger overflow-hidden">
                {(tasks.data ?? []).map((t) => <TaskRow key={t.id} t={t} />)}
                {edit && <QuickTask preset={{ due_date: today(), assignee_id: me.id }} placeholder="Add something for today" />}
              </Panel>
            )}
          </Section>
          <Section title="Coming up" action={<Link to="/plan/meetings" className="text-sm font-medium text-indigo">All meetings</Link>}>
            {meetings.isPending ? <RowsSkeleton rows={2} /> : (meetings.data ?? []).length === 0
              ? <p className="text-slate">No meetings planned. {edit && <button type="button" className="font-medium text-indigo" onClick={() => quick.open({ type: 'meeting' })}>Plan one</button>}</p>
              : <Panel className="ledger overflow-hidden">{meetings.data!.slice(0, 4).map((m) => <MeetingRow key={m.id} m={m} />)}</Panel>}
          </Section>
        </div>
        <div className="flex flex-col gap-8">
          <Section title="Goals" action={<Link to="/plan/goals" className="text-sm font-medium text-indigo">All goals</Link>}>
            {goals.isPending ? <RowsSkeleton rows={2} /> : (goals.data ?? []).length === 0
              ? <p className="text-slate">No goals set. {edit && <button type="button" className="font-medium text-indigo" onClick={() => quick.open({ type: 'goal' })}>Set one</button>}</p>
              : <div className="flex flex-col gap-3">{goals.data!.slice(0, 3).map((g) => <GoalCard key={g.id} g={g} />)}</div>}
          </Section>
          {(decisions.data ?? []).length > 0 && (
            <Section title="Latest decisions" action={<Link to="/plan/decisions" className="text-sm font-medium text-indigo">All</Link>}>
              <Panel className="ledger overflow-hidden">
                {decisions.data!.slice(0, 4).map((d) => (
                  <div key={d.id} className="flex gap-3 px-4 py-3"><Gavel className="mt-0.5 size-4 shrink-0 text-indigo" /><div><p className="font-medium">{d.title}</p><p className="text-xs text-faint">{day(d.decided_on)}</p></div></div>
                ))}
              </Panel>
            </Section>
          )}
          {(docs.data ?? []).length > 0 && (
            <Section title="Plans and docs" action={<Link to="/plan/docs" className="text-sm font-medium text-indigo">All</Link>}>
              <Panel className="ledger overflow-hidden">
                {docs.data!.filter((d) => d.status !== 'archived').slice(0, 4).map((d) => (
                  <Link key={d.id} to={`/plan/docs/${d.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunk/60">
                    <FileText className="size-4 shrink-0 text-faint" /><span className="flex-1 truncate font-medium">{d.title}</span><span className="text-xs text-faint">{ago(d.updated_at)}</span>
                  </Link>
                ))}
              </Panel>
            </Section>
          )}
        </div>
      </div>
    </Page>
  )
}
