import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { isToday, isTomorrow, parseISO } from 'date-fns'
import { Search } from 'lucide-react'
import { call, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced, useLocalState } from '@/lib/hooks'
import { day, today } from '@/lib/dates'
import type { Task } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Empty, Panel, RowsSkeleton, Segmented } from '@/components/ui/bits'
import { quick } from '@/app/quick'
import { QuickTask, TaskRow } from './TaskRow'
import { PlanNav } from './shared'

type View = 'today' | 'upcoming' | 'open' | 'done'

export default function Tasks() {
  const { can, me, members } = useCompany()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useLocalState<View>('cos.tasks.view', 'today')
  const [who, setWho] = useLocalState<string>('cos.tasks.who', 'me')
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 250)
  const list = useApi<Task[]>('list_tasks', { view, q: q || null, assignee_id: who === 'me' ? me.id : who === 'all' ? null : who })
  const tasks = list.data ?? []

  // ?task=<id> opens that task (links from notifications and the calendar)
  const openId = params.get('task')
  useEffect(() => {
    if (!openId) return
    const found = tasks.find((t) => t.id === openId)
    const show = (t: Task) => { quick.open({ type: 'task', edit: t }); setParams({}, { replace: true }) }
    if (found) show(found)
    else if (list.data) call<Task[]>('list_tasks', { view: 'all' }).then((all) => { const t = all.find((x) => x.id === openId); if (t) show(t) })
  }, [openId, list.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    if (view !== 'today' && view !== 'upcoming') return [{ key: 'all', title: null as string | null, items: tasks }]
    const by = new Map<string, Task[]>()
    for (const t of tasks) {
      const k = view === 'today' ? (t.status === 'done' ? 'Done today' : t.overdue ? 'Overdue' : 'Today') : t.due_date!
      by.set(k, [...(by.get(k) ?? []), t])
    }
    const order = view === 'today' ? ['Overdue', 'Today', 'Done today'] : [...by.keys()].sort()
    return order.filter((k) => by.has(k)).map((k) => ({
      key: k,
      title: view === 'today' ? k : isToday(parseISO(k)) ? 'Today' : isTomorrow(parseISO(k)) ? 'Tomorrow' : day(k),
      items: by.get(k)!,
    }))
  }, [tasks, view])

  return (
    <Page>
      <PageHeader title="Tasks" actions={can('plan.edit') && <Button variant="primary" onClick={() => quick.open({ type: 'task', preset: { due_date: view === 'today' ? today() : null } })}>New task</Button>} />
      <PlanNav />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <Segmented<View> value={view} onChange={setView} options={[
          { value: 'today', label: 'Today' },
          { value: 'upcoming', label: 'Coming up' },
          { value: 'open', label: 'All open' },
          { value: 'done', label: 'Done' },
        ]} />
        {members.length > 1 && (
          <select aria-label="Whose tasks" value={who} onChange={(e) => setWho(e.target.value)}
            className="h-10 rounded-lg border border-rule-strong bg-sheet px-3 text-sm md:ml-auto">
            <option value="me">My tasks</option>
            <option value="all">Everyone</option>
            {members.filter((m) => m.id !== me.id && m.status !== 'disabled').map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </select>
        )}
      </div>
      <div className="relative mb-4">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search tasks"
          className="h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-3 pl-9 placeholder:text-faint focus:border-indigo focus:outline-none" />
      </div>

      {list.isPending ? <RowsSkeleton /> : (
        <div className="flex flex-col gap-6">
          {view === 'today' && can('plan.edit') && (
            <Panel className="overflow-hidden"><QuickTask preset={{ due_date: today(), assignee_id: who === 'me' ? me.id : who === 'all' ? null : who }} placeholder="Add a task for today" /></Panel>
          )}
          {tasks.length === 0 ? (
            <Empty title={view === 'today' ? 'Nothing due today' : view === 'done' ? 'Nothing done in the last 60 days' : 'No tasks here'}>
              {view === 'today' && 'Tasks with today’s date, or overdue ones, show up here.'}
            </Empty>
          ) : groups.map((g) => (
            <section key={g.key}>
              {g.title && <h3 className={g.key === 'Overdue' ? 'mb-2 px-1 text-sm font-semibold text-khata' : 'mb-2 px-1 text-sm font-semibold'}>{g.title} <span className="num font-normal text-faint">{g.items.length}</span></h3>}
              <Panel className="ledger overflow-hidden">{g.items.map((t) => <TaskRow key={t.id} t={t} />)}</Panel>
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}
