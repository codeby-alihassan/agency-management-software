import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useAction, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { format, parseISO } from 'date-fns'
import { today } from '@/lib/dates'
import { pct } from '@/lib/money'
import type { Owner } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { Avatar, Chip, Panel, Section, Skeleton } from '@/components/ui/bits'
import { Sheet } from '@/components/ui/sheet'
import { useConfirm } from '@/components/ui/confirm'
import { cn } from '@/lib/cn'
import { swatches } from './shared'

const fullDate = (d: string) => format(parseISO(d), 'd MMM yyyy')

interface ShareRule {
  id: string
  effective_from: string
  note: string | null
  created_by_name: string | null
  is_current: boolean
  lines: { owner_id: string; name: string; color: string; ownership_pct: number; profit_pct: number }[] | null
}

export default function Owners() {
  const { owners } = useCompany()
  const rules = useApi<ShareRule[]>('list_share_rules', {})
  const [editing, setEditing] = useState<Owner | 'new' | null>(null)
  const [sharing, setSharing] = useState(false)
  const active = owners.filter((o) => o.status === 'active')
  const past = owners.filter((o) => o.status !== 'active')
  const total = active.reduce((s, o) => s + Number(o.profit_pct ?? 0), 0)

  return (
    <div className="flex flex-col gap-8">
      <Section title="Owners" sub="The people who own the company and share its profit. Owners don’t need to use the app."
        action={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Add owner</Button>}>
        <Panel className="ledger overflow-hidden">
          {[...active, ...past].map((o) => (
            <button key={o.id} type="button" onClick={() => setEditing(o)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-sunk/60">
              <Avatar name={o.name} color={o.color} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{o.name}</span>
                <span className="block truncate text-sm text-slate">{[o.email, o.joined_on && `owner since ${fullDate(o.joined_on)}`].filter(Boolean).join(' · ') || 'No contact details'}</span>
              </span>
              {o.status === 'active'
                ? <span className="text-right"><span className="num block font-semibold">{pct(o.profit_pct ?? 0)}</span><span className="block text-xs text-slate">of profit</span></span>
                : <Chip>Left</Chip>}
            </button>
          ))}
        </Panel>
      </Section>

      <Section title="How profit is split"
        sub="Used as the starting point every time you split profit. You can still change the amounts by hand on each split."
        action={<Button size="sm" onClick={() => setSharing(true)} disabled={!active.length}>Change shares</Button>}>
        {Math.abs(total - 100) > 0.001 && active.length > 0 && (
          <p className="rounded-lg bg-saffron-soft px-4 py-3 text-sm text-saffron">Profit shares add up to {pct(total, 2)}, not 100%. Set them again with Change shares.</p>
        )}
        {rules.isPending ? <Skeleton className="h-24" /> : (
          <Panel className="ledger overflow-hidden">
            {(rules.data ?? []).map((r, i, all) => (
              <div key={r.id} className={cn('px-4 py-3', !r.is_current && 'text-slate')}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{i === all.length - 1 ? 'From the start' : `From ${fullDate(r.effective_from)}`}</span>
                  {r.is_current && <Chip tone="in">In use</Chip>}
                  {r.effective_from > today() && <Chip tone="info">Starts later</Chip>}
                  <span className="ml-auto text-sm text-slate">{r.created_by_name && `set by ${r.created_by_name}`}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  {(r.lines ?? []).map((l) => (
                    <span key={l.owner_id} className="flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ background: l.color }} />
                      {l.name} <span className="num font-medium text-ink">{pct(l.profit_pct, 2)}</span>
                      {Number(l.ownership_pct) !== Number(l.profit_pct) && <span className="text-faint">(owns {pct(l.ownership_pct, 2)})</span>}
                    </span>
                  ))}
                </div>
                {r.note && <p className="mt-1 text-sm text-slate">{r.note}</p>}
              </div>
            ))}
            {!rules.data?.length && <p className="px-4 py-6 text-center text-slate">No shares set yet.</p>}
          </Panel>
        )}
      </Section>

      {editing && <OwnerSheet owner={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {sharing && <SharesSheet onClose={() => setSharing(false)} />}
    </div>
  )
}

function OwnerSheet({ owner, onClose }: { owner?: Owner; onClose: () => void }) {
  const { members, owners } = useCompany()
  const confirm = useConfirm()
  const taken = new Set(owners.filter((o) => o.id !== owner?.id && o.member_id).map((o) => o.member_id))
  const [f, setF] = useState({
    name: owner?.name ?? '', email: owner?.email ?? '', phone: owner?.phone ?? '', color: owner?.color ?? swatches[owners.length % swatches.length],
    member_id: owner?.member_id ?? '', joined_on: owner?.joined_on ?? '', notes: owner?.notes ?? '',
  })
  const save = useAction('save_owner', { success: owner ? 'Owner saved' : 'Owner added. Set their share with Change shares.', onSuccess: onClose })
  const body = () => ({
    ...(owner ? { id: owner.id, version: owner.version } : {}),
    name: f.name.trim(), email: f.email.trim() || null, phone: f.phone.trim() || null, color: f.color,
    member_id: f.member_id || null, joined_on: f.joined_on || null, notes: f.notes.trim() || null,
  })
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={owner ? owner.name : 'Add owner'}
      footer={
        <div className="flex gap-2">
          {owner && (
            <Button variant="quiet" size="lg" onClick={async () => {
              const leaving = owner.status === 'active'
              if (!(await confirm({ title: leaving ? `Mark ${owner.name} as left?` : `Bring ${owner.name} back?`, body: leaving ? 'Their past splits and statement stay. First set their share to 0% with Change shares.' : undefined, confirm: leaving ? 'Mark as left' : 'Bring back' }))) return
              save.mutate({ ...body(), status: leaving ? 'inactive' : 'active', left_on: leaving ? today() : null })
            }}>{owner.status === 'active' ? 'Mark as left' : 'Bring back'}</Button>
          )}
          <Button variant="primary" size="lg" block loading={save.isPending} disabled={!f.name.trim()} onClick={() => save.mutate(body())}>{owner ? 'Save owner' : 'Add owner'}</Button>
        </div>
      }>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={f.name || '?'} color={f.color} size={44} />
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
            {swatches.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={f.color === c} aria-label={c} onClick={() => setF({ ...f, color: c })}
                className={cn('size-7 rounded-full ring-offset-2 ring-offset-sheet', f.color === c && 'ring-2 ring-ink')} style={{ background: c }} />
            ))}
          </div>
        </div>
        <Input label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus={!owner} />
        <Select label="Uses the app as" value={f.member_id} onChange={(e) => setF({ ...f, member_id: e.target.value })} hint="Links this owner to a person in the team, so the app knows whose share is whose.">
          <option value="">Doesn’t use the app</option>
          {members.filter((m) => !taken.has(m.id)).map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </Select>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Input label="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" />
          <Input label="Owner since" type="date" value={f.joined_on} onChange={(e) => setF({ ...f, joined_on: e.target.value })} />
        </div>
        <Textarea label="Notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} placeholder="e.g. how they like to be paid" />
      </div>
    </Sheet>
  )
}

function SharesSheet({ onClose }: { onClose: () => void }) {
  const { owners } = useCompany()
  const active = owners.filter((o) => o.status === 'active')
  const [from, setFrom] = useState(today())
  const [note, setNote] = useState('')
  const [same, setSame] = useState(() => active.every((o) => Number(o.ownership_pct ?? 0) === Number(o.profit_pct ?? 0)))
  const [lines, setLines] = useState(() => Object.fromEntries(active.map((o) => [o.id, { profit: String(o.profit_pct ?? ''), own: String(o.ownership_pct ?? '') }])))
  const save = useAction('set_share_rule', { success: 'Shares saved', onSuccess: onClose })
  const n = (s: string) => (s.trim() === '' ? 0 : Number(s))
  const sums = useMemo(() => ({
    profit: active.reduce((s, o) => s + n(lines[o.id].profit), 0),
    own: active.reduce((s, o) => s + n(same ? lines[o.id].profit : lines[o.id].own), 0),
  }), [lines, same, active])
  const ok = Math.abs(sums.profit - 100) < 0.001 && Math.abs(sums.own - 100) < 0.001 && active.every((o) => n(lines[o.id].profit) >= 0)
  const set = (id: string, k: 'profit' | 'own', v: string) => setLines((l) => {
    const next = { ...l, [id]: { ...l[id], [k]: v } }
    // with two owners, the other one gets whatever is left
    const other = active.length === 2 ? active.find((o) => o.id !== id) : undefined
    if (other && v.trim() !== '' && Number(v) >= 0 && Number(v) <= 100) next[other.id] = { ...next[other.id], [k]: String(+(100 - Number(v)).toFixed(2)) }
    return next
  })
  const even = () => {
    const each = Math.floor((100 / active.length) * 100) / 100
    setLines(Object.fromEntries(active.map((o, i) => {
      const v = String(i === active.length - 1 ? +(100 - each * (active.length - 1)).toFixed(2) : each)
      return [o.id, { profit: v, own: v }]
    })))
  }

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title="Change shares" description="Past splits keep the shares they were made with."
      footer={
        <Button variant="primary" size="lg" block loading={save.isPending} disabled={!ok}
          onClick={() => save.mutate({ effective_from: from, note: note.trim() || null, lines: active.map((o) => ({ owner_id: o.id, profit_pct: n(lines[o.id].profit), ownership_pct: n(same ? lines[o.id].profit : lines[o.id].own) })) })}>
          Save shares
        </Button>
      }>
      <div className="flex flex-col gap-4">
        <div className="flex items-end gap-3">
          <Input label="Starts on" type="date" value={from} onChange={(e) => setFrom(e.target.value)} wrap="flex-1" />
          <Button onClick={even}>Split evenly</Button>
        </div>
        <div className="rounded-xl border border-rule">
          <div className="grid grid-cols-[1fr_96px] gap-3 border-b border-rule px-3 py-2 text-sm text-slate sm:grid-cols-[1fr_96px_96px]">
            <span>Owner</span><span className="text-right">Profit share</span>{!same && <span className="hidden text-right sm:block">Owns</span>}
          </div>
          {active.map((o) => (
            <div key={o.id} className={cn('grid items-center gap-3 px-3 py-2', same ? 'grid-cols-[1fr_96px]' : 'grid-cols-[1fr_96px] sm:grid-cols-[1fr_96px_96px]')}>
              <span className="flex min-w-0 items-center gap-2"><Avatar name={o.name} color={o.color} size={26} /><span className="truncate">{o.name}</span></span>
              <PctInput label={`${o.name} profit share`} value={lines[o.id].profit} onChange={(v) => set(o.id, 'profit', v)} />
              {!same && <PctInput label={`${o.name} ownership`} value={lines[o.id].own} onChange={(v) => set(o.id, 'own', v)} className="col-start-2 sm:col-start-auto" />}
            </div>
          ))}
          <div className={cn('flex justify-between border-t border-rule px-3 py-2 text-sm', ok ? 'text-rupee' : 'text-khata')}>
            <span>Total</span>
            <span className="num font-medium">{pct(sums.profit, 2)}{!same && ` · owns ${pct(sums.own, 2)}`}</span>
          </div>
        </div>
        {!ok && <p className="text-sm text-slate">Each column must add up to exactly 100%.</p>}
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--ink)]" checked={same} onChange={(e) => setSame(e.target.checked)} />
          <span>Ownership is the same as profit share<span className="block text-slate">Turn off if someone owns more of the company than the profit they take.</span></span>
        </label>
        <Input label="Why the change" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional, e.g. Bilal invested Rs 5 lakh" />
      </div>
    </Sheet>
  )
}

function PctInput({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <span className={cn('relative', className)}>
      <input aria-label={label} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))}
        className="num h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-7 pl-2 text-right" />
      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-slate">%</span>
    </span>
  )
}
