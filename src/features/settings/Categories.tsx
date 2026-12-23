import { useState } from 'react'
import { useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useLocalState } from '@/lib/hooks'
import type { Category } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Menu } from '@/components/ui/menu'
import { Section, Panel, Segmented } from '@/components/ui/bits'
import { cn } from '@/lib/cn'

const palette = ['#17775A', '#2E7D8C', '#4C6FD6', '#7A5BC7', '#C23C78', '#B0243A', '#C4512E', '#B26B12', '#59705A', '#6B7280']
const kinds = { expense: 'Expenses', income: 'Sales', idea: 'Ideas' } as const

export default function Categories() {
  const { categories } = useCompany()
  const [kind, setKind] = useLocalState<Category['kind']>('cos.settings.catkind', 'expense')
  const [name, setName] = useState('')
  const add = useAction('save_category', { success: 'Category added', onSuccess: () => setName('') })
  const list = categories.filter((c) => c.kind === kind).sort((a, b) => Number(a.is_archived) - Number(b.is_archived) || a.sort - b.sort || a.name.localeCompare(b.name))
  const live = list.filter((c) => !c.is_archived)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    add.mutate({ kind, name: name.trim(), color: palette[live.length % palette.length], sort: (live.at(-1)?.sort ?? 0) + 1 })
  }

  return (
    <Section title="Categories" sub="Group entries and ideas so reports can tell you where money comes from and goes.">
      <Segmented className="self-start" value={kind} onChange={setKind} options={(Object.keys(kinds) as Category['kind'][]).map((k) => ({ value: k, label: kinds[k] }))} />
      <Panel className="ledger overflow-hidden">
        {list.map((c) => <CategoryRow key={c.id} c={c} />)}
        <form onSubmit={submit} className="flex items-center gap-2 px-4 py-2.5">
          <input aria-label="New category name" value={name} onChange={(e) => setName(e.target.value)} placeholder={{ expense: 'Add an expense category', income: 'Add a sales category', idea: 'Add an idea category' }[kind]}
            className="h-9 min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint" />
          <Button type="submit" size="sm" loading={add.isPending} disabled={!name.trim()}>Add</Button>
        </form>
      </Panel>
      <p className="px-1 text-sm text-slate">Hidden categories stay on old entries but can’t be picked for new ones.</p>
    </Section>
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
        <button type="button" aria-label={`Colour of ${c.name}`} aria-expanded={picking} onClick={() => setPicking((p) => !p)} className="size-5 shrink-0 rounded-full" style={{ background: c.color }} />
        <input aria-label="Category name" value={name} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="h-9 min-w-0 flex-1 rounded-md bg-transparent px-1 outline-none focus:bg-sunk" />
        {c.is_archived && <span className="text-sm text-slate">Hidden</span>}
        <Menu items={[
          { label: c.is_archived ? 'Show again' : 'Hide', onSelect: () => save.mutate({ id: c.id, version: c.version, is_archived: !c.is_archived }) },
        ]} />
      </div>
      {picking && (
        <div className="flex flex-wrap gap-2 py-2 pl-8" role="radiogroup" aria-label="Colour">
          {palette.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={c.color === p} aria-label={p} onClick={() => { save.mutate({ id: c.id, version: c.version, color: p }); setPicking(false) }}
              className={cn('size-6 rounded-full ring-offset-2 ring-offset-sheet', c.color === p && 'ring-2 ring-ink')} style={{ background: p }} />
          ))}
        </div>
      )}
    </div>
  )
}
