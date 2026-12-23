import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Plus, X } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import type { Client, Product, Project, ProjectDeal, ProjectStatus } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { AmountInput } from '@/components/ui/amount-input'
import { Avatar } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { projectCategories, projectDeals, projectStatus, statusOrder } from './shared'

const swatches = ['#3B5BDB', '#0CA678', '#F08C00', '#E03131', '#7048E8', '#1098AD', '#D6336C', '#495057']

export default function ProjectSheet({ open, onClose, edit, preset }: { open: boolean; onClose: () => void; edit?: Project; preset?: Partial<Project> }) {
  const nav = useNavigate()
  const { can, members } = useCompany()
  const clients = useApi<Client[]>('list_clients', {})
  const products = useApi<Product[]>('list_products', {})
  const src = { ...preset, ...edit }
  const [f, setF] = useState({
    name: src.name ?? '',
    client_id: src.client_id ?? '',
    new_client: '',
    product_id: src.product_id ?? '',
    type: (src.type ?? 'custom') as ProjectDeal,
    category: src.category ?? '',
    status: (src.status ?? 'active') as ProjectStatus,
    contract_value: src.contract_value ?? null as number | null,
    probability: src.probability ?? null as number | null,
    start_date: src.start_date ?? '',
    deadline: src.deadline ?? '',
    lead_member_id: src.lead_member_id ?? '',
    member_ids: src.member_ids ?? [] as string[],
    description: src.description ?? '',
    links: src.links ?? [] as { label?: string; url: string }[],
    color: src.color ?? swatches[0],
  })
  const [milestones, setMilestones] = useState<{ title: string; pct: number }[]>([])
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const saveClient = useAction<Client>('save_client', { silent: true })
  const save = useAction<Project>('save_project', {
    success: edit ? 'Saved' : 'Project added',
    onSuccess: (p) => { onClose(); if (!edit) nav(`/projects/${p.id}`) },
  })
  const pipeline = projectStatus[f.status].group === 'pipeline'
  const fin = can('finance.view')

  async function submit() {
    let client_id = f.client_id || null
    if (f.client_id === '__new' && f.new_client.trim()) {
      const c = await saveClient.mutateAsync({ name: f.new_client.trim() })
      client_id = c.id
      // keep it, so trying again after an error doesn't add the client twice
      setF((x) => ({ ...x, client_id: c.id, new_client: '' }))
    } else if (f.client_id === '__new') client_id = null
    const ms = !edit && f.contract_value && milestones.length
      ? milestones.map((m, i) => ({ title: m.title, amount: Math.round((f.contract_value! * m.pct) / 100), sort: i }))
      : undefined
    save.mutate({
      ...(edit ? { id: edit.id, version: edit.version } : {}),
      name: f.name, client_id, product_id: f.product_id || null, type: f.type, category: f.category || null, status: f.status,
      ...(fin ? { contract_value: f.contract_value } : {}),
      probability: pipeline ? f.probability : null,
      start_date: f.start_date || null, deadline: f.deadline || null,
      lead_member_id: f.lead_member_id || null, member_ids: f.member_ids,
      description: f.description || null, links: f.links.filter((l) => l.url.trim()), color: f.color,
      milestones: ms,
    })
  }
  const toggleMember = (id: string) => set('member_ids', f.member_ids.includes(id) ? f.member_ids.filter((x) => x !== id) : [...f.member_ids, id])

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={edit ? 'Edit project' : 'New project'} wide
      footer={<Button variant="primary" size="lg" block loading={save.isPending || saveClient.isPending} disabled={!f.name.trim()} onClick={submit}>{edit ? 'Save' : 'Add project'}</Button>}>
      <div className="flex flex-col gap-4">
        <Input label="Project name" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Al-Madina Pharmacy POS" autoFocus={!edit} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Client" value={f.client_id} onChange={(e) => set('client_id', e.target.value)} placeholder="No client yet">
            {(clients.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}{c.company_name ? ` (${c.company_name})` : ''}</option>)}
            <option value="__new">New client…</option>
          </Select>
          {f.client_id === '__new' && <Input label="New client's name" value={f.new_client} onChange={(e) => set('new_client', e.target.value)} autoFocus />}
          <Select label="What are we building?" value={f.category} onChange={(e) => set('category', e.target.value)} placeholder="Choose">
            {projectCategories.map((t) => <option key={t}>{t}</option>)}
            {f.category && !projectCategories.includes(f.category) && <option>{f.category}</option>}
          </Select>
          <Select label="Stage" value={f.status} onChange={(e) => set('status', e.target.value as ProjectStatus)}>
            {statusOrder.map((s) => <option key={s} value={s}>{projectStatus[s].label}</option>)}
          </Select>
          <Select label="Deal" value={f.type} onChange={(e) => set('type', e.target.value as ProjectDeal)}>
            {Object.entries(projectDeals).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          {(products.data ?? []).length > 0 && (f.type === 'product' || f.type === 'saas' || f.product_id) && (
            <Select label="Which product" value={f.product_id} onChange={(e) => set('product_id', e.target.value)} placeholder="Choose">
              {products.data!.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          )}
        </div>
        {fin && (
          <div className="grid gap-4 sm:grid-cols-2">
            <AmountInput size="md" label="Contract value" value={f.contract_value} onChange={(v) => set('contract_value', v)} hint="What the client will pay in total" />
            {pipeline && <Input label="Chance of winning (%)" type="number" min={0} max={100} value={f.probability ?? ''} onChange={(e) => set('probability', e.target.value === '' ? null : Number(e.target.value))} />}
          </div>
        )}
        {fin && !edit && (f.contract_value ?? 0) > 0 && (
          <div className="rounded-xl bg-sunk p-3">
            <p className="text-sm font-medium">Payment plan <span className="font-normal text-slate">(optional)</span></p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                { label: 'Full payment', plan: [{ title: 'Full payment', pct: 100 }] },
                { label: '50 / 50', plan: [{ title: 'Advance', pct: 50 }, { title: 'On delivery', pct: 50 }] },
                { label: '40 / 30 / 30', plan: [{ title: 'Advance', pct: 40 }, { title: 'Design approved', pct: 30 }, { title: 'On delivery', pct: 30 }] },
              ].map((o) => (
                <button key={o.label} type="button" onClick={() => setMilestones(o.plan)}
                  className={cn('h-8 rounded-full px-3 text-sm', JSON.stringify(milestones) === JSON.stringify(o.plan) ? 'bg-ink text-on-ink' : 'bg-sheet text-slate hover:text-ink')}>{o.label}</button>
              ))}
              {milestones.length > 0 && <button type="button" onClick={() => setMilestones([])} className="h-8 px-2 text-sm text-slate underline">None</button>}
            </div>
            {milestones.length > 0 && <p className="mt-2 text-sm text-slate">You can change amounts and dates on the project page.</p>}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Input label="Start" type="date" value={f.start_date} onChange={(e) => set('start_date', e.target.value)} />
          <Input label="Deadline" type="date" value={f.deadline} onChange={(e) => set('deadline', e.target.value)} />
        </div>
        {members.length > 1 && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate">Team</p>
            <div className="flex flex-wrap gap-1.5">
              {members.filter((m) => m.status !== 'disabled').map((m) => {
                const on = f.member_ids.includes(m.id)
                return (
                  <button key={m.id} type="button" onClick={() => toggleMember(m.id)} aria-pressed={on}
                    className={cn('flex h-9 items-center gap-2 rounded-full pr-3 pl-1 text-sm', on ? 'bg-ink text-on-ink' : 'bg-sunk text-slate hover:text-ink')}>
                    <Avatar name={m.full_name} color={m.color} size={26} /> {m.full_name.split(' ')[0]}
                  </button>
                )
              })}
            </div>
            {f.member_ids.length > 0 && (
              <Select className="mt-3" label="Lead" value={f.lead_member_id} onChange={(e) => set('lead_member_id', e.target.value)} placeholder="Nobody in charge">
                {members.filter((m) => f.member_ids.includes(m.id)).map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
              </Select>
            )}
          </div>
        )}
        <Textarea label="About this project" value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Scope, what's included, special terms" />
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate">Links</p>
          <div className="flex flex-col gap-2">
            {f.links.map((l, i) => (
              <div key={i} className="flex gap-2">
                <input value={l.label ?? ''} placeholder="Label" onChange={(e) => set('links', f.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                  className="h-11 w-28 rounded-xl border border-rule-strong bg-sheet px-3 focus:border-indigo focus:outline-none" />
                <input value={l.url} placeholder="https://" type="url" onChange={(e) => set('links', f.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-rule-strong bg-sheet px-3 focus:border-indigo focus:outline-none" />
                <button type="button" aria-label="Remove link" onClick={() => set('links', f.links.filter((_, j) => j !== i))} className="px-2 text-faint hover:text-ink"><X className="size-4" /></button>
              </div>
            ))}
            <button type="button" onClick={() => set('links', [...f.links, { label: '', url: '' }])} className="flex items-center gap-1.5 self-start text-sm font-medium text-indigo">
              <Plus className="size-4" /> Add a link (Figma, repo, live site)
            </button>
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate">Colour</p>
          <div className="flex gap-2">
            {swatches.map((c) => (
              <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={f.color === c} onClick={() => set('color', c)}
                className={cn('size-8 rounded-full ring-offset-2 ring-offset-sheet', f.color === c && 'ring-2 ring-ink')} style={{ background: c }} />
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  )
}
