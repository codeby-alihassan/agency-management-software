import { useEffect, useRef, useState, type ReactNode } from 'react'
import { addDays, format, nextMonday, parseISO } from 'date-fns'
import { CalendarDays, ChevronsUpDown, CircleDot, Flag, FolderKanban, Plus, Repeat, Trash2, UserRound, X } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { daysFrom, iso, today } from '@/lib/dates'
import type { ChecklistItem, Project, Task } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/field'
import { Avatar } from '@/components/ui/bits'
import { useConfirm } from '@/components/ui/confirm'
import { Comments } from '@/components/shared/Comments'
import { cn } from '@/lib/cn'

const statuses: { value: Task['status']; label: string; dot: string }[] = [
  { value: 'todo', label: 'To do', dot: 'border-2 border-rule-strong' },
  { value: 'doing', label: 'Doing', dot: 'bg-indigo' },
  { value: 'done', label: 'Done', dot: 'bg-rupee' },
]

const priorities: { value: Task['priority']; label: string; dot?: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Normal' },
  { value: 'high', label: 'High', dot: 'bg-saffron' },
  { value: 'urgent', label: 'Urgent', dot: 'bg-khata' },
]

const repeats: { value: Task['repeat']; label: string }[] = [
  { value: 'none', label: 'Doesn’t repeat' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
]

// "Pick a date…" in the date list shows a date box under it
const PICK = '__pick'

function dateLabel(v: string) {
  const diff = daysFrom(v)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  const d = parseISO(v)
  return format(d, d.getFullYear() === new Date().getFullYear() ? 'EEE d MMM' : 'EEE d MMM yyyy')
}

// An invisible native picker over the whole row, so a tap anywhere on the row opens the phone's own list.
const overlay = 'absolute inset-0 size-full cursor-pointer appearance-none opacity-0 text-[16px] disabled:cursor-default'

/** One line of the task's details: what it is on the left, the current choice on the right. */
function PickRow({ icon, label, value, disabled, children }: { icon: ReactNode; label: string; value: ReactNode; disabled?: boolean; children: ReactNode }) {
  return (
    <div className={cn(
      'relative flex min-h-12 items-center gap-3 px-4 py-2 has-[select:focus-visible]:ring-2 has-[select:focus-visible]:ring-indigo has-[select:focus-visible]:ring-inset',
      !disabled && 'transition-colors hover:bg-sunk/60 active:bg-sunk',
    )}>
      <span aria-hidden className="shrink-0 text-faint [&>svg]:size-[18px]">{icon}</span>
      <span aria-hidden className="shrink-0 text-slate">{label}</span>
      <span aria-hidden className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">{value}</span>
      {!disabled && <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-faint" />}
      {children}
    </div>
  )
}

export default function TaskSheet({ open, onClose, edit, preset }: { open: boolean; onClose: () => void; edit?: Task; preset?: Partial<Task> }) {
  const { members, me, can } = useCompany()
  const confirm = useConfirm()
  const projects = useApi<Project[]>('list_projects', can('projects.view') ? {} : null)
  const src = { ...preset, ...edit }
  const [f, setF] = useState({
    title: src.title ?? '',
    notes: src.notes ?? '',
    status: src.status ?? 'todo',
    priority: src.priority ?? 'medium',
    due_date: src.due_date ?? '',
    assignee_id: src.assignee_id ?? (edit ? '' : me.id),
    project_id: src.project_id ?? '',
    repeat: src.repeat ?? 'none',
    checklist: (src.checklist ?? []) as ChecklistItem[],
  })
  const [item, setItem] = useState('')
  const [picking, setPicking] = useState(false)
  const dateRef = useRef<HTMLInputElement>(null)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const save = useAction<Task>('save_task', { success: edit ? 'Saved' : 'Task added', onSuccess: onClose })
  const del = useAction('delete_record', { success: 'Task deleted', onSuccess: onClose })
  const editable = can('plan.edit')

  // after "Pick a date…", open the date picker where the browser allows it
  useEffect(() => {
    if (!picking) return
    const el = dateRef.current
    try {
      el?.showPicker()
    } catch {
      el?.focus()
    }
  }, [picking])

  const people = members.filter((m) => m.status !== 'disabled' || m.id === f.assignee_id)
  const assignee = members.find((m) => m.id === f.assignee_id)
  const nextWeek = iso(nextMonday(new Date()))
  const quickDates = [
    { value: '', label: 'No date' },
    { value: today(), label: 'Today' },
    { value: iso(addDays(new Date(), 1)), label: 'Tomorrow' },
    { value: nextWeek, label: `Next week (${format(parseISO(nextWeek), 'EEE d MMM')})` },
  ].filter((o, i, all) => all.findIndex((x) => x.value === o.value) === i)
  const custom = !!f.due_date && !quickDates.some((o) => o.value === f.due_date)
  const late = !!f.due_date && f.status !== 'done' && (daysFrom(f.due_date) ?? 0) < 0
  const status = statuses.find((s) => s.value === f.status) ?? statuses[0]
  const priority = priorities.find((p) => p.value === f.priority) ?? priorities[1]
  const projectList = (projects.data ?? []).filter((p) => !['closed', 'lost'].includes(p.status) || p.id === f.project_id)
  const project = projects.data?.find((p) => p.id === f.project_id)
  const doneSteps = f.checklist.filter((c) => c.done).length

  function submit() {
    const list = item.trim() ? [...f.checklist, { text: item.trim(), done: false }] : f.checklist
    save.mutate({
      ...(edit ? { id: edit.id, version: edit.version } : { idea_id: preset?.idea_id ?? null, goal_id: preset?.goal_id ?? null, meeting_id: preset?.meeting_id ?? null }),
      ...f, checklist: list, due_date: f.due_date || null, assignee_id: f.assignee_id || null, project_id: f.project_id || null, notes: f.notes || null,
    })
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={edit ? 'Task' : 'New task'}
      footer={editable && (
        <div className="flex gap-2">
          {edit && (
            <Button variant="quiet" size="lg" aria-label="Delete task" data-help="work.task.delete" onClick={async () => {
              if (await confirm({ title: 'Delete this task?', confirm: 'Delete', danger: true })) del.mutate({ type: 'tasks', id: edit.id })
            }}><Trash2 className="size-4" /></Button>
          )}
          <Button variant="primary" size="lg" block loading={save.isPending} disabled={!f.title.trim()} onClick={submit}>{edit ? 'Save' : 'Add task'}</Button>
        </div>
      )}>
      <div className="flex flex-col gap-5">
        <Input label="What needs doing" value={f.title} onChange={(e) => set('title', e.target.value)} autoFocus={!edit} disabled={!editable}
          onKeyDown={(e) => { if (e.key === 'Enter' && !edit && f.title.trim()) submit() }} />

        <div className="ledger overflow-hidden rounded-2xl bg-sheet">
          {edit && (
            <PickRow icon={<CircleDot />} label="Status" disabled={!editable}
              value={<><span className={cn('size-2.5 shrink-0 rounded-full', status.dot)} /><span className="truncate">{status.label}</span></>}>
              <select aria-label="Status" className={overlay} disabled={!editable} value={f.status} onChange={(e) => set('status', e.target.value as Task['status'])}>
                {statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </PickRow>
          )}

          <PickRow icon={<UserRound />} label="Who" disabled={!editable}
            value={f.assignee_id ? (
              <>
                <Avatar name={assignee?.full_name ?? edit?.assignee_name} color={assignee?.color ?? edit?.assignee_color} size={22} />
                <span className="truncate">{f.assignee_id === me.id ? 'Me' : assignee?.full_name ?? edit?.assignee_name ?? 'Someone'}</span>
              </>
            ) : <span className="text-faint">Nobody yet</span>}>
            <select aria-label="Who does it" className={overlay} disabled={!editable} value={f.assignee_id} onChange={(e) => set('assignee_id', e.target.value)}>
              <option value="">Nobody yet</option>
              {people.map((m) => <option key={m.id} value={m.id}>{m.id === me.id ? `Me (${m.full_name})` : m.full_name}</option>)}
              {f.assignee_id && !people.some((m) => m.id === f.assignee_id) && <option value={f.assignee_id}>{edit?.assignee_name ?? 'Someone'}</option>}
            </select>
          </PickRow>

          <PickRow icon={<CalendarDays />} label="Due" disabled={!editable}
            value={f.due_date ? <span className={cn('truncate', late && 'font-medium text-khata')}>{dateLabel(f.due_date)}</span> : <span className="text-faint">No date</span>}>
            <select aria-label="Due date" className={overlay} disabled={!editable} value={picking && !custom ? PICK : f.due_date}
              onChange={(e) => {
                const v = e.target.value
                if (v === PICK) setPicking(true)
                else {
                  setPicking(false)
                  set('due_date', v)
                }
              }}>
              {quickDates.map((o) => <option key={o.value || 'none'} value={o.value}>{o.label}</option>)}
              {custom && <option value={f.due_date}>{dateLabel(f.due_date)}</option>}
              <option value={PICK}>Pick a date…</option>
            </select>
          </PickRow>
          {(picking || custom) && (
            <label className="flex min-h-12 items-center gap-3 px-4 py-2">
              <span aria-hidden className="w-[18px] shrink-0" />
              <span className="shrink-0 text-slate">Date</span>
              <input ref={dateRef} type="date" value={f.due_date} disabled={!editable}
                onChange={(e) => { set('due_date', e.target.value); setPicking(false) }}
                className="ml-auto h-9 min-w-0 rounded-lg border border-rule-strong bg-sheet px-2.5 text-[16px] focus:border-indigo focus:outline-none" />
            </label>
          )}

          <PickRow icon={<Flag />} label="Priority" disabled={!editable}
            value={<>{priority.dot && <span className={cn('size-2.5 shrink-0 rounded-full', priority.dot)} />}<span className="truncate">{priority.label}</span></>}>
            <select aria-label="Priority" className={overlay} disabled={!editable} value={f.priority} onChange={(e) => set('priority', e.target.value as Task['priority'])}>
              {priorities.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </PickRow>

          {projectList.length > 0 && (
            <PickRow icon={<FolderKanban />} label="Project" disabled={!editable}
              value={project ? <span className="truncate">{project.name}</span> : f.project_id && edit?.project_name ? <span className="truncate">{edit?.project_name}</span> : <span className="text-faint">None</span>}>
              <select aria-label="Project" className={overlay} disabled={!editable} value={f.project_id} onChange={(e) => set('project_id', e.target.value)}>
                <option value="">None</option>
                {projectList.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                {f.project_id && !projectList.some((p) => p.id === f.project_id) && <option value={f.project_id}>{edit?.project_name ?? 'This project'}</option>}
              </select>
            </PickRow>
          )}

          <PickRow icon={<Repeat />} label="Repeats" disabled={!editable}
            value={<span className={cn('truncate', f.repeat === 'none' && 'text-faint')}>{repeats.find((r) => r.value === f.repeat)?.label}</span>}>
            <select aria-label="Repeats" className={overlay} disabled={!editable} value={f.repeat} onChange={(e) => set('repeat', e.target.value as Task['repeat'])}>
              {repeats.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </PickRow>
        </div>

        <Textarea label="Notes" value={f.notes} onChange={(e) => set('notes', e.target.value)} rows={2} placeholder="Details, links, anything useful" disabled={!editable} />

        {(editable || f.checklist.length > 0) && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate">
              Checklist {f.checklist.length > 0 && <span className="num font-normal text-faint">{doneSteps}/{f.checklist.length}</span>}
            </p>
            <div className="ledger overflow-hidden rounded-2xl bg-sheet">
              {f.checklist.map((c, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-1.5">
                  <input type="checkbox" checked={c.done} aria-label={c.text} disabled={!editable}
                    onChange={() => set('checklist', f.checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                    className="size-[18px] shrink-0 accent-[var(--rupee)]" />
                  <span className={cn('min-w-0 flex-1 py-1.5 break-words', c.done && 'text-faint line-through')}>{c.text}</span>
                  {editable && (
                    <button type="button" aria-label={`Remove ${c.text}`} onClick={() => set('checklist', f.checklist.filter((_, j) => j !== i))}
                      className="-mr-2 inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-faint hover:bg-sunk hover:text-ink"><X className="size-4" /></button>
                  )}
                </div>
              ))}
              {editable && (
                <div className="flex items-center gap-3 px-4">
                  <Plus className="size-[18px] shrink-0 text-faint" aria-hidden />
                  <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Add a step" aria-label="Add a step"
                    onKeyDown={(e) => { if (e.key === 'Enter' && item.trim()) { e.preventDefault(); set('checklist', [...f.checklist, { text: item.trim(), done: false }]); setItem('') } }}
                    className="h-11 min-w-0 flex-1 bg-transparent placeholder:text-faint focus:outline-none" />
                </div>
              )}
            </div>
          </div>
        )}

        {edit && (edit.idea_title || edit.goal_title || edit.meeting_title) && (
          <p className="px-1 text-sm text-slate">From {edit.idea_title ? `idea: ${edit.idea_title}` : edit.goal_title ? `goal: ${edit.goal_title}` : `meeting: ${edit.meeting_title}`}</p>
        )}
        {edit && <div className="border-t border-rule pt-4"><Comments entityType="tasks" entityId={edit.id} /></div>}
      </div>
    </Sheet>
  )
}
