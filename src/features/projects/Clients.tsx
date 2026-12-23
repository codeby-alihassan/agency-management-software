import { useState } from 'react'
import { Link } from 'react-router'
import { Search } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced } from '@/lib/hooks'
import { money } from '@/lib/money'
import { ago } from '@/lib/dates'
import type { Client } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Avatar, Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { quick } from '@/app/quick'
import { ProjectsNav } from './shared'

export default function Clients() {
  const { can } = useCompany()
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 250)
  const list = useApi<Client[]>('list_clients', { q: q || null })
  const fin = can('finance.view')
  return (
    <Page>
      <PageHeader title="Clients" actions={can('projects.edit') && <Button variant="primary" onClick={() => quick.open({ type: 'client' })}>New client</Button>} />
      <ProjectsNav />
      <div className="relative mb-4">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by name, business or phone"
          className="h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-3 pl-9 placeholder:text-faint focus:border-indigo focus:outline-none" />
      </div>
      {list.isPending ? <RowsSkeleton /> : !list.data?.length ? (
        <Empty title={q ? 'No client matches that' : 'No clients yet'} action={!q && can('projects.edit') && <Button variant="primary" onClick={() => quick.open({ type: 'client' })}>Add a client</Button>}>
          {!q && 'Keep every client’s contact, projects and payments together.'}
        </Empty>
      ) : (
        <Panel className="ledger overflow-hidden">
          {list.data.map((c) => (
            <Link key={c.id} to={`/projects/clients/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunk/60">
              <Avatar name={c.name} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{c.name}{c.status === 'inactive' && <span className="font-normal text-faint"> (inactive)</span>}</p>
                <p className="truncate text-sm text-slate">{[c.company_name, c.city, c.active_projects ? `${c.active_projects} active` : c.project_count ? `${c.project_count} projects` : null].filter(Boolean).join(' · ') || c.phone || 'No details'}</p>
              </div>
              {fin && c.received != null && (
                <div className="text-right">
                  <p className="num text-sm font-medium">{money(c.received)}</p>
                  {c.last_payment && <p className="text-xs text-faint">paid {ago(c.last_payment)}</p>}
                </div>
              )}
            </Link>
          ))}
        </Panel>
      )}
    </Page>
  )
}
