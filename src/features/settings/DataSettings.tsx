import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Download, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { call, useAction, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { ago, dateTime, day, today } from '@/lib/dates'
import { money } from '@/lib/money'
import { Button } from '@/components/ui/button'
import { Panel, Section, Skeleton } from '@/components/ui/bits'
import { ActionRow } from './shared'

const nouns: Record<string, string> = {
  clients: 'Client', products: 'Product', projects: 'Project', milestones: 'Payment step', ideas: 'Idea', tasks: 'Task', goals: 'Goal',
  meetings: 'Meeting', decisions: 'Decision', docs: 'Plan or doc', bills: 'Bill', comments: 'Comment', files: 'File', transactions: 'Money entry',
  distributions: 'Profit split', loans: 'Loan', owners: 'Owner', members: 'Person', roles: 'Role', money_accounts: 'Account',
  categories: 'Category', companies: 'Company settings', share_rules: 'Profit shares',
}
const verbs: Record<string, string> = { create: 'added', update: 'changed', delete: 'deleted', void: 'voided', restore: 'restored' }
const hidden = new Set(['id', 'company_id', 'version', 'created_at', 'updated_at', 'created_by', 'updated_by', 'search', 'deleted_at'])

export default function DataSettings() {
  const { can } = useCompany()
  return (
    <div className="flex flex-col gap-8">
      {can('settings.manage') && <Export />}
      <Trash />
      {can('audit.view') && <ChangeLog />}
    </div>
  )
}

function Export() {
  const { company } = useCompany()
  const [busy, setBusy] = useState(false)
  async function run() {
    setBusy(true)
    try {
      const data = await call('export_all', {})
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      const a = Object.assign(document.createElement('a'), { href: url, download: `${company.name.replace(/[^\w]+/g, '-').toLowerCase()}-backup-${today()}.json` })
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.success('Backup downloaded')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section title="Backup" sub="Everything the company has in the app, as one file you keep yourself.">
      <Panel className="overflow-hidden">
        <ActionRow icon={<Download />} label="Download backup" hint="Money, projects, ideas, plans and settings. Voice notes and attachments are not included."
          loading={busy} onClick={run} help="settings.data.export" />
      </Panel>
      <p className="px-1 text-sm text-slate">For a spreadsheet of money entries, use Download CSV in Money, History.</p>
    </Section>
  )
}

interface TrashItem { type: string; id: string; title: string; deleted_at: string }

function Trash() {
  const nav = useNavigate()
  const q = useApi<TrashItem[]>('list_trash', {})
  const restore = useAction<{ link: string | null }>('restore_record', { success: 'Restored', onSuccess: (r) => r.link && nav(r.link) })
  return (
    <Section title="Recently deleted" sub="Deleted things stay here for 30 days. Money entries are never deleted, only voided, so they don’t appear here.">
      {q.isPending ? <Skeleton className="h-20 rounded-2xl" /> : (
        <Panel className="ledger overflow-hidden">
          {(q.data ?? []).map((t) => (
            <div key={t.type + t.id} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{t.title || 'Untitled'}</span>
                <span className="block text-sm text-slate">{nouns[t.type] ?? t.type} · deleted {ago(t.deleted_at)}</span>
              </span>
              <Button size="sm" icon={<RotateCcw className="size-4" />} loading={restore.isPending && restore.variables?.id === t.id} onClick={() => restore.mutate({ type: t.type, id: t.id })} data-help="settings.data.restore">Restore</Button>
            </div>
          ))}
          {!q.data?.length && <p className="px-4 py-6 text-center text-slate">Nothing deleted in the last 30 days.</p>}
        </Panel>
      )}
    </Section>
  )
}

interface AuditRow {
  id: number
  entity_type: string
  entity_id: string
  action: string
  at: string
  actor_name: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}

function label(r: AuditRow) {
  const row = r.after ?? r.before ?? {}
  return (row.title ?? row.name ?? row.full_name ?? '') as string
}

function changes(r: AuditRow) {
  if (r.action !== 'update' || !r.before || !r.after) return []
  return Object.keys(r.after).filter((k) => !hidden.has(k) && JSON.stringify(r.before![k]) !== JSON.stringify(r.after![k])).slice(0, 6)
    .map((k) => ({ k: k.replace(/_id$/, '').replace(/_/g, ' '), from: show(r.before![k], k), to: show(r.after![k], k) }))
}

function show(v: unknown, key: string) {
  if (v == null || v === '') return 'empty'
  if (typeof v === 'number' && /(amount|total|balance|price|value|reserve)$/.test(key)) return money(v)
  if (typeof v === 'boolean') return v ? 'yes' : 'no'
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return dateTime(v)
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return day(v)
  if (typeof v === 'object') return Array.isArray(v) ? (v.length ? v.join(', ') : 'none') : 'changed'
  const s = String(v)
  return /^[0-9a-f-]{36}$/.test(s) ? 'another one' : s.length > 60 ? `${s.slice(0, 60)}…` : s
}

function ChangeLog() {
  const [open, setOpen] = useState<number | null>(null)
  const q = useInfiniteQuery({
    queryKey: ['list_audit', 'settings'],
    queryFn: ({ pageParam }) => call<AuditRow[]>('list_audit', { limit: 40, ...(pageParam ? { before: pageParam } : {}) }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.length === 40 ? last[last.length - 1].id : undefined),
  })
  const rows = q.data?.pages.flat() ?? []
  return (
    <Section title="Every change" sub="Who added, changed, voided or deleted what, and when. This list can’t be edited.">
      {q.isPending ? <Skeleton className="h-40 rounded-2xl" /> : (
        <Panel className="ledger overflow-hidden">
          {rows.map((r) => {
            const diff = changes(r)
            const name = label(r)
            return (
              <div key={r.id} className="px-4 py-2.5">
                <button type="button" disabled={!diff.length} aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)} className="flex w-full items-baseline gap-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{r.actor_name ?? 'The app'}</span> {verbs[r.action] ?? r.action} {(nouns[r.entity_type] ?? r.entity_type).toLowerCase()}
                    {name && <span className="text-slate"> “{name}”</span>}
                    {diff.length > 0 && <span className="text-sm text-indigo"> {open === r.id ? 'hide' : `${diff.length} ${diff.length === 1 ? 'field' : 'fields'}`}</span>}
                  </span>
                  <time className="shrink-0 text-sm text-slate" dateTime={r.at} title={dateTime(r.at)}>{ago(r.at)}</time>
                </button>
                {open === r.id && (
                  <dl className="mt-2 flex flex-col gap-2 rounded-xl bg-sunk px-3 py-2.5 text-sm">
                    {diff.map((d) => (
                      <div key={d.k}>
                        <dt className="text-xs text-slate first-letter:uppercase">{d.k}</dt>
                        <dd className="min-w-0 break-words"><span className="text-faint line-through">{d.from}</span> <span className="text-ink">{d.to}</span></dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            )
          })}
          {!rows.length && <p className="px-4 py-6 text-center text-slate">No changes yet.</p>}
        </Panel>
      )}
      {q.hasNextPage && <Button block loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()} data-help="settings.data.show_older">Show older</Button>}
    </Section>
  )
}
