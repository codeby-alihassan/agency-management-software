import { useState } from 'react'
import { ChevronRight, Package, Plus } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import type { Product } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Empty, Panel, RowsSkeleton, Switch } from '@/components/ui/bits'
import { IconBadge } from '@/components/ui/row'
import { Sheet } from '@/components/ui/sheet'
import { Input, Select, Textarea } from '@/components/ui/field'
import { AmountInput } from '@/components/ui/amount-input'

const pricing: Record<string, string> = { one_time: 'One-time', subscription: 'Subscription', custom: 'Custom quote' }

/** Things the company sells again and again (a POS, a school system), so sales can be compared by product. */
export default function Products() {
  const { can } = useCompany()
  const list = useApi<Product[]>('list_products', {})
  const [open, setOpen] = useState<Product | 'new' | null>(null)
  const fin = can('finance.view')
  const edit = can('projects.edit')
  return (
    <Page>
      <PageHeader
        title="Products and services"
        sub="What you sell more than once, so you can see which one earns the most."
        actions={edit && (
          <>
            <IconButton label="New product" className="md:hidden" data-help="work.products.new" onClick={() => setOpen('new')}><Plus className="size-[22px]" /></IconButton>
            <Button variant="primary" className="hidden md:inline-flex" icon={<Plus className="size-4" />} data-help="work.products.new" onClick={() => setOpen('new')}>New product</Button>
          </>
        )}
      />
      {list.isPending ? <RowsSkeleton /> : !list.data?.length ? (
        <Empty icon={<Package />} title="No products yet" action={edit && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setOpen('new')}>Add a product</Button>}>
          For example your POS system, school management system or website package.
        </Empty>
      ) : (
        <Panel className="ledger overflow-hidden">
          {list.data.map((p) => (
            <button key={p.id} type="button" disabled={!edit} onClick={() => setOpen(p)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors enabled:hover:bg-sunk/60 enabled:active:bg-sunk disabled:cursor-default">
              <IconBadge tone="info"><Package className="size-4" style={p.color ? { color: p.color } : undefined} /></IconBadge>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.name}{p.status !== 'active' && <span className="font-normal text-faint"> (retired)</span>}</p>
                <p className="truncate text-sm text-slate">{[p.pricing_model && pricing[p.pricing_model], fin && p.price ? money(p.price) : null, p.projects ? `${p.projects} projects` : null].filter(Boolean).join(' · ') || p.description}</p>
              </div>
              {fin && p.revenue != null && (
                <div className="shrink-0 text-right">
                  <p className="num text-sm font-medium">{money(p.revenue)}</p>
                  <p className="text-xs text-faint">earned</p>
                </div>
              )}
              {edit && <ChevronRight className="hidden size-4 shrink-0 text-faint sm:block" aria-hidden />}
            </button>
          ))}
        </Panel>
      )}
      {open && <ProductSheet key={open === 'new' ? 'new' : open.id} edit={open === 'new' ? undefined : open} onClose={() => setOpen(null)} />}
    </Page>
  )
}

function ProductSheet({ edit, onClose }: { edit?: Product; onClose: () => void }) {
  const [f, setF] = useState({ name: edit?.name ?? '', description: edit?.description ?? '', pricing_model: edit?.pricing_model ?? 'one_time', price: edit?.price ?? null as number | null, status: edit?.status ?? 'active' })
  const save = useAction('save_product', { success: 'Saved', onSuccess: onClose })
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={edit ? 'Edit product' : 'New product'}
      footer={<Button variant="primary" size="lg" block loading={save.isPending} disabled={!f.name.trim()} onClick={() => save.mutate({ ...(edit ? { id: edit.id, version: edit.version } : {}), ...f, description: f.description || null })}>Save</Button>}>
      <div className="flex flex-col gap-4">
        <Input label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Retail POS" autoFocus={!edit} />
        <Textarea label="What it is" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <Select label="Pricing" value={f.pricing_model} onChange={(e) => setF({ ...f, pricing_model: e.target.value })}>
          {Object.entries(pricing).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          {f.pricing_model && !(f.pricing_model in pricing) && <option value={f.pricing_model}>{f.pricing_model}</option>}
        </Select>
        <AmountInput size="md" label="Usual price" value={f.price} onChange={(v) => setF({ ...f, price: v })} />
        {edit && <Switch label="Retired" hint="No longer sold. Past sales stay in reports." checked={f.status !== 'active'} onChange={(v) => setF({ ...f, status: v ? 'retired' : 'active' })} />}
      </div>
    </Sheet>
  )
}
