import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Command } from 'cmdk'
import { ArrowDownLeft, ArrowUpRight, CalendarDays, CheckSquare, FileText, FolderKanban, Handshake, Lightbulb, Loader2, Mic, Search, Settings, User, Wallet, Gavel, Users } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced } from '@/lib/hooks'
import { money } from '@/lib/money'
import type { SearchHit } from '@/lib/types'
import { quick, useQuick } from './quick'
import { drawer } from './drawer'
import { sections } from './nav'

const icons: Record<string, typeof Search> = {
  transaction: Wallet, loan: Handshake, project: FolderKanban, client: User, idea: Lightbulb, task: CheckSquare, doc: FileText, meeting: CalendarDays, decision: Gavel,
}

export function CommandPalette() {
  const q = useQuick()
  const open = q?.type === 'search'
  const nav = useNavigate()
  const { can } = useCompany()
  const [text, setText] = useState('')
  const term = useDebounced(text.trim(), 200)
  const hits = useApi<SearchHit[]>('search', open && term.length >= 2 ? { q: term } : null)

  const actions = useMemo(
    () =>
      [
        { label: 'Add a sale', icon: ArrowDownLeft, run: () => quick.open({ type: 'txn', kind: 'income' }), show: can('finance.edit') },
        { label: 'Add an expense', icon: ArrowUpRight, run: () => quick.open({ type: 'txn', kind: 'expense' }), show: can('finance.edit') },
        { label: 'Record a voice idea', icon: Mic, run: () => quick.open({ type: 'idea', voice: true }), show: can('ideas.edit') },
        { label: 'Write an idea', icon: Lightbulb, run: () => quick.open({ type: 'idea' }), show: can('ideas.edit') },
        { label: 'New task', icon: CheckSquare, run: () => quick.open({ type: 'task' }), show: can('plan.edit') },
        { label: 'New project', icon: FolderKanban, run: () => quick.open({ type: 'project' }), show: can('projects.edit') },
        { label: 'New meeting', icon: CalendarDays, run: () => quick.open({ type: 'meeting' }), show: can('plan.edit') },
        { label: 'Distribute profit', icon: Users, run: () => { quick.close(); nav('/money/distributions/new') }, show: can('finance.distribute') },
      ].filter((a) => a.show),
    [can, nav],
  )
  // every page in the menu, named the way the menu names it ("Money: Bills")
  const pages = sections.flatMap((sec) => sec.groups.flatMap((g) => g.items.flatMap((i) => [
    { label: `${sec.label}: ${i.label}`, to: i.to, perm: i.perm },
    ...(i.children ?? []).slice(1).map((c) => ({ label: `${i.label}: ${c.label}`, to: c.to, perm: i.perm })),
  ]))).filter((p) => !p.perm || can(p.perm))

  const t = text.trim().toLowerCase()
  const match = (s: string) => !t || s.toLowerCase().includes(t)
  const go = (to: string) => {
    quick.close()
    drawer.close()
    setText('')
    nav(to)
  }

  return (
    <Command.Dialog
      open={open}
      onOpenChange={(v) => { if (!v) { quick.close(); setText('') } }}
      label="Search and commands"
      shouldFilter={false}
      overlayClassName="fixed inset-0 z-50 bg-[rgb(13_19_34/0.45)]"
      contentClassName="fixed top-[8dvh] left-1/2 z-50 w-[min(640px,calc(100vw-1.5rem))] -translate-x-1/2 overflow-hidden rounded-2xl bg-sheet shadow-lift"
    >
      <div className="flex items-center gap-3 border-b border-rule px-4">
        <Search className="size-5 text-faint" />
        <Command.Input value={text} onValueChange={setText} autoFocus placeholder="Search entries, projects, ideas, tasks…" className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-faint" />
        {hits.isFetching && <Loader2 className="size-4 animate-spin text-faint" />}
      </div>
      <Command.List className="max-h-[60dvh] overflow-y-auto overscroll-contain p-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-faint">
        {term.length >= 2 && hits.data && hits.data.length === 0 && !hits.isFetching && (
          <div className="px-3 py-6 text-center text-slate">Nothing found for "{term}"</div>
        )}
        {!!hits.data?.length && term.length >= 2 && (
          <Command.Group heading="Results">
            {hits.data.map((h) => {
              const Icon = icons[h.type] ?? Search
              return (
                <Command.Item key={h.type + h.id} value={h.type + h.id} onSelect={() => go(h.link)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 data-[selected=true]:bg-sunk">
                  <Icon className="size-4 shrink-0 text-faint" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{h.title}</div>
                    {h.subtitle && <div className="truncate text-sm text-slate">{h.subtitle}</div>}
                  </div>
                  {h.amount != null && <span className="num text-sm text-slate">{money(h.amount)}</span>}
                </Command.Item>
              )
            })}
          </Command.Group>
        )}
        {actions.some((a) => match(a.label)) && (
          <Command.Group heading="Actions">
            {actions.filter((a) => match(a.label)).map((a) => (
              <Command.Item key={a.label} value={a.label} onSelect={() => { setText(''); a.run() }} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 data-[selected=true]:bg-sunk">
                <a.icon className="size-4 text-faint" />
                {a.label}
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {pages.some((p) => match(p.label)) && (
          <Command.Group heading="Go to">
            {pages.filter((p) => match(p.label)).map((p) => (
              <Command.Item key={p.to} value={'go' + p.to} onSelect={() => go(p.to)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 data-[selected=true]:bg-sunk">
                <Settings className="size-4 text-faint opacity-0" aria-hidden />
                {p.label}
              </Command.Item>
            ))}
          </Command.Group>
        )}
      </Command.List>
    </Command.Dialog>
  )
}
