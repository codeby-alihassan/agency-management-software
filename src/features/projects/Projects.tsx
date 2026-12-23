import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { CalendarClock, LayoutGrid, List, Search } from 'lucide-react'
import { call, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced, useDesktop, useLocalState } from '@/lib/hooks'
import { money, moneyShort } from '@/lib/money'
import { dueLabel } from '@/lib/dates'
import type { Project, ProjectStatus } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Chip, Empty, Panel, Progress, RowsSkeleton, Segmented } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { quick } from '@/app/quick'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ProjectsNav, projectStatus, statusOrder } from './shared'

type Group = 'work' | 'pipeline' | 'done' | 'all'

export default function Projects() {
  const { can } = useCompany()
  const desktop = useDesktop()
  const qc = useQueryClient()
  const [view, setView] = useLocalState<'board' | 'list'>('cos.projects.view', desktop ? 'board' : 'list')
  const [group, setGroup] = useLocalState<Group>('cos.projects.group', 'work')
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 250)
  const list = useApi<Project[]>('list_projects', { q: q || null })
  const all = list.data ?? []
  const shown = all.filter((p) => group === 'all' || projectStatus[p.status].group === group)
  const columns = statusOrder.filter((s) => group === 'all' ? !['closed', 'lost'].includes(s) : projectStatus[s].group === group)
  const counts = useMemo(() => {
    const c: Record<string, number> = { work: 0, pipeline: 0, done: 0 }
    all.forEach((p) => c[projectStatus[p.status].group]++)
    return c
  }, [all])
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }))

  async function move(e: DragEndEvent) {
    const p = all.find((x) => x.id === e.active.id)
    const to = e.over?.id as ProjectStatus | undefined
    if (!p || !to || p.status === to) return
    qc.setQueryData<Project[]>(['list_projects', { q: q || null }], (old) => old?.map((x) => (x.id === p.id ? { ...x, status: to } : x)))
    try {
      await call('save_project', { id: p.id, version: p.version, status: to })
      toast.success(`${p.name} moved to ${projectStatus[to].label}`)
    } catch (err) {
      toast.error((err as Error).message)
    }
    qc.invalidateQueries()
  }

  return (
    <Page width={view === 'board' ? 'wide' : 'normal'}>
      <PageHeader title="Projects" actions={can('projects.edit') && <Button variant="primary" onClick={() => quick.open({ type: 'project' })}>New project</Button>} />
      <ProjectsNav />
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center">
        <Segmented<Group> value={group} onChange={setGroup} options={[
          { value: 'work', label: 'In work', count: counts.work },
          { value: 'pipeline', label: 'Pipeline', count: counts.pipeline },
          { value: 'done', label: 'Done', count: counts.done },
          { value: 'all', label: 'All' },
        ]} />
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search projects or clients"
            className="h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-3 pl-9 placeholder:text-faint focus:border-indigo focus:outline-none" />
        </div>
        <Segmented value={view} onChange={setView} options={[{ value: 'board', label: <><LayoutGrid className="size-4" /><span className="sr-only">Board</span></> }, { value: 'list', label: <><List className="size-4" /><span className="sr-only">List</span></> }]} />
      </div>

      {list.isPending ? <RowsSkeleton /> : all.length === 0 && !q ? (
        <Empty title="No projects yet" action={can('projects.edit') && <Button variant="primary" onClick={() => quick.open({ type: 'project' })}>Add a project</Button>}>
          Track every client project from first contact to delivery: value, payments, tasks and files in one place.
        </Empty>
      ) : view === 'board' ? (
        <DndContext sensors={sensors} onDragEnd={move}>
          <div className={cn('no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0', desktop && 'snap-none')}>
            {columns.map((s) => (
              <Column key={s} status={s} projects={shown.filter((p) => p.status === s)} canDrag={can('projects.edit')} />
            ))}
          </div>
        </DndContext>
      ) : shown.length === 0 ? <Empty title="Nothing here" /> : (
        <div className="flex flex-col gap-6">
          {statusOrder.filter((st) => shown.some((p) => p.status === st)).map((st) => (
            <section key={st}>
              <h3 className="mb-2 px-1 text-sm font-semibold">{projectStatus[st].label} <span className="num font-normal text-faint">{shown.filter((p) => p.status === st).length}</span></h3>
              <Panel className="ledger overflow-hidden">
                {shown.filter((p) => p.status === st).map((p) => <ProjectRow key={p.id} p={p} />)}
              </Panel>
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}

function Column({ status, projects, canDrag }: { status: ProjectStatus; projects: Project[]; canDrag: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const { can } = useCompany()
  const total = projects.reduce((s, p) => s + (p.contract_value ?? 0), 0)
  return (
    <div ref={setNodeRef} className={cn('flex shrink-0 snap-start flex-col gap-2 rounded-2xl bg-sunk/60 p-2 transition-colors sm:w-72', projects.length ? 'w-[82vw]' : 'w-40', isOver && 'bg-indigo-soft')}>
      <div className="flex items-baseline justify-between px-2 pt-1">
        <h3 className="text-sm font-semibold">{projectStatus[status].label} <span className="num font-normal text-faint">{projects.length}</span></h3>
        {can('finance.view') && total > 0 && <span className="num text-xs text-slate">{moneyShort(total)}</span>}
      </div>
      {projects.map((p) => <Card key={p.id} p={p} canDrag={canDrag} />)}
      {projects.length === 0 && <p className="px-2 py-6 text-center text-sm text-faint">Drag a project here</p>}
    </div>
  )
}

function Card({ p, canDrag }: { p: Project; canDrag: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: p.id, disabled: !canDrag })
  const { can } = useCompany()
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
  const overdue = p.deadline && !['delivered', 'maintenance', 'closed', 'lost'].includes(p.status) && new Date(p.deadline) < new Date(new Date().toDateString())
  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes} className={cn('touch-manipulation', isDragging && 'z-10 rotate-1 opacity-90 shadow-lift')}>
      <Link to={`/projects/${p.id}`} draggable={false} className="block rounded-xl bg-sheet p-3 shadow-[0_1px_0_var(--rule)] transition-shadow hover:shadow-md">
        <div className="flex items-start gap-2">
          {p.color && <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: p.color }} />}
          <div className="min-w-0 flex-1">
            <p className="font-medium leading-snug">{p.name}</p>
            <p className="truncate text-sm text-slate">{[p.client_name, p.category].filter(Boolean).join(' · ') || 'No client'}</p>
          </div>
        </div>
        {projectStatus[p.status].group === 'work' && <Progress className="mt-3" value={p.progress} height={4} />}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate">
          {can('finance.view') && p.contract_value ? (
            <span className="num">{money(p.received ?? 0)} <span className="text-faint">of {moneyShort(p.contract_value)}</span></span>
          ) : null}
          {p.deadline && <span className={cn('flex items-center gap-1', overdue && 'font-medium text-khata')}><CalendarClock className="size-3.5" />{dueLabel(p.deadline)}</span>}
          {p.open_tasks > 0 && <span>{p.open_tasks} tasks</span>}
        </div>
      </Link>
    </div>
  )
}

function ProjectRow({ p }: { p: Project }) {
  const { can } = useCompany()
  const st = projectStatus[p.status]
  return (
    <Link to={`/projects/${p.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-sunk/60">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-medium">
          {p.color && <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />}
          <span className="truncate">{p.name}</span>
        </p>
        <p className="truncate text-sm text-slate">{[p.client_name, p.category, p.deadline && dueLabel(p.deadline)].filter(Boolean).join(' · ')}</p>
      </div>
      <Chip tone={st.tone} className="hidden lg:inline-flex">{st.label}</Chip>
      <div className="hidden w-28 md:block"><Progress value={p.progress} height={4} /></div>
      {can('finance.view') && <span className="num w-28 text-right text-sm">{p.contract_value ? money(p.contract_value) : ''}</span>}
    </Link>
  )
}
