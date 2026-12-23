import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { isToday, isTomorrow, parseISO } from 'date-fns'
import { ChevronDown, Plus, Search, Users } from 'lucide-react'
import { call, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced, useDesktop, useLocalState } from '@/lib/hooks'
import { day, today } from '@/lib/dates'
import type { Task } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Avatar, ChoiceList, Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { Sheet } from '@/components/ui/sheet'
import { quick } from '@/app/quick'
import { QuickTask, TaskRow } from './TaskRow'

type View = 'today' | 'upcoming' | 'open' | 'done'

// The views are the Tasks sub-pages in the menu (?view=…); "today" is the page without one.
const views: Record<View, { hint: string; empty: string; emptyText?: string }> = {
  today: { hint: 'Due today, and anything overdue', empty: 'Nothing due today', emptyText: 'Tasks with today’s date, or overdue ones, show up here.' },
  upcoming: { hint: 'Due after today, by date', empty: 'Nothing coming up', emptyText: 'Tasks with a date after today show up here.' },
  open: { hint: 'Everything not done yet', empty: 'No open tasks' },
  done: { hint: 'Finished in the last 60 days', empty: 'Nothing done in the last 60 days' },
}

function asView(v: string | null): View {
  return v === 'upcoming' || v === 'open' || v === 'done' ? v : 'today'
}

export default function Tasks() {
  const { can, me, members } = useCompany()
  const desktop = useDesktop()
  const [params, setParams] = useSearchParams()
  const view = asView(params.get('view'))
  const [whoPicked, setWho] = useLocalState<string>('cos.tasks.who', 'me')
  // with nobody else in the company there is nothing to choose, so show every task
  const team = members.length > 1
  const who = team ? whoPicked : 'all'
  const [whoOpen, setWhoOpen] = useState(false)
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 250)
  const assignee = who === 'me' ? me.id : who === 'all' ? null : who
  const list = useApi<Task[]>('list_tasks', { view, q: q || null, assignee_id: assignee })
  const tasks = list.data ?? []

  // ?task=<id> opens that task (links from notifications and the calendar). Only that part of the
  // address is cleared afterwards, so the view stays.
  const openId = params.get('task')
  useEffect(() => {
    if (!openId) return
    const show = (t: Task) => {
      quick.open({ type: 'task', edit: t })
      setParams((prev) => {
        const next = new URLSearchParams(prev)
        next.delete('task')
        return next
      }, { replace: true, preventScrollReset: true })
    }
    const found = tasks.find((t) => t.id === openId)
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

  const others = members.filter((m) => m.id !== me.id && (m.status !== 'disabled' || m.id === who))
  const person = members.find((m) => m.id === who)
  const whoLabel = who === 'me' ? 'My tasks' : who === 'all' ? 'Everyone' : person?.full_name ?? 'Someone'
  const add = () => quick.open({ type: 'task', preset: { due_date: view === 'today' ? today() : null } })
  const info = views[view]

  return (
    <Page>
      <PageHeader
        title="Tasks"
        sub={desktop ? info.hint : undefined}
        actions={can('plan.edit') && (
          <>
            <IconButton label="New task" className="md:hidden" data-help="work.tasks.new" onClick={add}><Plus className="size-[22px]" /></IconButton>
            <Button variant="primary" className="hidden md:inline-flex" icon={<Plus className="size-4" />} data-help="work.tasks.new" onClick={add}>New task</Button>
          </>
        )}
      />

      <div className="mb-5 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search tasks" aria-label="Search tasks"
            className="h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-3 pl-9 placeholder:text-faint focus:border-indigo focus:outline-none" />
        </div>
        {team && (
          <button type="button" onClick={() => setWhoOpen(true)} data-help="work.tasks.who" aria-label={`Whose tasks: ${whoLabel}`} aria-haspopup="dialog"
            className="inline-flex h-10 max-w-[46%] shrink-0 items-center gap-2 rounded-lg border border-rule-strong bg-sheet pr-2.5 pl-2 text-sm font-medium transition-colors hover:bg-sunk">
            {who === 'all' ? <Users className="size-4 shrink-0 text-slate" aria-hidden /> : <Avatar name={who === 'me' ? me.full_name : person?.full_name} color={who === 'me' ? me.color : person?.color} size={22} />}
            <span className="truncate">{whoLabel}</span>
            <ChevronDown className="size-4 shrink-0 text-faint" aria-hidden />
          </button>
        )}
      </div>

      {list.isPending ? <RowsSkeleton /> : (
        <div className="flex flex-col gap-6">
          {view === 'today' && can('plan.edit') && (
            <Panel className="overflow-hidden"><QuickTask preset={{ due_date: today(), assignee_id: assignee }} placeholder="Add a task for today" /></Panel>
          )}
          {tasks.length === 0 ? (
            <Empty title={q ? 'No task matches that' : info.empty}>{!q && info.emptyText}</Empty>
          ) : groups.map((g) => (
            <section key={g.key} aria-label={g.title ?? undefined}>
              {g.title && (
                <h3 className={g.key === 'Overdue' ? 'mb-2 px-1 text-sm font-semibold text-khata' : 'mb-2 px-1 text-sm font-semibold'}>
                  {g.title} <span className="num font-normal text-faint">{g.items.length}</span>
                </h3>
              )}
              <Panel className="ledger overflow-hidden">{g.items.map((t) => <TaskRow key={t.id} t={t} />)}</Panel>
            </section>
          ))}
        </div>
      )}

      {team && (
        <Sheet open={whoOpen} onOpenChange={setWhoOpen} title="Whose tasks">
          <ChoiceList<string>
            label="Whose tasks"
            value={who}
            onChange={(v) => { setWho(v); setWhoOpen(false) }}
            options={[
              { value: 'me', label: 'My tasks', hint: 'Given to you', icon: <Avatar name={me.full_name} color={me.color} size={26} />, help: 'work.tasks.who.me' },
              { value: 'all', label: 'Everyone', hint: 'The whole team, and tasks not given to anyone', icon: <span className="inline-flex size-[26px] items-center justify-center rounded-full bg-sunk text-slate"><Users className="size-3.5" /></span>, help: 'work.tasks.who.all' },
              ...others.map((m) => ({ value: m.id, label: m.full_name, icon: <Avatar name={m.full_name} color={m.color} size={26} /> })),
            ]}
          />
        </Sheet>
      )}
    </Page>
  )
}
