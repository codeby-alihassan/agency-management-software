import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Plus } from 'lucide-react'
import { useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import type { Category } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Menu } from '@/components/ui/menu'
import { ChoiceList, Panel, Section } from '@/components/ui/bits'
import { cn } from '@/lib/cn'

const palette = ['#17775A', '#2E7D8C', '#4C6FD6', '#7A5BC7', '#C23C78', '#B0243A', '#C4512E', '#B26B12', '#59705A', '#6B7280']

type Kind = Category['kind']
const order: Kind[] = ['expense', 'income', 'idea']
const kinds: Record<Kind, { label: string; hint: string; list: string; placeholder: string; help: string }> = {
  expense: { label: 'Expenses', hint: 'Where money goes, like rent, salaries or ads', list: 'Expense categories', placeholder: 'Add an expense category', help: 'settings.categories.expense' },
  income: { label: 'Sales', hint: 'Where money comes from, like websites or support', list: 'Sales categories', placeholder: 'Add a sales category', help: 'settings.categories.income' },
  idea: { label: 'Ideas', hint: 'Topics for ideas, like products or marketing', list: 'Idea categories', placeholder: 'Add an idea category', help: 'settings.categories.idea' },
}
const isKind = (v: string | null): v is Kind => v === 'expense' || v === 'income' || v === 'idea'

export default function Categories() {
  const { categories } = useCompany()
  // which kind is shown lives in the address (?kind=income), expenses by default
  const [params, setParams] = useSearchParams()
  const raw = params.get('kind')
  const kind: Kind = isKind(raw) ? raw : 'expense'
  const [name, setName] = useState('')
  const add = useAction('save_category', { success: 'Category added', onSuccess: () => setName('') })
  const list = categories.filter((c) => c.kind === kind).sort((a, b) => Number(a.is_archived) - Number(b.is_archived) || a.sort - b.sort || a.name.localeCompare(b.name))
  const live = list.filter((c) => !c.is_archived)
  const count = (k: Kind) => categories.filter((c) => c.kind === k && !c.is_archived).length

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    add.mutate({ kind, name: name.trim(), color: palette[live.length % palette.length], sort: (live.at(-1)?.sort ?? 0) + 1 })
  }

  return (
    <div className="flex flex-col gap-8">
      <Section title="Categories for">
        <ChoiceList label="Categories for" value={kind} onChange={(k) => setParams(k === 'expense' ? {} : { kind: k }, { replace: true })}
          options={order.map((k) => ({ value: k, label: kinds[k].label, hint: kinds[k].hint, count: count(k), help: kinds[k].help }))} />
      </Section>

      <Section title={kinds[kind].list}>
        <Panel className="ledger overflow-hidden">
          {list.map((c) => <CategoryRow key={c.id} c={c} />)}
          <form onSubmit={submit} className="flex items-center gap-3 px-4 py-2.5">
            <Plus className="size-5 shrink-0 text-faint" aria-hidden />
            <input aria-label="New category name" value={name} onChange={(e) => setName(e.target.value)} placeholder={kinds[kind].placeholder}
              className="h-9 min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint" />
            <Button type="submit" size="sm" loading={add.isPending} disabled={!name.trim()} data-help="settings.categories.add">Add</Button>
          </form>
        </Panel>
        <p className="px-1 text-sm text-slate">Hidden categories stay on old entries but can’t be picked for new ones.</p>
      </Section>
    </div>
  )
}

function CategoryRow({ c }: { c: Category }) {
  const [name, setName] = useState(c.name)
  const [picking, setPicking] = useState(false)
  const save = useAction('save_category', { silent: true })
  const rename = () => { const n = name.trim(); if (n && n !== c.name) save.mutate({ id: c.id, version: c.version, name: n }); else setName(c.name) }
  return (
    <div className={cn('px-4 py-1.5', c.is_archived && 'opacity-60')}>
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`Colour of ${c.name}`} aria-expanded={picking} onClick={() => setPicking((p) => !p)} data-help="settings.categories.colour"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-sunk">
          <span className="size-5 rounded-full" style={{ background: c.color }} />
        </button>
        <input aria-label="Category name" value={name} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="h-9 min-w-0 flex-1 rounded-md bg-transparent px-1 outline-none focus:bg-sunk" />
        {c.is_archived && <span className="text-sm text-slate">Hidden</span>}
        <Menu items={[
          { label: c.is_archived ? 'Show again' : 'Hide', onSelect: () => save.mutate({ id: c.id, version: c.version, is_archived: !c.is_archived }) },
        ]} />
      </div>
      {picking && (
        <div className="flex flex-wrap gap-2.5 py-2 pl-11" role="radiogroup" aria-label="Colour">
          {palette.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={c.color === p} aria-label={p} onClick={() => { save.mutate({ id: c.id, version: c.version, color: p }); setPicking(false) }}
              className={cn('size-7 rounded-full ring-offset-2 ring-offset-sheet', c.color === p && 'ring-2 ring-ink')} style={{ background: p }} />
          ))}
        </div>
      )}
    </div>
  )
}
