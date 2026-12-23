import { Link, useNavigate, useParams } from 'react-router'
import { Mail, MessageCircle, Pencil, Phone } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import type { Client } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Chip, Empty, Kv, Panel, Progress, Section, Skeleton } from '@/components/ui/bits'
import { Menu } from '@/components/ui/menu'
import { useConfirm } from '@/components/ui/confirm'
import { Comments } from '@/components/shared/Comments'
import { quick } from '@/app/quick'
import { TxnRow } from '@/features/money/shared'
import { projectStatus } from './shared'

const wa = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '').replace(/^0/, '92')}`

export default function ClientDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { can } = useCompany()
  const confirm = useConfirm()
  const q = useApi<Client>('get_client', { id })
  const del = useAction('delete_record', { success: 'Client moved to trash', onSuccess: () => nav('/projects/clients') })
  const c = q.data
  if (q.error) return <Page width="narrow"><Empty title="This client couldn't be opened">{q.error.message}</Empty></Page>
  if (!c) return <Page width="narrow"><Skeleton className="h-80" /></Page>
  const edit = can('projects.edit')
  const fin = can('finance.view')
  const contract = (c.projects ?? []).reduce((s, p) => s + (p.contract_value ?? 0), 0)
  const received = (c.projects ?? []).reduce((s, p) => s + (p.received ?? 0), 0)
  return (
    <Page>
      <PageHeader back="/projects/clients" title={c.name} sub={[c.company_name, c.city, c.country].filter(Boolean).join(', ')}
        actions={edit && (
          <>
            <IconButton label="Edit client" onClick={() => quick.open({ type: 'client', edit: c })}><Pencil className="size-4" /></IconButton>
            <Menu items={[{ label: 'Delete client', danger: true, onSelect: async () => { if (await confirm({ title: `Delete ${c.name}?`, body: 'Clients with projects or payments can’t be deleted; mark them inactive instead.', confirm: 'Delete', danger: true })) del.mutate({ type: 'clients', id: c.id }) } }]} />
          </>
        )}>
        <div className="flex flex-wrap gap-2">
          {c.phone && <Button size="sm" icon={<Phone className="size-4" />} onClick={() => (location.href = `tel:${c.phone}`)}>Call</Button>}
          {c.phone && <Button size="sm" icon={<MessageCircle className="size-4" />} onClick={() => window.open(wa(c.phone!), '_blank', 'noopener')}>WhatsApp</Button>}
          {c.email && <Button size="sm" icon={<Mail className="size-4" />} onClick={() => (location.href = `mailto:${c.email}`)}>Email</Button>}
        </div>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-6">
          <Section title="Projects" action={edit && <Button size="sm" variant="quiet" onClick={() => quick.open({ type: 'project', preset: { client_id: c.id } })}>New project</Button>}>
            {!c.projects?.length ? <Empty title="No projects with this client yet" /> : (
              <Panel className="ledger overflow-hidden">
                {c.projects.map((p) => (
                  <Link key={p.id} to={`/projects/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunk/60">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.name}</p>
                      <div className="mt-1 flex items-center gap-2"><Chip tone={projectStatus[p.status].tone}>{projectStatus[p.status].label}</Chip>{fin && p.contract_value ? <span className="num text-sm text-slate">{money(p.received ?? 0)} of {money(p.contract_value)}</span> : null}</div>
                    </div>
                  </Link>
                ))}
              </Panel>
            )}
          </Section>
          {fin && !!c.payments?.length && (
            <Section title="Payments">
              <Panel className="ledger overflow-hidden">{c.payments.map((t) => <TxnRow key={t.id} t={t} onClick={() => nav(`/money/history?txn=${t.id}`)} />)}</Panel>
            </Section>
          )}
          <Section title="Notes and calls"><Comments entityType="clients" entityId={c.id} placeholder="What was discussed, what they want next" /></Section>
        </div>
        <div className="flex flex-col gap-6">
          {fin && contract > 0 && (
            <Panel className="p-5">
              <p className="text-sm text-slate">Paid so far</p>
              <p className="num text-2xl font-semibold">{money(received)}</p>
              <Progress className="mt-3" value={(received / contract) * 100} tone="in" />
              <p className="mt-2 text-sm text-slate">of {money(contract)} across all projects{contract - received > 0 ? `. ${money(contract - received)} still to come.` : '.'}</p>
            </Panel>
          )}
          <Panel className="ledger px-5">
            {c.phone && <Kv k="Phone" v={c.phone} />}
            {c.email && <Kv k="Email" v={<span className="break-all">{c.email}</span>} />}
            {c.source && <Kv k="Found us through" v={c.source} />}
            <Kv k="Status" v={c.status === 'active' ? 'Active' : 'Inactive'} />
          </Panel>
          {c.notes && <Section title="Notes"><p className="whitespace-pre-wrap">{c.notes}</p></Section>}
        </div>
      </div>
    </Page>
  )
}
