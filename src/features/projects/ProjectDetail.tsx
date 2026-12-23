import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money, pct } from '@/lib/money'
import { day, dueLabel } from '@/lib/dates'
import type { Project, Task } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { AvatarStack, Chip, Empty, Kv, Panel, Progress, Section, Segmented, Skeleton } from '@/components/ui/bits'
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
import { projectStatus, statusOrder } from './shared'

type Tab = 'overview' | 'money' | 'tasks' | 'files'

export default function ProjectDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) ?? 'overview'
  const { can, members } = useCompany()
  const confirm = useConfirm()
  const q = useApi<Project>('get_project', { id })
  const save = useAction<Project>('save_project', { success: 'Saved' })
  const del = useAction('delete_record', { success: 'Project moved to trash', onSuccess: () => nav('/projects') })
  const p = q.data
  if (q.error) return <Page width="narrow"><Empty title="This project couldn't be opened">{q.error.message}</Empty></Page>
  if (!p) return <Page width="narrow"><Skeleton className="h-96" /></Page>
  const edit = can('projects.edit')
  const fin = can('finance.view') && p.contract_value !== undefined
  const team = members.filter((m) => p.member_ids?.includes(m.id) || m.id === p.lead_member_id)
  const remaining = (p.contract_value ?? 0) - (p.received ?? 0)

  return (
    <Page>
      <PageHeader
        back="/projects"
        title={p.name}
        sub={<span className="flex flex-wrap items-center gap-2">
          {p.number && <span className="text-faint">#{p.number}</span>}
          {p.client_name && <Link to={`/projects/clients/${p.client_id}`} className="hover:underline">{p.client_name}</Link>}
          {p.category && <span>· {p.category}</span>}
        </span>}
        actions={edit && (
          <>
            <IconButton label="Edit project" onClick={() => quick.open({ type: 'project', edit: p })}><Pencil className="size-4" /></IconButton>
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
            <select aria-label="Status" value={p.status} onChange={(e) => save.mutate({ id: p.id, version: p.version, status: e.target.value })}
              className="h-8 rounded-full border border-rule-strong bg-sheet px-3 text-sm font-medium">
              {statusOrder.map((s) => <option key={s} value={s}>{projectStatus[s].label}</option>)}
            </select>
          ) : <Chip tone={projectStatus[p.status].tone}>{projectStatus[p.status].label}</Chip>}
          {p.deadline && <Chip tone={new Date(p.deadline) < new Date() && projectStatus[p.status].group !== 'done' ? 'out' : 'neutral'}>Due {dueLabel(p.deadline)}</Chip>}
          {team.length > 0 && <AvatarStack people={team.map((m) => ({ name: m.full_name, color: m.color }))} />}
        </div>
      </PageHeader>

      <Segmented<Tab> className="mb-5" value={tab} onChange={(t) => setParams(t === 'overview' ? {} : { tab: t }, { replace: true })} options={[
        { value: 'overview', label: 'Overview' },
        ...(fin ? [{ value: 'money' as Tab, label: 'Money' }] : []),
        { value: 'tasks', label: 'Tasks', count: p.open_tasks },
        { value: 'files', label: 'Files and notes' },
      ]} />

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="flex flex-col gap-6">
            <Panel className="p-5">
              <div className="flex items-baseline justify-between">
                <h2 className="font-semibold">Progress</h2>
                <span className="num text-sm text-slate">{p.progress}%</span>
              </div>
              {edit ? (
                <input type="range" min={0} max={100} step={5} defaultValue={p.progress} aria-label="Progress"
                  onPointerUp={(e) => save.mutate({ id: p.id, version: p.version, progress: Number((e.target as HTMLInputElement).value) })}
                  onKeyUp={(e) => save.mutate({ id: p.id, version: p.version, progress: Number((e.target as HTMLInputElement).value) })}
                  className="mt-3 w-full accent-[var(--ink)]" />
              ) : <Progress className="mt-3" value={p.progress} />}
              <p className="mt-2 text-sm text-slate">{p.done_tasks} of {p.done_tasks + p.open_tasks} tasks done{p.next_milestone ? ` · next payment: ${p.next_milestone.title}, ${dueLabel(p.next_milestone.due_date)}` : ''}</p>
            </Panel>
            {p.description && <Section title="About"><p className="whitespace-pre-wrap">{p.description}</p></Section>}
            {fin && <Milestones p={p} />}
            {p.links?.length > 0 && (
              <Section title="Links">
                <Panel className="ledger overflow-hidden">
                  {p.links.map((l, i) => (
                    <a key={i} href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 py-3 hover:bg-sunk/60">
                      <ExternalLink className="size-4 text-faint" /><span className="truncate">{l.label || l.url}</span>
                    </a>
                  ))}
                </Panel>
              </Section>
            )}
          </div>
          <div className="flex flex-col gap-6">
            {fin && (
              <Panel className="p-5">
                <p className="text-sm text-slate">Received</p>
                <p className="num text-2xl font-semibold">{money(p.received ?? 0)}</p>
                {p.contract_value ? (
                  <>
                    <Progress className="mt-3" value={((p.received ?? 0) / p.contract_value) * 100} tone="in" />
                    <p className="mt-2 text-sm text-slate">of {money(p.contract_value)}. {remaining > 0 ? `${money(remaining)} still to come.` : 'Fully paid.'}</p>
                  </>
                ) : <p className="mt-1 text-sm text-slate">No contract value set.</p>}
                {can('finance.edit') && <Button className="mt-4" block onClick={() => quick.open({ type: 'txn', kind: 'income', preset: { project_id: p.id, client_id: p.client_id, amount: remaining > 0 ? remaining : null as unknown as number } })}>Record a payment</Button>}
              </Panel>
            )}
            <Panel className="ledger px-5">
              {p.start_date && <Kv k="Started" v={day(p.start_date)} />}
              {p.deadline && <Kv k="Deadline" v={day(p.deadline)} />}
              {p.delivered_on && <Kv k="Delivered" v={day(p.delivered_on)} />}
              {p.lead_name && <Kv k="Lead" v={p.lead_name} />}
              {p.product_name && <Kv k="Product" v={p.product_name} />}
              {p.probability != null && projectStatus[p.status].group === 'pipeline' && <Kv k="Chance of winning" v={pct(p.probability)} />}
            </Panel>
            {(p.meetings?.length ?? 0) > 0 && (
              <Section title="Meetings">
                <Panel className="ledger overflow-hidden">
                  {p.meetings!.map((m) => <Link key={m.id} to={`/plan/meetings/${m.id}`} className="block px-4 py-3 hover:bg-sunk/60"><span className="font-medium">{m.title}</span><span className="block text-sm text-slate">{day(m.starts_at)}</span></Link>)}
                </Panel>
              </Section>
            )}
            {(p.ideas?.length ?? 0) > 0 && (
              <Section title="From ideas">
                <Panel className="ledger overflow-hidden">
                  {p.ideas!.map((i) => <Link key={i.id} to={`/ideas/${i.id}`} className="block px-4 py-3 font-medium hover:bg-sunk/60">{i.title}</Link>)}
                </Panel>
              </Section>
            )}
          </div>
        </div>
      )}

      {tab === 'money' && fin && <ProjectMoney p={p} />}

      {tab === 'tasks' && (
        <Panel className="ledger max-w-3xl overflow-hidden">
          {can('plan.edit') && <QuickTask preset={{ project_id: p.id }} placeholder={`Add a task to ${p.name}`} />}
          {(p.tasks ?? []).filter((t: Task) => t.status !== 'done').map((t) => <TaskRow key={t.id} t={t} showProject={false} />)}
          {(p.tasks ?? []).filter((t: Task) => t.status === 'done').map((t) => <TaskRow key={t.id} t={t} showProject={false} />)}
          {!p.tasks?.length && <p className="px-4 py-6 text-center text-slate">No tasks yet.</p>}
        </Panel>
      )}

      {tab === 'files' && (
        <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
          <Attachments entityType="projects" entityId={p.id} canEdit={edit} title="Files, designs, documents" />
          <Section title="Notes and discussion"><Comments entityType="projects" entityId={p.id} placeholder="Write a note for the team" /></Section>
        </div>
      )}
    </Page>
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
  return (
    <Section title="Payment plan" sub={ms.length ? undefined : 'Split the contract into payments: advance, design approval, delivery.'}
      action={edit && !adding && <Button size="sm" variant="quiet" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add</Button>}>
      {(ms.length > 0 || adding) && (
        <Panel className="ledger overflow-hidden">
          {ms.map((x) => {
            const got = x.received ?? 0
            const full = x.amount ? got >= x.amount : got > 0
            return (
              <div key={x.id} className="flex items-center gap-3 px-4 py-3">
                <span className={cn('size-2.5 shrink-0 rounded-full', full ? 'bg-rupee' : got > 0 ? 'bg-saffron' : 'bg-rule-strong')} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{x.title}</p>
                  <p className="text-sm text-slate">{[x.due_date && dueLabel(x.due_date), got > 0 && `received ${money(got)}`].filter(Boolean).join(' · ') || 'No date'}</p>
                </div>
                <span className="num font-medium">{x.amount ? money(x.amount) : ''}</span>
                {can('finance.edit') && !full && (
                  <Button size="sm" onClick={() => quick.open({ type: 'txn', kind: 'income', preset: { project_id: p.id, milestone_id: x.id, client_id: p.client_id, amount: x.amount ? x.amount - got : (null as unknown as number), title: `${p.name}: ${x.title}` } })}>Received</Button>
                )}
                {edit && got === 0 && (
                  <IconButton size="sm" label="Remove" onClick={async () => { if (await confirm({ title: `Remove ${x.title}?`, confirm: 'Remove', danger: true })) del.mutate({ type: 'milestones', id: x.id }) }}><Trash2 className="size-4" /></IconButton>
                )}
              </div>
            )
          })}
          {adding && (
            <div className="flex flex-col gap-3 p-4">
              <Input placeholder="e.g. 50% advance" value={m.title} onChange={(e) => setM({ ...m, title: e.target.value })} autoFocus />
              <div className="grid grid-cols-2 gap-3">
                <AmountInput size="md" value={m.amount} onChange={(v) => setM({ ...m, amount: v })} />
                <Input type="date" aria-label="Due date" value={m.due_date} onChange={(e) => setM({ ...m, due_date: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="quiet" onClick={() => setAdding(false)}>Cancel</Button>
                <Button variant="primary" loading={save.isPending} onClick={() => save.mutate({ project_id: p.id, title: m.title, amount: m.amount, due_date: m.due_date || null, sort: ms.length })}>Add payment</Button>
              </div>
            </div>
          )}
        </Panel>
      )}
    </Section>
  )
}

function ProjectMoney({ p }: { p: Project }) {
  const nav = useNavigate()
  const { can, owners } = useCompany()
  const [editShares, setEditShares] = useState(false)
  const [lines, setLines] = useState<Record<string, number>>(() => Object.fromEntries((p.shares ?? []).map((s) => [s.owner_id, Number(s.profit_pct)])))
  const setShares = useAction('set_project_shares', { success: 'Saved', onSuccess: () => setEditShares(false) })
  const profit = (p.received ?? 0) - (p.expenses ?? 0)
  const sum = Object.values(lines).reduce((s, v) => s + (v || 0), 0)
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <Section title="Entries" action={can('finance.edit') && <Button size="sm" variant="quiet" onClick={() => quick.open({ type: 'txn', kind: 'expense', preset: { project_id: p.id } })}>Add expense</Button>}>
        {(p.transactions ?? []).length === 0 ? <Empty title="No money recorded for this project" /> : (
          <Panel className="ledger overflow-hidden">{p.transactions!.map((t) => <TxnRow key={t.id} t={t} onClick={() => nav(`/money/history?txn=${t.id}`)} />)}</Panel>
        )}
      </Section>
      <div className="flex flex-col gap-6">
        <Panel className="px-5 py-3">
          <Kv k="Received" v={<span className="num">{money(p.received ?? 0)}</span>} />
          <Kv k="Spent on it" v={<span className="num">−{money(p.expenses ?? 0)}</span>} />
          <Kv k={<span className="font-semibold text-ink">Project profit</span>} v={<span className={cn('num font-semibold', profit < 0 && 'text-khata')}>{money(profit)}</span>} className="border-t border-rule" />
          {p.undistributed != null && <Kv k="Not split yet" v={<span className="num">{money(p.undistributed)}</span>} />}
          {can('finance.distribute') && (p.undistributed ?? 0) > 0 && <Button className="my-2" block variant="primary" onClick={() => nav(`/money/distributions/new?project=${p.id}`)}>Split this profit</Button>}
        </Panel>
        {can('finance.distribute') && (
          <Panel className="p-5">
            <h3 className="font-semibold">Owner shares for this project</h3>
            <p className="mt-1 text-sm text-slate">{p.shares?.length ? 'This project uses its own percentages when profit is split.' : 'Uses the company’s usual percentages. Set different ones if this project was a special deal.'}</p>
            {editShares ? (
              <div className="mt-3 flex flex-col gap-2">
                {owners.filter((o) => o.status === 'active').map((o) => (
                  <label key={o.id} className="flex items-center justify-between gap-3">
                    <span>{o.name}</span>
                    <span className="flex items-center gap-1 text-sm text-slate">
                      <input type="number" min={0} max={100} step="0.01" value={lines[o.id] ?? ''} onChange={(e) => setLines({ ...lines, [o.id]: Number(e.target.value) })}
                        className="num h-9 w-20 rounded-lg border border-rule-strong bg-sheet px-2 text-right text-base text-ink" />%
                    </span>
                  </label>
                ))}
                {Math.abs(sum - 100) > 0.001 && sum > 0 && <p className="text-sm text-saffron">Adds up to {pct(sum, 2)}. It needs to be 100%.</p>}
                <div className="mt-2 flex justify-end gap-2">
                  {!!p.shares?.length && <Button variant="quiet" onClick={() => setShares.mutate({ project_id: p.id, lines: [] })}>Use company default</Button>}
                  <Button variant="primary" loading={setShares.isPending} disabled={Math.abs(sum - 100) > 0.001}
                    onClick={() => setShares.mutate({ project_id: p.id, lines: Object.entries(lines).filter(([, v]) => v > 0).map(([owner_id, profit_pct]) => ({ owner_id, profit_pct })) })}>Save</Button>
                </div>
              </div>
            ) : (
              <>
                {!!p.shares?.length && <ul className="mt-3 text-sm">{p.shares.map((s) => <li key={s.owner_id} className="flex justify-between py-0.5"><span>{s.name}</span><span className="num">{pct(s.profit_pct, 2)}</span></li>)}</ul>}
                <Button size="sm" className="mt-3" onClick={() => setEditShares(true)}>{p.shares?.length ? 'Change' : 'Set project shares'}</Button>
              </>
            )}
          </Panel>
        )}
      </div>
    </div>
  )
}
