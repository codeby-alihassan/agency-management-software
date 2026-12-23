import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowRight, FolderKanban, Pencil, Plus, Search, Shuffle } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced, useDesktop } from '@/lib/hooks'
import { money, moneyShort, pct } from '@/lib/money'
import { daysFrom, dueLabel } from '@/lib/dates'
import type { Project, ProjectStatus } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Empty, Panel, Progress, RowsSkeleton } from '@/components/ui/bits'
import { Menu } from '@/components/ui/menu'
import { cn } from '@/lib/cn'
import { quick } from '@/app/quick'
import { nextStatus, projectStatus, StageSheet, statusOrder } from './shared'

type Group = 'work' | 'pipeline' | 'done' | 'all'

// The groups are the Projects sub-pages in the menu (?group=…); "work" is the page without one.
const groups: Record<Group, { hint: string; empty: string }> = {
  work: { hint: 'Planned, in progress and on hold', empty: 'Nothing in work right now' },
  pipeline: { hint: 'Leads, proposals and deals still being discussed', empty: 'No leads or proposals right now' },
  done: { hint: 'Delivered, looked after, closed or lost', empty: 'No finished projects yet' },
  all: { hint: 'Every project, at every stage', empty: 'No projects here' },
}

function asGroup(v: string | null): Group {
  return v === 'pipeline' || v === 'done' || v === 'all' ? v : 'work'
}

export default function Projects() {
  const { can } = useCompany()
  const desktop = useDesktop()
  const [params] = useSearchParams()
  const group = asGroup(params.get('group'))
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 250)
  const list = useApi<Project[]>('list_projects', { q: q || null })
  const all = list.data ?? []
  const [stage, setStage] = useState<{ project: Project; open: boolean } | null>(null)
  const move = useAction<Project, { id: string; version: number; status: ProjectStatus }>('save_project', {
    success: (_r, v) => `${all.find((x) => x.id === v.id)?.name ?? 'Project'} moved to ${projectStatus[v.status].label}`,
  })
  const shown = all.filter((p) => group === 'all' || projectStatus[p.status].group === group)
  const byStatus = statusOrder.map((status) => ({ status, items: shown.filter((p) => p.status === status) })).filter((s) => s.items.length > 0)
  const fin = can('finance.view')
  const add = () => quick.open({ type: 'project' })

  return (
    <Page>
      <PageHeader
        title="Projects"
        sub={desktop ? groups[group].hint : undefined}
        actions={can('projects.edit') && (
          <>
            <IconButton label="New project" className="md:hidden" data-help="work.projects.new" onClick={add}><Plus className="size-[22px]" /></IconButton>
            <Button variant="primary" className="hidden md:inline-flex" icon={<Plus className="size-4" />} data-help="work.projects.new" onClick={add}>New project</Button>
          </>
        )}
      />

      <div className="relative mb-5">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search projects or clients" aria-label="Search projects or clients"
          className="h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-3 pl-9 placeholder:text-faint focus:border-indigo focus:outline-none" />
      </div>

      {list.isPending ? <RowsSkeleton /> : all.length === 0 && !q ? (
        <Empty icon={<FolderKanban />} title="No projects yet" action={can('projects.edit') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={add}>Add a project</Button>}>
          Track every client project from first contact to delivery: value, payments, tasks and files in one place.
        </Empty>
      ) : byStatus.length === 0 ? (
        <Empty title={q ? 'No project matches that' : groups[group].empty}>
          {group !== 'all' && (q ? 'Only this list is searched. All projects, in the menu, searches every stage.' : 'Projects at other stages are in the other lists in the menu.')}
        </Empty>
      ) : (
        <div className="flex flex-col gap-6">
          {byStatus.map(({ status, items }) => {
            const total = items.reduce((s, p) => s + (p.contract_value ?? 0), 0)
            return (
              <section key={status} aria-label={projectStatus[status].label}>
                <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
                  <h3 className="text-sm font-semibold">{projectStatus[status].label} <span className="num font-normal text-faint">{items.length}</span></h3>
                  {fin && total > 0 && <span className="num text-xs text-slate">{moneyShort(total)}</span>}
                </div>
                <Panel className="ledger overflow-hidden">
                  {items.map((p) => (
                    <ProjectRow key={p.id} p={p}
                      onStage={() => setStage({ project: p, open: true })}
                      onMove={(to) => move.mutate({ id: p.id, version: p.version, status: to })} />
                  ))}
                </Panel>
              </section>
            )
          })}
        </div>
      )}

      <StageSheet key={stage?.project.id} project={stage?.project ?? null} open={!!stage?.open} onClose={() => setStage((s) => (s ? { ...s, open: false } : s))} />
    </Page>
  )
}

function ProjectRow({ p, onStage, onMove }: { p: Project; onStage: () => void; onMove: (to: ProjectStatus) => void }) {
  const { can } = useCompany()
  const fin = can('finance.view')
  const group = projectStatus[p.status].group
  const late = !!p.deadline && group !== 'done' && (daysFrom(p.deadline) ?? 0) < 0
  const next = nextStatus[p.status]
  const remaining = (p.contract_value ?? 0) - (p.received ?? 0)
  const note = group === 'work' ? `${p.progress}% done`
    : group === 'pipeline' ? (p.probability != null ? `${pct(p.probability)} chance` : null)
      : fin && p.contract_value && remaining > 0 ? `${moneyShort(remaining)} to come` : null

  return (
    <div className="flex items-center transition-colors hover:bg-sunk/60">
      <Link to={`/projects/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-2 pl-4 active:bg-sunk">
        <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: p.color ?? 'var(--rule-strong)' }} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{p.name}</p>
          <p className="truncate text-sm text-slate">
            {[p.client_name ?? 'No client', p.category].filter(Boolean).join(' · ')}
            {p.deadline && group !== 'done' && <span className={cn(late && 'font-medium text-khata')}> · {dueLabel(p.deadline)}</span>}
          </p>
          {group === 'work' && <Progress className="mt-2 max-w-48" value={p.progress} height={4} />}
        </div>
        {(fin && p.contract_value) || note ? (
          <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
            {fin && p.contract_value ? <span className="num text-sm font-medium">{money(p.contract_value)}</span> : null}
            {note && <span className={cn('text-xs', group === 'done' ? 'text-saffron' : 'text-faint')}>{note}</span>}
          </div>
        ) : null}
      </Link>
      {can('projects.edit') && (
        <div className="shrink-0 pr-2">
          <Menu label={`More for ${p.name}`} items={[
            { label: `Move to ${next ? projectStatus[next].label : ''}`, icon: <ArrowRight />, hidden: !next, onSelect: () => next && onMove(next) },
            { label: 'Change stage…', icon: <Shuffle />, onSelect: onStage },
            { label: 'Edit project', icon: <Pencil />, onSelect: () => quick.open({ type: 'project', edit: p }) },
          ]} />
        </div>
      )}
    </div>
  )
}
