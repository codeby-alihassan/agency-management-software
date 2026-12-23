import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ChevronDown, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money, pct } from '@/lib/money'
import { day, daysFrom, dueLabel } from '@/lib/dates'
import type { Project, Task } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Amount, AvatarStack, Chip, Empty, Kv, Panel, Progress, Section, Skeleton } from '@/components/ui/bits'
import { Menu } from '@/components/ui/menu'
import { useConfirm } from '@/components/ui/confirm'
import { AmountInput } from '@/components/ui/amount-input'
import { Input } from '@/components/ui/field'
import { Attachments } from '@/components/shared/Attachments'
import { Comments } from '@/components/shared/Comments'
import { quick } from '@/app/quick'
import { cn } from '@/lib/cn'
import { TxnRow } from '@/features/money/shared'
import { QuickTask, TaskRow } from '@/features/plan/TaskRow'
import { projectDeals, projectStatus, StageSheet } from './shared'

// The page used to have tabs (?tab=money). Its parts now follow one another on one page, and an
// old link scrolls to the part it named.
const parts = { overview: 'project-overview', money: 'project-money', tasks: 'project-tasks', files: 'project-files' } as const
type PartKey = keyof typeof parts
const isPart = (v: string | null): v is PartKey => !!v && v in parts

export default function ProjectDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab')
  const { can, members } = useCompany()
  const confirm = useConfirm()
  const q = useApi<Project>('get_project', { id })
  const save = useAction<Project>('save_project', { success: 'Saved' })
  const del = useAction('delete_record', { success: 'Project moved to trash', onSuccess: () => nav('/projects') })
  const [stageOpen, setStageOpen] = useState(false)
  // the slider shows where it is being dragged to until the saved value comes back
  const [prog, setProg] = useState<number | null>(null)
  const p = q.data
  const loaded = !!p
  useEffect(() => setProg(null), [p?.progress])
  useEffect(() => {
    if (!loaded || !tab) return
    if (isPart(tab)) document.getElementById(parts[tab])?.scrollIntoView({ block: 'start' })
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('tab')
      return next
    }, { replace: true, preventScrollReset: true })
  }, [loaded, tab, setParams])

  if (q.error) return <Page><PageHeader back="/projects" title="Project" /><Empty title="This project couldn't be opened">{q.error.message}</Empty></Page>
  if (!p) return <Page><PageHeader back="/projects" title="Project" /><Skeleton className="h-96 rounded-2xl" /></Page>

  const edit = can('projects.edit')
  const fin = can('finance.view') && p.contract_value !== undefined
  const team = members.filter((m) => p.member_ids?.includes(m.id) || m.id === p.lead_member_id)
  const st = projectStatus[p.status]
  const late = !!p.deadline && st.group !== 'done' && (daysFrom(p.deadline) ?? 0) < 0
  const commitProgress = () => {
    if (prog != null && prog !== p.progress) save.mutate({ id: p.id, version: p.version, progress: prog }, { onError: () => setProg(null) })
  }
  const openTasks = (p.tasks ?? []).filter((t: Task) => t.status !== 'done')
  const doneTasks = (p.tasks ?? []).filter((t: Task) => t.status === 'done')

  return (
    <Page>
      <PageHeader
        back="/projects"
        title={p.name}
        sub={<span className="flex flex-wrap items-center gap-x-2">
          {p.number && <span className="text-faint">#{p.number}</span>}
          {p.client_name && <Link to={`/projects/clients/${p.client_id}`} className="hover:underline">{p.client_name}</Link>}
          {p.category && <span>· {p.category}</span>}
        </span>}
        actions={edit && (
          <>
            <IconButton label="Edit project" data-help="work.project.edit" onClick={() => quick.open({ type: 'project', edit: p })}><Pencil className="size-4" /></IconButton>
            <Menu items={[
              { label: 'Add a meeting', onSelect: () => quick.open({ type: 'meeting', preset: { project_id: p.id, title: `${p.name} meeting` } }) },
              { label: 'Split this project’s profit', hidden: !can('finance.distribute'), onSelect: () => nav(`/money/distributions/new?project=${p.id}`) },
              { label: 'Delete project', danger: true, onSelect: async () => { if (await confirm({ title: `Delete ${p.name}?`, body: 'It goes to the trash for 30 days. Projects with money entries can’t be deleted; close them instead.', confirm: 'Delete', danger: true })) del.mutate({ type: 'projects', id: p.id }) } },
            ]} />
          </>
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          {edit ? (
            <button type="button" onClick={() => setStageOpen(true)} data-help="work.project.stage" aria-haspopup="dialog" aria-label={`Stage: ${st.label}. Change it`}
              className="rounded-full transition-opacity hover:opacity-80">
              <Chip tone={st.tone} className="gap-1 pr-1.5">{st.label}<ChevronDown className="size-3.5" aria-hidden /></Chip>
            </button>
          ) : <Chip tone={st.tone}>{st.label}</Chip>}
          {p.deadline && <Chip tone={late ? 'out' : 'neutral'}>{st.group === 'done' ? `Deadline ${day(p.deadline)}` : dueLabel(p.deadline)}</Chip>}
          {team.length > 0 && <AvatarStack people={team.map((m) => ({ name: m.full_name, color: m.color }))} />}
        </div>
      </PageHeader>

      <div className="flex flex-col gap-8">
        <Part id="overview" title="Overview">
          <Panel className="p-5">
            <div className="flex items-baseline justify-between">
              <h3 className="font-medium">Progress</h3>
              <span className="num text-sm text-slate">{prog ?? p.progress}%</span>
            </div>
            {edit ? (
              <input type="range" min={0} max={100} step={5} value={prog ?? p.progress} aria-label="Progress"
                onChange={(e) => setProg(Number(e.target.value))} onPointerUp={commitProgress} onKeyUp={commitProgress}
                className="mt-3 w-full accent-[var(--ink)]" />
            ) : <Progress className="mt-3" value={p.progress} />}
            <p className="mt-2 text-sm text-slate">{p.done_tasks} of {p.done_tasks + p.open_tasks} tasks done{p.next_milestone ? ` · next payment: ${p.next_milestone.title}, ${dueLabel(p.next_milestone.due_date)}` : ''}</p>
          </Panel>
          <Panel className="ledger px-4">
            <Kv className="py-3" k="Stage" v={st.label} />
            <Kv className="py-3" k="Deal" v={projectDeals[p.type] ?? p.type} />
            {p.start_date && <Kv className="py-3" k="Started" v={day(p.start_date)} />}
            {p.deadline && <Kv className="py-3" k="Deadline" v={<span className={cn(late && 'font-medium text-khata')}>{day(p.deadline)}</span>} />}
            {p.delivered_on && <Kv className="py-3" k="Delivered" v={day(p.delivered_on)} />}
            {p.lead_name && <Kv className="py-3" k="Lead" v={p.lead_name} />}
            {p.product_name && <Kv className="py-3" k="Product" v={p.product_name} />}
            {p.probability != null && st.group === 'pipeline' && <Kv className="py-3" k="Chance of winning" v={pct(p.probability)} />}
          </Panel>
          {p.description && (
            <Sub title="About">
              <Panel className="p-4"><p className="whitespace-pre-wrap break-words">{p.description}</p></Panel>
            </Sub>
          )}
          {p.links?.length > 0 && (
            <Sub title="Links">
              <Panel className="ledger overflow-hidden">
                {p.links.map((l, i) => (
                  <a key={i} href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunk/60">
                    <ExternalLink className="size-4 shrink-0 text-faint" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{l.label || l.url}</span>
                  </a>
                ))}
              </Panel>
            </Sub>
          )}
          {(p.meetings?.length ?? 0) > 0 && (
            <Sub title="Meetings">
              <Panel className="ledger overflow-hidden">
                {p.meetings!.map((m) => (
                  <Link key={m.id} to={`/plan/meetings/${m.id}`} className="block px-4 py-3 transition-colors hover:bg-sunk/60">
                    <span className="block truncate font-medium">{m.title}</span>
                    <span className="block text-sm text-slate">{day(m.starts_at)}</span>
                  </Link>
                ))}
              </Panel>
            </Sub>
          )}
          {(p.ideas?.length ?? 0) > 0 && (
            <Sub title="From ideas">
              <Panel className="ledger overflow-hidden">
                {p.ideas!.map((i) => <Link key={i.id} to={`/ideas/${i.id}`} className="block truncate px-4 py-3 font-medium transition-colors hover:bg-sunk/60">{i.title}</Link>)}
              </Panel>
            </Sub>
          )}
        </Part>

        {fin && (
          <Part id="money" title="Money">
            <ProjectMoney p={p} />
          </Part>
        )}

        <Part id="tasks" title="Tasks" count={p.open_tasks}>
          <Panel className="ledger overflow-hidden">
            {can('plan.edit') && <QuickTask preset={{ project_id: p.id }} placeholder={`Add a task to ${p.name}`} />}
            {openTasks.map((t) => <TaskRow key={t.id} t={t} showProject={false} />)}
            {doneTasks.map((t) => <TaskRow key={t.id} t={t} showProject={false} />)}
            {!p.tasks?.length && <p className="px-4 py-6 text-center text-slate">No tasks yet.</p>}
          </Panel>
        </Part>

        <Part id="files" title="Files and notes">
          <Attachments entityType="projects" entityId={p.id} canEdit={edit} title="Files, designs, documents" />
          <Sub title="Notes and discussion"><Comments entityType="projects" entityId={p.id} placeholder="Write a note for the team" /></Sub>
        </Part>
      </div>

      {edit && <StageSheet project={p} open={stageOpen} onClose={() => setStageOpen(false)} />}
    </Page>
  )
}

/** One of the page's main parts (what used to be a tab), with a heading and a rule above it. */
function Part({ id, title, count, children }: { id: PartKey; title: string; count?: number; children: ReactNode }) {
  return (
    <div id={parts[id]} className="scroll-mt-20 border-t border-rule pt-6 first:border-t-0 first:pt-0 md:scroll-mt-8">
      <Section className="gap-4" title={<>{title}{count ? <span className="num ml-1.5 font-normal text-faint">{count}</span> : null}</>}>
        {children}
      </Section>
    </div>
  )
}

/** A smaller heading inside a part. */
function Sub({ title, sub, action, children }: { title: string; sub?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-slate">{title}</h3>
          {sub && <p className="text-sm text-faint">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

function ProjectMoney({ p }: { p: Project }) {
  const nav = useNavigate()
  const { can } = useCompany()
  const contract = p.contract_value ?? 0
  const received = p.received ?? 0
  const remaining = contract - received
  const profit = received - (p.expenses ?? 0)
  const record = can('finance.edit')
  const split = can('finance.distribute') && (p.undistributed ?? 0) > 0
  return (
    <>
      <Panel className="overflow-hidden">
        {contract > 0 && (
          <div className="px-4 pt-4 pb-1">
            <Progress value={(received / contract) * 100} tone="in" />
            <p className="mt-2 text-sm text-slate">{remaining > 0 ? `${money(remaining)} still to come` : 'Fully paid'}</p>
          </div>
        )}
        <div className="ledger px-4">
          <Kv className="py-3" k="Contract value" v={contract ? <span className="num">{money(contract)}</span> : <span className="text-faint">Not set</span>} />
          <Kv className="py-3" k="Received" v={<Amount value={received} />} />
          <Kv className="py-3" k="Spent on it" v={<span className="num">−{money(p.expenses ?? 0)}</span>} />
          <Kv className="py-3" k={<span className="font-semibold text-ink">Project profit</span>} v={<span className={cn('num font-semibold', profit < 0 && 'text-khata')}>{money(profit)}</span>} />
          {p.undistributed != null && <Kv className="py-3" k="Not split yet" v={<span className="num">{money(p.undistributed)}</span>} />}
        </div>
        {(record || split) && (
          <div className="flex flex-col gap-2 border-t border-rule p-4">
            {split && <Button variant="primary" block data-help="work.project.split" onClick={() => nav(`/money/distributions/new?project=${p.id}`)}>Split this profit</Button>}
            {record && (
              <Button block icon={<Plus className="size-4" />} data-help="work.project.payment"
                onClick={() => quick.open({ type: 'txn', kind: 'income', preset: { project_id: p.id, client_id: p.client_id, amount: remaining > 0 ? remaining : (null as unknown as number) } })}>
                Record a payment
              </Button>
            )}
          </div>
        )}
      </Panel>

      <Milestones p={p} />

      <Sub title="Entries" action={record && (
        <Button size="sm" variant="quiet" icon={<Plus className="size-4" />} data-help="work.project.expense" onClick={() => quick.open({ type: 'txn', kind: 'expense', preset: { project_id: p.id } })}>Add expense</Button>
      )}>
        {(p.transactions ?? []).length === 0 ? <Empty title="No money recorded for this project yet" /> : (
          <Panel className="ledger overflow-hidden">{p.transactions!.map((t) => <TxnRow key={t.id} t={t} onClick={() => nav(`/money/history?txn=${t.id}`)} />)}</Panel>
        )}
      </Sub>

      {can('finance.distribute') && <OwnerShares p={p} />}
    </>
  )
}

function Milestones({ p }: { p: Project }) {
  const { can } = useCompany()
  const confirm = useConfirm()
  const [adding, setAdding] = useState(false)
  const [m, setM] = useState<{ title: string; amount: number | null; due_date: string }>({ title: '', amount: null, due_date: '' })
  const save = useAction('save_milestone', { onSuccess: () => { setAdding(false); setM({ title: '', amount: null, due_date: '' }) } })
  const del = useAction('delete_record', { success: 'Removed' })
  const ms = p.milestones ?? []
  const edit = can('projects.edit')
  if (!edit && ms.length === 0) return null
  return (
    <Sub title="Payment plan" sub={ms.length ? undefined : 'Split the contract into payments: advance, design approval, delivery.'}
      action={edit && !adding && <Button size="sm" variant="quiet" icon={<Plus className="size-4" />} data-help="work.project.addPayment" onClick={() => setAdding(true)}>Add</Button>}>
      {(ms.length > 0 || adding) && (
        <Panel className="ledger overflow-hidden">
          {ms.map((x) => {
            const got = x.received ?? 0
            const full = x.amount ? got >= x.amount : got > 0
            const lateStep = !full && !!x.due_date && (daysFrom(x.due_date) ?? 0) < 0
            const meta = full ? 'Paid in full' : [x.due_date && dueLabel(x.due_date), got > 0 && `received ${money(got)}`].filter(Boolean).join(' · ') || 'No date'
            return (
              <div key={x.id} data-help="work.project.step" className="flex items-center gap-3 px-4 py-3">
                <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', full ? 'bg-rupee' : got > 0 ? 'bg-saffron' : 'bg-rule-strong')} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{x.title}</p>
                  <p className={cn('truncate text-sm text-slate', lateStep && 'text-khata', full && 'text-rupee')}>{meta}</p>
                </div>
                {x.amount ? <span className="num shrink-0 font-medium">{money(x.amount)}</span> : null}
                {can('finance.edit') && !full && (
                  <Button size="sm" data-help="work.project.received"
                    onClick={() => quick.open({ type: 'txn', kind: 'income', preset: { project_id: p.id, milestone_id: x.id, client_id: p.client_id, amount: x.amount ? x.amount - got : (null as unknown as number), title: `${p.name}: ${x.title}` } })}>
                    Received
                  </Button>
                )}
                {edit && got === 0 && (
                  <IconButton size="sm" label={`Remove ${x.title}`} onClick={async () => { if (await confirm({ title: `Remove ${x.title}?`, confirm: 'Remove', danger: true })) del.mutate({ type: 'milestones', id: x.id }) }}>
                    <Trash2 className="size-4" />
                  </IconButton>
                )}
              </div>
            )
          })}
          {adding && (
            <div className="flex flex-col gap-3 p-4">
              <Input label="Payment" placeholder="e.g. 50% advance" value={m.title} onChange={(e) => setM({ ...m, title: e.target.value })} autoFocus />
              <AmountInput size="md" label="Amount" value={m.amount} onChange={(v) => setM({ ...m, amount: v })} />
              <Input label="Due date" type="date" value={m.due_date} onChange={(e) => setM({ ...m, due_date: e.target.value })} />
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="quiet" onClick={() => setAdding(false)}>Cancel</Button>
                <Button variant="primary" loading={save.isPending} disabled={!m.title.trim()}
                  onClick={() => save.mutate({ project_id: p.id, title: m.title.trim(), amount: m.amount, due_date: m.due_date || null, sort: ms.length })}>Add payment</Button>
              </div>
            </div>
          )}
        </Panel>
      )}
    </Sub>
  )
}

function OwnerShares({ p }: { p: Project }) {
  const { owners } = useCompany()
  const [editing, setEditing] = useState(false)
  const [lines, setLines] = useState<Record<string, number>>(() => Object.fromEntries((p.shares ?? []).map((s) => [s.owner_id, Number(s.profit_pct)])))
  const setShares = useAction('set_project_shares', { success: 'Saved', onSuccess: () => setEditing(false) })
  const sum = Object.values(lines).reduce((s, v) => s + (v || 0), 0)
  const has = !!p.shares?.length
  return (
    <Sub title="Owner shares for this project">
      <Panel className="p-4">
        <p className="text-sm text-slate">{has ? 'This project uses its own percentages when profit is split.' : 'Uses the company’s usual percentages. Set different ones if this project was a special deal.'}</p>
        {editing ? (
          <div className="mt-3 flex flex-col gap-3">
            <div className="ledger">
              {owners.filter((o) => o.status === 'active').map((o) => (
                <label key={o.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">{o.name}</span>
                  <span className="flex shrink-0 items-center gap-1 text-sm text-slate">
                    <input type="number" min={0} max={100} step="0.01" inputMode="decimal" value={lines[o.id] ?? ''} aria-label={`${o.name}'s share`}
                      onChange={(e) => setLines({ ...lines, [o.id]: Number(e.target.value) })}
                      className="num h-10 w-24 rounded-lg border border-rule-strong bg-sheet px-2 text-right text-base text-ink focus:border-indigo focus:outline-none" />%
                  </span>
                </label>
              ))}
            </div>
            {Math.abs(sum - 100) > 0.001 && sum > 0 && <p className="text-sm text-saffron">Adds up to {pct(sum, 2)}. It needs to be 100%.</p>}
            <div className="flex flex-col gap-2">
              <Button variant="primary" block loading={setShares.isPending} disabled={Math.abs(sum - 100) > 0.001}
                onClick={() => setShares.mutate({ project_id: p.id, lines: Object.entries(lines).filter(([, v]) => v > 0).map(([owner_id, profit_pct]) => ({ owner_id, profit_pct })) })}>Save shares</Button>
              {has && <Button block data-help="work.project.sharesDefault" onClick={() => setShares.mutate({ project_id: p.id, lines: [] })}>Use company default</Button>}
              <Button variant="quiet" block onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <>
            {has && (
              <ul className="ledger mt-3 text-sm">
                {p.shares!.map((s) => <li key={s.owner_id} className="flex justify-between gap-3 py-2"><span className="truncate">{s.name}</span><span className="num">{pct(s.profit_pct, 2)}</span></li>)}
              </ul>
            )}
            <Button size="sm" className="mt-3" data-help={has ? 'work.project.sharesChange' : 'work.project.shares'} onClick={() => setEditing(true)}>
              {has ? 'Change project shares' : 'Set project shares'}
            </Button>
          </>
        )}
      </Panel>
    </Sub>
  )
}
