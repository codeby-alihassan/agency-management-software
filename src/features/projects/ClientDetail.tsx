import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ChevronRight, Mail, MessageCircle, Pencil, Phone, Plus } from 'lucide-react'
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

/** One way of reaching the client: what it does on the left, the number or address under it. */
function ContactRow({ href, icon, label, detail, help, external }: { href: string; icon: ReactNode; label: string; detail: string; help: string; external?: boolean }) {
  return (
    <a href={href} data-help={help} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunk/60 active:bg-sunk">
      <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-sunk text-ink [&>svg]:size-[18px]">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        <span className="block truncate text-sm text-slate">{detail}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
    </a>
  )
}

export default function ClientDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { can } = useCompany()
  const confirm = useConfirm()
  const q = useApi<Client>('get_client', { id })
  const del = useAction('delete_record', { success: 'Client moved to trash', onSuccess: () => nav('/projects/clients') })
  const c = q.data
  if (q.error) return <Page><PageHeader back="/projects/clients" title="Client" /><Empty title="This client couldn't be opened">{q.error.message}</Empty></Page>
  if (!c) return <Page><PageHeader back="/projects/clients" title="Client" /><Skeleton className="h-80 rounded-2xl" /></Page>
  const edit = can('projects.edit')
  const fin = can('finance.view')
  const contract = (c.projects ?? []).reduce((s, p) => s + (p.contract_value ?? 0), 0)
  const received = (c.projects ?? []).reduce((s, p) => s + (p.received ?? 0), 0)
  const toCome = contract - received
  const reach = !!(c.phone || c.email)

  return (
    <Page>
      <PageHeader back="/projects/clients" title={c.name} sub={[c.company_name, c.city, c.country].filter(Boolean).join(', ') || undefined}
        actions={edit && (
          <>
            <IconButton label="Edit client" data-help="work.client.edit" onClick={() => quick.open({ type: 'client', edit: c })}><Pencil className="size-4" /></IconButton>
            <Menu items={[{ label: 'Delete client', danger: true, onSelect: async () => { if (await confirm({ title: `Delete ${c.name}?`, body: 'Clients with projects or payments can’t be deleted; mark them inactive instead.', confirm: 'Delete', danger: true })) del.mutate({ type: 'clients', id: c.id }) } }]} />
          </>
        )}>
        {c.status === 'inactive' && <Chip>Inactive</Chip>}
      </PageHeader>

      <div className="flex flex-col gap-8">
        {reach && (
          <Section title="Contact">
            <Panel className="ledger overflow-hidden">
              {c.phone && <ContactRow href={`tel:${c.phone}`} icon={<Phone />} label="Call" detail={c.phone} help="work.client.call" />}
              {c.phone && <ContactRow href={wa(c.phone)} icon={<MessageCircle />} label="WhatsApp" detail={c.phone} help="work.client.whatsapp" external />}
              {c.email && <ContactRow href={`mailto:${c.email}`} icon={<Mail />} label="Email" detail={c.email} help="work.client.email" />}
            </Panel>
          </Section>
        )}

        <Section title="Projects" action={edit && (
          <Button size="sm" variant="quiet" icon={<Plus className="size-4" />} data-help="work.client.newProject" onClick={() => quick.open({ type: 'project', preset: { client_id: c.id } })}>New project</Button>
        )}>
          {!c.projects?.length ? <Empty title="No projects with this client yet" /> : (
            <Panel className="ledger overflow-hidden">
              {c.projects.map((p) => {
                const st = projectStatus[p.status]
                return (
                  <Link key={p.id} to={`/projects/${p.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunk/60 active:bg-sunk">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.name}</p>
                      <p className="mt-1"><Chip tone={st.tone}>{st.label}</Chip></p>
                    </div>
                    {fin && p.contract_value ? (
                      <div className="shrink-0 text-right">
                        <p className="num text-sm font-medium">{money(p.contract_value)}</p>
                        <p className="num text-xs text-slate">{money(p.received ?? 0)} paid</p>
                      </div>
                    ) : null}
                    <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
                  </Link>
                )
              })}
            </Panel>
          )}
        </Section>

        {fin && contract > 0 && (
          <Section title="Money">
            <Panel className="overflow-hidden">
              <div className="px-4 pt-4 pb-1">
                <Progress value={(received / contract) * 100} tone="in" />
                <p className="mt-2 text-sm text-slate">{toCome > 0 ? `${money(toCome)} still to come` : 'Everything agreed is paid'}</p>
              </div>
              <div className="ledger px-4">
                <Kv className="py-3" k="Paid so far" v={<span className="num font-semibold">{money(received)}</span>} />
                <Kv className="py-3" k="Agreed across all projects" v={<span className="num">{money(contract)}</span>} />
                <Kv className="py-3" k="Still to come" v={<span className="num">{money(Math.max(0, toCome))}</span>} />
              </div>
            </Panel>
          </Section>
        )}

        {fin && !!c.payments?.length && (
          <Section title="Payments">
            <Panel className="ledger overflow-hidden">{c.payments.map((t) => <TxnRow key={t.id} t={t} onClick={() => nav(`/money/history?txn=${t.id}`)} />)}</Panel>
          </Section>
        )}

        {c.notes && (
          <Section title="About this client">
            <Panel className="p-4"><p className="whitespace-pre-wrap break-words">{c.notes}</p></Panel>
          </Section>
        )}

        <Section title="Notes and calls"><Comments entityType="clients" entityId={c.id} placeholder="What was discussed, what they want next" /></Section>

        <Section title="Details">
          <Panel className="ledger px-4">
            {c.company_name && <Kv className="py-3" k="Business" v={c.company_name} />}
            {(c.city || c.country) && <Kv className="py-3" k="Where" v={[c.city, c.country].filter(Boolean).join(', ')} />}
            {c.source && <Kv className="py-3" k="Found us through" v={c.source} />}
            <Kv className="py-3" k="Status" v={c.status === 'active' ? 'Active' : 'Inactive'} />
          </Panel>
        </Section>
      </div>
    </Page>
  )
}
