import type { Activity } from '@/lib/types'
import { kinds } from '@/features/money/shared'
import { ideaStatus } from '@/features/ideas/shared'
import { projectStatus } from '@/features/projects/shared'

const nouns: Record<string, string> = {
  transactions: 'entry', distributions: 'profit split', loans: 'loan', bills: 'bill', clients: 'client', products: 'product',
  projects: 'project', milestones: 'payment step', ideas: 'idea', files: 'file', comments: 'comment', tasks: 'task', goals: 'goal',
  meetings: 'meeting', decisions: 'decision', docs: 'document', owners: 'owner', members: 'person',
}
const an = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a')

function statusLabel(type: string, s: string) {
  if (type === 'ideas') return ideaStatus[s as keyof typeof ideaStatus]?.label ?? s
  if (type === 'projects') return projectStatus[s as keyof typeof projectStatus]?.label ?? s
  return s === 'doing' ? 'In progress' : s === 'todo' ? 'To do' : s
}

/** "Ali recorded an expense", in plain words. The record's own title is shown next to it. */
export function activityText(a: Activity) {
  const who = a.actor_name ?? 'Someone'
  if (a.entity_type === 'transactions') {
    const k = a.kind ? kinds[a.kind].short.toLowerCase() : 'entry'
    if (a.action === 'create') return `${who} recorded ${an(k)} ${k}`
    if (a.action === 'void') return `${who} voided ${an(k)} ${k}`
    return `${who} edited ${an(k)} ${k}`
  }
  if (a.entity_type === 'distributions') {
    if (a.action === 'create') return `${who} started a profit split`
    if (a.status === 'confirmed') return `${who} confirmed a profit split`
    return `${who} updated a profit split`
  }
  if (a.entity_type === 'comments') return a.action === 'create' ? `${who} commented` : `${who} removed a comment`
  if (a.entity_type === 'files') return a.action === 'create' ? `${who} added a file` : `${who} removed a file`
  const noun = nouns[a.entity_type] ?? 'record'
  if (a.action === 'update' && a.from_status && a.status) {
    if (a.entity_type === 'tasks' && a.status === 'done') return `${who} finished a task`
    return `${who} moved ${an(noun)} ${noun} to ${statusLabel(a.entity_type, a.status)}`
  }
  if (a.action === 'create') return `${who} added ${an(noun)} ${noun}`
  if (a.action === 'delete') return `${who} deleted ${an(noun)} ${noun}`
  if (a.action === 'restore') return `${who} restored ${an(noun)} ${noun}`
  return `${who} updated ${an(noun)} ${noun}`
}
