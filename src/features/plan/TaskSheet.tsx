import { useState } from 'react'
import { addDays, nextMonday } from 'date-fns'
import { Plus, Trash2, X } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { iso, today } from '@/lib/dates'
import type { ChecklistItem, Project, Task } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { Avatar } from '@/components/ui/bits'
import { useConfirm } from '@/components/ui/confirm'
import { Comments } from '@/components/shared/Comments'
import { cn } from '@/lib/cn'

const priorities: { value: Task['priority']; label: string; dot?: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Normal' },
  { value: 'high', label: 'High', dot: 'bg-saffron' },
  { value: 'urgent', label: 'Urgent', dot: 'bg-khata' },
]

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
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const save = useAction<Task>('save_task', { success: edit ? 'Saved' : 'Task added', onSuccess: onClose })
  const del = useAction('delete_record', { success: 'Task deleted', onSuccess: onClose })
  const active = members.filter((m) => m.status !== 'disabled')
  const quickDates = [
    { label: 'Today', value: today() },
    { label: 'Tomorrow', value: iso(addDays(new Date(), 1)) },
    { label: 'Next week', value: iso(nextMonday(new Date())) },
  ]
  const editable = can('plan.edit')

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
            <Button variant="quiet" size="lg" aria-label="Delete task" onClick={async () => {
              if (await confirm({ title: 'Delete this task?', confirm: 'Delete', danger: true })) del.mutate({ type: 'tasks', id: edit.id })
            }}><Trash2 className="size-4" /></Button>
          )}
          <Button variant="primary" size="lg" block loading={save.isPending} disabled={!f.title.trim()} onClick={submit}>{edit ? 'Save' : 'Add task'}</Button>
        </div>
      )}>
      <div className="flex flex-col gap-4">
        <Input label="What needs doing" value={f.title} onChange={(e) => set('title', e.target.value)} autoFocus={!edit} disabled={!editable}
          onKeyDown={(e) => { if (e.key === 'Enter' && !edit && f.title.trim()) submit() }} />
        {edit && (
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-sunk p-1">
            {(['todo', 'doing', 'done'] as const).map((s) => (
              <button key={s} type="button" disabled={!editable} onClick={() => set('status', s)} aria-pressed={f.status === s}
                className={cn('h-9 rounded-lg text-sm font-medium', f.status === s ? 'bg-sheet text-ink shadow-sm' : 'text-slate')}>
                {s === 'todo' ? 'To do' : s === 'doing' ? 'Doing' : 'Done'}
              </button>
            ))}
          </div>
        )}
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate">Who</p>
          <div className="flex flex-wrap gap-1.5">
            {active.map((m) => (
              <button key={m.id} type="button" onClick={() => set('assignee_id', f.assignee_id === m.id ? '' : m.id)} aria-pressed={f.assignee_id === m.id}
                className={cn('flex h-9 items-center gap-2 rounded-full pr-3 pl-1 text-sm', f.assignee_id === m.id ? 'bg-ink text-on-ink' : 'bg-sunk text-slate hover:text-ink')}>
                <Avatar name={m.full_name} color={m.color} size={26} /> {m.id === me.id ? 'Me' : m.full_name.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate">When</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {quickDates.map((d) => (
              <button key={d.label} type="button" onClick={() => set('due_date', f.due_date === d.value ? '' : d.value)} aria-pressed={f.due_date === d.value}
                className={cn('h-9 rounded-full px-3 text-sm', f.due_date === d.value ? 'bg-ink text-on-ink' : 'bg-sunk text-slate hover:text-ink')}>{d.label}</button>
            ))}
            <input type="date" aria-label="Due date" value={f.due_date} onChange={(e) => set('due_date', e.target.value)}
              className="h-9 rounded-full border border-rule-strong bg-sheet px-3 text-sm" />
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate">Priority</p>
          <div className="flex flex-wrap gap-1.5">
            {priorities.map((p) => (
              <button key={p.value} type="button" onClick={() => set('priority', p.value)} aria-pressed={f.priority === p.value}
                className={cn('flex h-9 items-center gap-1.5 rounded-full px-3 text-sm', f.priority === p.value ? 'bg-ink text-on-ink' : 'bg-sunk text-slate hover:text-ink')}>
                {p.dot && <span className={cn('size-2 rounded-full', p.dot)} />}{p.label}
              </button>
            ))}
          </div>
        </div>
        <Textarea label="Notes" value={f.notes} onChange={(e) => set('notes', e.target.value)} rows={2} placeholder="Details, links, anything useful" />
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate">Checklist</p>
          <ul className="flex flex-col gap-1">
            {f.checklist.map((c, i) => (
              <li key={i} className="flex items-center gap-2">
                <input type="checkbox" checked={c.done} aria-label={c.text} onChange={() => set('checklist', f.checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))} className="size-4 accent-[var(--rupee)]" />
                <span className={cn('flex-1', c.done && 'text-faint line-through')}>{c.text}</span>
                <button type="button" aria-label="Remove" onClick={() => set('checklist', f.checklist.filter((_, j) => j !== i))} className="p-1 text-faint hover:text-ink"><X className="size-4" /></button>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex items-center gap-2">
            <Plus className="size-4 text-faint" />
            <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Add a step"
              onKeyDown={(e) => { if (e.key === 'Enter' && item.trim()) { e.preventDefault(); set('checklist', [...f.checklist, { text: item.trim(), done: false }]); setItem('') } }}
              className="h-9 flex-1 bg-transparent placeholder:text-faint focus:outline-none" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {(projects.data ?? []).length > 0 && (
            <Select label="Project" value={f.project_id} onChange={(e) => set('project_id', e.target.value)} placeholder="None">
              {projects.data!.filter((p) => !['closed', 'lost'].includes(p.status) || p.id === f.project_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          )}
          <Select label="Repeats" value={f.repeat} onChange={(e) => set('repeat', e.target.value as Task['repeat'])}>
            <option value="none">Doesn't repeat</option>
            <option value="daily">Every day</option>
            <option value="weekly">Every week</option>
            <option value="monthly">Every month</option>
          </Select>
        </div>
        {edit && (edit.idea_title || edit.goal_title || edit.meeting_title) && (
          <p className="text-sm text-slate">From {edit.idea_title ? `idea: ${edit.idea_title}` : edit.goal_title ? `goal: ${edit.goal_title}` : `meeting: ${edit.meeting_title}`}</p>
        )}
        {edit && <div className="border-t border-rule pt-4"><Comments entityType="tasks" entityId={edit.id} /></div>}
      </div>
    </Sheet>
  )
}
