import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ChevronDown, Plus, X } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import type { Client, Product, Project, ProjectDeal, ProjectStatus } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { AmountInput } from '@/components/ui/amount-input'
import { ChoiceList } from '@/components/ui/bits'
import { PeopleChecklist, projectCategories, projectDeals, projectStatus, statusOrder } from './shared'

const swatches = [
  { value: '#3B5BDB', name: 'Blue' },
  { value: '#0CA678', name: 'Green' },
  { value: '#F08C00', name: 'Orange' },
  { value: '#E03131', name: 'Red' },
  { value: '#7048E8', name: 'Purple' },
  { value: '#1098AD', name: 'Teal' },
  { value: '#D6336C', name: 'Pink' },
  { value: '#495057', name: 'Grey' },
]

type Plan = 'none' | 'full' | 'half' | 'thirds'
const plans: Record<Exclude<Plan, 'none'>, { label: string; steps: { title: string; pct: number }[] }> = {
  full: { label: 'Full payment', steps: [{ title: 'Full payment', pct: 100 }] },
  half: { label: '50 / 50', steps: [{ title: 'Advance', pct: 50 }, { title: 'On delivery', pct: 50 }] },
  thirds: { label: '40 / 30 / 30', steps: [{ title: 'Advance', pct: 40 }, { title: 'Design approved', pct: 30 }, { title: 'On delivery', pct: 30 }] },
}

function Label({ children, extra }: { children: string; extra?: string }) {
  return <p className="mb-1.5 text-sm font-medium text-slate">{children}{extra && <span className="font-normal text-faint"> {extra}</span>}</p>
}

export default function ProjectSheet({ open, onClose, edit, preset }: { open: boolean; onClose: () => void; edit?: Project; preset?: Partial<Project> }) {
  const nav = useNavigate()
  const { can, members, me } = useCompany()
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
    color: src.color ?? swatches[0].value,
  })
  const [plan, setPlan] = useState<Plan>('none')
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const saveClient = useAction<Client>('save_client', { silent: true })
  const save = useAction<Project>('save_project', {
    success: edit ? 'Saved' : 'Project added',
    onSuccess: (p) => { onClose(); if (!edit) nav(`/projects/${p.id}`) },
  })
  const pipeline = projectStatus[f.status].group === 'pipeline'
  const fin = can('finance.view')
  const cv = f.contract_value ?? 0

  async function submit() {
    let client_id = f.client_id || null
    if (f.client_id === '__new' && f.new_client.trim()) {
      const c = await saveClient.mutateAsync({ name: f.new_client.trim() })
      client_id = c.id
      // keep it, so trying again after an error doesn't add the client twice
      setF((x) => ({ ...x, client_id: c.id, new_client: '' }))
    } else if (f.client_id === '__new') client_id = null
    const steps = plan === 'none' ? [] : plans[plan].steps
    const ms = !edit && f.contract_value && steps.length
      ? steps.map((m, i) => ({ title: m.title, amount: Math.round((f.contract_value! * m.pct) / 100), sort: i }))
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

  // people who left stay listed while they are still on the team, so they can be taken off
  const people = members.filter((m) => m.status !== 'disabled' || f.member_ids.includes(m.id))
  const leads = members.filter((m) => f.member_ids.includes(m.id) || m.id === f.lead_member_id)
  const swatch = swatches.find((s) => s.value.toLowerCase() === f.color.toLowerCase())
  const setLink = (i: number, patch: Partial<{ label: string; url: string }>) => set('links', f.links.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={edit ? 'Edit project' : 'New project'}
      footer={<Button variant="primary" size="lg" block loading={save.isPending || saveClient.isPending} disabled={!f.name.trim()} onClick={submit}>{edit ? 'Save' : 'Add project'}</Button>}>
      <div className="flex flex-col gap-4">
        <Input label="Project name" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Al-Madina Pharmacy POS" autoFocus={!edit} />

        <Select label="Client" value={f.client_id} onChange={(e) => set('client_id', e.target.value)} placeholder="No client yet">
          {(clients.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}{c.company_name ? ` (${c.company_name})` : ''}</option>)}
          <option value="__new">New client…</option>
        </Select>
        {f.client_id === '__new' && <Input label="New client's name" value={f.new_client} onChange={(e) => set('new_client', e.target.value)} autoFocus />}

        <Select label="What are we building?" value={f.category} onChange={(e) => set('category', e.target.value)} placeholder="Choose">
          {projectCategories.map((t) => <option key={t}>{t}</option>)}
          {f.category && !projectCategories.includes(f.category) && <option>{f.category}</option>}
        </Select>

        <Select label="Stage" value={f.status} onChange={(e) => set('status', e.target.value as ProjectStatus)} hint={projectStatus[f.status].hint}>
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

        {fin && <AmountInput size="md" label="Contract value" value={f.contract_value} onChange={(v) => set('contract_value', v)} hint="What the client will pay in total" />}
        {fin && pipeline && (
          <Input label="Chance of winning (%)" type="number" inputMode="numeric" min={0} max={100} value={f.probability ?? ''}
            onChange={(e) => set('probability', e.target.value === '' ? null : Number(e.target.value))} />
        )}

        {fin && !edit && cv > 0 && (
          <div>
            <Label extra="(optional)">Payment plan</Label>
            <ChoiceList<Plan> label="Payment plan" value={plan} onChange={setPlan} options={[
              { value: 'none', label: 'No plan for now', hint: 'Add payments later on the project page' },
              ...(Object.keys(plans) as Exclude<Plan, 'none'>[]).map((k) => ({
                value: k,
                label: plans[k].label,
                hint: plans[k].steps.map((s) => `${s.title} ${money(Math.round((cv * s.pct) / 100))}`).join(' · '),
              })),
            ]} />
            {plan !== 'none' && <p className="mt-2 px-1 text-sm text-slate">You can change amounts and dates on the project page.</p>}
          </div>
        )}

        <Input label="Start" type="date" value={f.start_date} onChange={(e) => set('start_date', e.target.value)} />
        <Input label="Deadline" type="date" value={f.deadline} onChange={(e) => set('deadline', e.target.value)} />

        {members.length > 1 && (
          <div>
            <Label>Team</Label>
            <PeopleChecklist label="Team" people={people} value={f.member_ids} onChange={(ids) => set('member_ids', ids)} meId={me.id} />
          </div>
        )}
        {members.length > 1 && f.member_ids.length > 0 && (
          <Select label="Lead" value={f.lead_member_id} onChange={(e) => set('lead_member_id', e.target.value)} placeholder="Nobody in charge" hint="The one person in charge of this project">
            {leads.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </Select>
        )}

        <Textarea label="About this project" value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Scope, what's included, special terms" />

        <div>
          <Label>Links</Label>
          <div className="flex flex-col gap-3">
            {f.links.map((l, i) => (
              <div key={i} className="ledger overflow-hidden rounded-xl border border-rule-strong bg-sheet focus-within:border-indigo">
                <div className="flex items-center">
                  <input value={l.label ?? ''} placeholder="Name, e.g. Figma or Live site" aria-label={`Link ${i + 1} name`} onChange={(e) => setLink(i, { label: e.target.value })}
                    className="h-11 min-w-0 flex-1 bg-transparent px-3 placeholder:text-faint focus:outline-none" />
                  <button type="button" aria-label={`Remove link ${i + 1}`} onClick={() => set('links', f.links.filter((_, j) => j !== i))}
                    className="inline-flex size-11 shrink-0 items-center justify-center text-faint hover:text-ink"><X className="size-4" /></button>
                </div>
                <input value={l.url} placeholder="https://" type="url" inputMode="url" aria-label={`Link ${i + 1} address`} onChange={(e) => setLink(i, { url: e.target.value })}
                  className="h-11 w-full bg-transparent px-3 placeholder:text-faint focus:outline-none" />
              </div>
            ))}
            <button type="button" onClick={() => set('links', [...f.links, { label: '', url: '' }])}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-rule-strong text-sm font-medium text-indigo transition-colors hover:bg-sheet">
              <Plus className="size-4" /> Add a link (Figma, repo, live site)
            </button>
          </div>
        </div>

        <div>
          <Label>Colour</Label>
          <div className="relative flex h-11 items-center gap-3 rounded-xl border border-rule-strong bg-sheet px-3 has-[select:focus-visible]:border-indigo">
            <span aria-hidden className="size-5 shrink-0 rounded-full" style={{ background: f.color }} />
            <span aria-hidden className="min-w-0 flex-1 truncate">{swatch?.name ?? 'Custom colour'}</span>
            <ChevronDown aria-hidden className="size-4 shrink-0 text-faint" />
            <select aria-label="Colour" value={swatch?.value ?? f.color} onChange={(e) => set('color', e.target.value)}
              className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0 text-[16px]">
              {swatches.map((s) => <option key={s.value} value={s.value}>{s.name}</option>)}
              {!swatch && <option value={f.color}>Custom colour</option>}
            </select>
          </div>
          <p className="mt-1.5 px-1 text-sm text-faint">The dot shown next to the project in lists.</p>
        </div>
      </div>
    </Sheet>
  )
}
