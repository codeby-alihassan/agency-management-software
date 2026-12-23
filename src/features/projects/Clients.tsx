import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronRight, Plus, Search, Users } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced, useDesktop } from '@/lib/hooks'
import { money } from '@/lib/money'
import { ago } from '@/lib/dates'
import type { Client } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Avatar, Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { quick } from '@/app/quick'

export default function Clients() {
  const { can } = useCompany()
  const desktop = useDesktop()
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 250)
  const list = useApi<Client[]>('list_clients', { q: q || null })
  const fin = can('finance.view')
  const add = () => quick.open({ type: 'client' })
  return (
    <Page>
      <PageHeader
        title="Clients"
        sub={desktop ? 'Everyone we work for, with their projects and payments' : undefined}
        actions={can('projects.edit') && (
          <>
            <IconButton label="New client" className="md:hidden" data-help="work.clients.new" onClick={add}><Plus className="size-[22px]" /></IconButton>
            <Button variant="primary" className="hidden md:inline-flex" icon={<Plus className="size-4" />} data-help="work.clients.new" onClick={add}>New client</Button>
          </>
        )}
      />
      <div className="relative mb-5">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by name, business or phone" aria-label="Search clients"
          className="h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-3 pl-9 placeholder:text-faint focus:border-indigo focus:outline-none" />
      </div>
      {list.isPending ? <RowsSkeleton /> : !list.data?.length ? (
        <Empty icon={q ? undefined : <Users />} title={q ? 'No client matches that' : 'No clients yet'} action={!q && can('projects.edit') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={add}>Add a client</Button>}>
          {!q && 'Keep every client’s contact, projects and payments together.'}
        </Empty>
      ) : (
        <Panel className="ledger overflow-hidden">
          {list.data.map((c) => (
            <Link key={c.id} to={`/projects/clients/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunk/60 active:bg-sunk">
              <Avatar name={c.name} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{c.name}{c.status === 'inactive' && <span className="font-normal text-faint"> (inactive)</span>}</p>
                <p className="truncate text-sm text-slate">{[c.company_name, c.city, c.active_projects ? `${c.active_projects} active` : c.project_count ? `${c.project_count} projects` : null].filter(Boolean).join(' · ') || c.phone || 'No details'}</p>
              </div>
              {fin && c.received != null && (
                <div className="shrink-0 text-right">
                  <p className="num text-sm font-medium">{money(c.received)}</p>
                  {c.last_payment && <p className="text-xs text-faint">paid {ago(c.last_payment)}</p>}
                </div>
              )}
              <ChevronRight className="hidden size-4 shrink-0 text-faint sm:block" aria-hidden />
            </Link>
          ))}
        </Panel>
      )}
    </Page>
  )
}
