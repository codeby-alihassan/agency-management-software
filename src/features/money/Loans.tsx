import { useState } from 'react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import { dueLabel } from '@/lib/dates'
import type { Loan } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Amount, Chip, Empty, Panel, RowsSkeleton, Section, Segmented } from '@/components/ui/bits'
import { Row } from '@/components/ui/row'
import { quick } from '@/app/quick'
import { MoneyNav } from './shared'

export default function Loans() {
  const { can } = useCompany()
  const [status, setStatus] = useState<'open' | 'closed'>('open')
  const list = useApi<Loan[]>('list_loans', { status })
  const borrowed = (list.data ?? []).filter((l) => l.direction === 'borrowed')
  const lent = (list.data ?? []).filter((l) => l.direction === 'lent')
  const sum = (ls: Loan[]) => ls.reduce((s, l) => s + l.outstanding, 0)

  const group = (title: string, ls: Loan[], dir: 'borrowed' | 'lent') => (
    <Section title={title} sub={status === 'open' && ls.length ? `${money(sum(ls))} ${dir === 'borrowed' ? 'still to pay back' : 'still to collect'}` : undefined}
      action={can('finance.edit') && <Button size="sm" variant="quiet" onClick={() => quick.open({ type: 'txn', kind: dir === 'borrowed' ? 'loan_in' : 'credit_out' })}>{dir === 'borrowed' ? 'Borrow' : 'Lend'}</Button>}>
      {ls.length === 0 ? (
        <Empty title={dir === 'borrowed' ? 'No borrowed money' : 'Nothing lent out'}>
          {dir === 'borrowed' ? 'Money the company borrows is tracked here until it’s fully repaid.' : 'Money the company lends or gives on credit is tracked here until it comes back.'}
        </Empty>
      ) : (
        <Panel className="ledger overflow-hidden">
          {ls.map((l) => (
            <Row key={l.id} to={`/money/loans/${l.id}`} title={<span className="flex items-center gap-2">{l.party_name}{l.overdue && <Chip tone="out">Overdue</Chip>}</span>}
              meta={[l.owner_name && 'owner', `${money(l.principal)} total`, l.repaid ? `${money(l.repaid)} ${dir === 'borrowed' ? 'repaid' : 'back'}` : null, l.due_date && dueLabel(l.due_date)].filter(Boolean).join(' · ')}
              trail={<Amount value={l.outstanding} tone="plain" />} sub={status === 'open' ? 'left' : 'settled'} chevron />
          ))}
        </Panel>
      )}
    </Section>
  )

  return (
    <Page>
      <PageHeader title="Loans and credit" />
      <MoneyNav />
      <Segmented className="mb-5 self-start" value={status} onChange={setStatus} options={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Settled' }]} />
      {!list.data ? <RowsSkeleton /> : (
        <div className="grid gap-6 lg:grid-cols-2">
          {group('Company owes', borrowed, 'borrowed')}
          {group('Owed to the company', lent, 'lent')}
        </div>
      )}
    </Page>
  )
}
