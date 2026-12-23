import { useState } from 'react'
import { motion } from 'motion/react'
import { Check, MessageSquare, Repeat } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { call } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { dueLabel } from '@/lib/dates'
import type { Task } from '@/lib/types'
import { Avatar } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { quick } from '@/app/quick'

const prio: Record<Task['priority'], string | null> = { urgent: 'bg-khata', high: 'bg-saffron', medium: null, low: null }

export function TaskRow({ t, showProject = true }: { t: Task; showProject?: boolean }) {
  const { can } = useCompany()
  const qc = useQueryClient()
  const [done, setDone] = useState(t.status === 'done')
  const editable = can('plan.edit')

  async function toggle() {
    const next = !done
    setDone(next)
    if (next) navigator.vibrate?.(8)
    try {
      await call('save_task', { id: t.id, version: t.version, status: next ? 'done' : 'todo' })
      if (next && t.repeat !== 'none') toast.success('Done. The next one is scheduled.')
      qc.invalidateQueries()
    } catch (e) {
      setDone(!next)
      toast.error((e as Error).message)
    }
  }
  const checklist = t.checklist?.length ? `${t.checklist.filter((c) => c.done).length}/${t.checklist.length}` : null
  const meta = [
    t.due_date && dueLabel(t.due_date),
    showProject && (t.project_name ?? t.idea_title ?? t.goal_title),
    checklist,
  ].filter(Boolean)

  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? 'Mark as not done' : 'Mark as done'}
        data-help="work.task.done"
        disabled={!editable}
        onClick={toggle}
        className={cn('mt-0.5 inline-flex size-[22px] shrink-0 items-center justify-center rounded-full border-2 transition-colors',
          done ? 'border-rupee bg-rupee text-white' : 'border-rule-strong hover:border-ink')}
      >
        {done && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.5, duration: 0.3 }}><Check className="size-3.5" strokeWidth={3} /></motion.span>}
      </button>
      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => quick.open({ type: 'task', edit: t })}>
        <p className={cn('flex items-center gap-2 leading-snug', done && 'text-faint line-through')}>
          {prio[t.priority] && !done && <span className={cn('size-1.5 shrink-0 rounded-full', prio[t.priority])} aria-label={`${t.priority} priority`} />}
          <span className="break-words">{t.title}</span>
        </p>
        {meta.length > 0 && (
          <p className={cn('mt-0.5 flex items-center gap-1.5 text-sm text-slate', t.overdue && !done && 'text-khata')}>
            {meta.join(' · ')}
            {t.repeat !== 'none' && <Repeat className="size-3" aria-label="Repeats" />}
            {t.comment_count > 0 && <span className="flex items-center gap-0.5 text-faint"><MessageSquare className="size-3" />{t.comment_count}</span>}
          </p>
        )}
      </button>
      {t.assignee_name && <Avatar name={t.assignee_name} color={t.assignee_color} size={24} />}
    </div>
  )
}

/** Inline "add a task" line used inside project, idea and meeting pages. */
export function QuickTask({ preset, placeholder = 'Add a task' }: { preset: Partial<Task>; placeholder?: string }) {
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  // Saving takes a moment (it's written to disk first), so new tasks show right away and settle in when saved
  const [pending, setPending] = useState<{ key: number; title: string }[]>([])
  async function add() {
    const t = title.trim()
    if (!t) return
    const key = Date.now()
    setTitle('')
    setPending((p) => [...p, { key, title: t }])
    try {
      await call('save_task', { ...preset, title: t })
      await qc.invalidateQueries()
    } catch (e) {
      toast.error((e as Error).message)
      setTitle((cur) => cur || t)
    } finally {
      setPending((p) => p.filter((x) => x.key !== key))
    }
  }
  return (
    <>
      <div className="flex items-center gap-3 px-4 py-2.5">
        <span className="size-[22px] shrink-0 rounded-full border-2 border-dashed border-rule-strong" />
        <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder={placeholder} aria-label={placeholder} className="h-9 min-w-0 flex-1 bg-transparent placeholder:text-faint focus:outline-none" />
        {title.trim() && <button type="button" onClick={add} className="text-sm font-medium text-indigo">Add</button>}
      </div>
      {pending.map((p) => (
        <div key={p.key} className="flex items-center gap-3 px-4 py-3 text-slate" aria-busy="true">
          <span className="size-[22px] shrink-0 animate-pulse rounded-full border-2 border-rule-strong" />
          <span className="flex-1">{p.title}</span>
          <span className="text-xs text-faint">Saving</span>
        </div>
      ))}
    </>
  )
}
