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
import { LoadError, TxnRow } from './shared'

export default function LoanDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { can } = useCompany()
  const q = useApi<Loan>('get_loan', { id })
  const l = q.data
  if (!l) {
    return (
      <Page width="narrow">
        <PageHeader back="/money/loans" title="Loan" />
        {q.isError ? <LoadError error={q.error} onRetry={() => q.refetch()} /> : <Skeleton className="h-80 rounded-2xl" />}
      </Page>
    )
  }
  const borrowed = l.direction === 'borrowed'
  const done = l.principal ? (l.repaid / l.principal) * 100 : 0
  const details = !!(l.owner_name || l.phone || l.start_date || l.due_date)
  const entries = l.transactions ?? []

  return (
    <Page width="narrow">
      <PageHeader back="/money/loans" title={l.party_name}
        sub={<span className="flex items-center gap-2">{borrowed ? 'Company borrowed' : 'Company lent'}{l.status === 'closed' && <Chip tone="in">Settled</Chip>}{l.overdue && <Chip tone="out">Overdue</Chip>}</span>}
        actions={can('finance.edit') && <IconButton label="Edit" data-help="money.loan.edit" onClick={() => quick.open({ type: 'loan', edit: l })}><Pencil className="size-4" /></IconButton>} />
      <div className="flex flex-col gap-6">
        <Panel className="p-5">
          <div data-help={borrowed ? 'money.loan.toPay' : 'money.loan.toCollect'}>
            <p className="text-sm text-slate">{borrowed ? 'Still to pay back' : 'Still to collect'}</p>
            <p className="num mt-1 text-3xl font-semibold">{money(l.outstanding)}</p>
            <Progress className="mt-4" value={done} tone="in" />
            <p className="mt-2 text-sm text-slate">{money(l.repaid)} of {money(l.principal)} {borrowed ? 'repaid' : 'returned'} ({pct(done)})</p>
          </div>
          {can('finance.edit') && l.outstanding > 0 && (
            <div className="mt-5 flex flex-col gap-2">
              <Button variant="primary" block data-help={borrowed ? 'money.loan.repay' : 'money.loan.back'}
                onClick={() => quick.open({ type: 'txn', kind: borrowed ? 'loan_repay' : 'credit_back', preset: { loan_id: l.id } })}>
                {borrowed ? 'Record repayment' : 'Record money back'}
              </Button>
              <Button variant="ghost" block data-help={borrowed ? 'money.loan.borrowMore' : 'money.loan.lendMore'}
                onClick={() => quick.open({ type: 'txn', kind: borrowed ? 'loan_in' : 'credit_out', preset: { loan_id: l.id } })}>
                {borrowed ? 'Borrow more' : 'Lend more'}
              </Button>
            </div>
          )}
        </Panel>
        {details && (
          <Panel className="ledger px-5">
            {l.owner_name && <Kv k="Owner" v={l.owner_name} />}
            {l.phone && <Kv k="Phone" v={<a className="text-indigo" href={`tel:${l.phone}`}>{l.phone}</a>} />}
            {l.start_date && <Kv k="Started" v={day(l.start_date)} />}
            {l.due_date && <Kv k="Due" v={l.status === 'closed' ? day(l.due_date) : dueLabel(l.due_date)} />}
          </Panel>
        )}
        {l.notes && <p className="whitespace-pre-wrap text-slate">{l.notes}</p>}
        <Section title="Entries">
          {entries.length === 0 ? (
            <p className="px-1 text-sm text-slate">No entries yet.</p>
          ) : (
            <Panel className="ledger overflow-hidden">
              {entries.map((t) => <TxnRow key={t.id} t={t} onClick={() => nav(`/money/history?txn=${t.id}`)} />)}
            </Panel>
          )}
        </Section>
      </div>
    </Page>
  )
}
