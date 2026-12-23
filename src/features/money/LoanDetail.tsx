import { useNavigate, useParams } from 'react-router'
import { Pencil } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money, pct } from '@/lib/money'
import { day, dueLabel } from '@/lib/dates'
import type { Loan } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Chip, Kv, Panel, Progress, Section, Skeleton } from '@/components/ui/bits'
import { quick } from '@/app/quick'
import { TxnRow } from './shared'

export default function LoanDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { can } = useCompany()
  const q = useApi<Loan>('get_loan', { id })
  const l = q.data
  if (!l) return <Page width="narrow"><Skeleton className="h-80" /></Page>
  const borrowed = l.direction === 'borrowed'
  const done = l.principal ? (l.repaid / l.principal) * 100 : 0

  return (
    <Page width="narrow">
      <PageHeader back="/money/loans" title={l.party_name}
        sub={<span className="flex items-center gap-2">{borrowed ? 'Company borrowed' : 'Company lent'}{l.status === 'closed' && <Chip tone="in">Settled</Chip>}{l.overdue && <Chip tone="out">Overdue</Chip>}</span>}
        actions={can('finance.edit') && <IconButton label="Edit" onClick={() => quick.open({ type: 'loan', edit: l })}><Pencil className="size-4" /></IconButton>} />
      <div className="flex flex-col gap-6">
        <Panel className="p-5">
          <p className="text-sm text-slate">{borrowed ? 'Still to pay back' : 'Still to collect'}</p>
          <p className="num mt-1 text-3xl font-semibold">{money(l.outstanding)}</p>
          <Progress className="mt-4" value={done} tone="in" />
          <p className="mt-2 text-sm text-slate">{money(l.repaid)} of {money(l.principal)} {borrowed ? 'repaid' : 'returned'} ({pct(done)})</p>
          {can('finance.edit') && l.outstanding > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => quick.open({ type: 'txn', kind: borrowed ? 'loan_repay' : 'credit_back', preset: { loan_id: l.id } })}>{borrowed ? 'Record repayment' : 'Record money back'}</Button>
              <Button variant="quiet" onClick={() => quick.open({ type: 'txn', kind: borrowed ? 'loan_in' : 'credit_out', preset: { loan_id: l.id } })}>{borrowed ? 'Borrow more' : 'Lend more'}</Button>
            </div>
          )}
        </Panel>
        <Panel className="ledger px-5">
          {l.owner_name && <Kv k="Owner" v={l.owner_name} />}
          {l.phone && <Kv k="Phone" v={<a className="text-indigo" href={`tel:${l.phone}`}>{l.phone}</a>} />}
          {l.start_date && <Kv k="Started" v={day(l.start_date)} />}
          {l.due_date && <Kv k="Due" v={dueLabel(l.due_date)} />}
        </Panel>
        {l.notes && <p className="whitespace-pre-wrap text-slate">{l.notes}</p>}
        <Section title="Entries">
          <Panel className="ledger overflow-hidden">
            {(l.transactions ?? []).map((t) => <TxnRow key={t.id} t={t} onClick={() => nav(`/money/history?txn=${t.id}`)} />)}
          </Panel>
        </Section>
      </div>
    </Page>
  )
}
