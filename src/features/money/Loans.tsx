import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import { dueLabel } from '@/lib/dates'
import type { Loan } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Amount, Chip, Empty, Panel, RowsSkeleton, Section } from '@/components/ui/bits'
import { Row } from '@/components/ui/row'
import { quick } from '@/app/quick'
import { dayInline, LoadError, useParamChoice } from './shared'

const statuses = ['open', 'closed'] as const
type Dir = Loan['direction']

/** Money the company borrowed or lent, open (the default) or settled (?status=closed). */
export default function Loans() {
  const { can } = useCompany()
  const status = useParamChoice('status', statuses, 'open')
  const open = status === 'open'
  const list = useApi<Loan[]>('list_loans', { status })
  const borrowed = (list.data ?? []).filter((l) => l.direction === 'borrowed')
  const lent = (list.data ?? []).filter((l) => l.direction === 'lent')
  const sum = (ls: Loan[]) => ls.reduce((s, l) => s + l.outstanding, 0)

  const group = (title: string, help: string, ls: Loan[], dir: Dir) => (
    <Section
      title={<span data-help={help}>{title}</span>}
      sub={open && ls.length > 0 ? `${money(sum(ls))} ${dir === 'borrowed' ? 'still to pay back' : 'still to collect'}` : undefined}
      action={open && can('finance.edit') && (
        <Button size="sm" variant="quiet" data-help={dir === 'borrowed' ? 'money.loan.borrow' : 'money.loan.lend'}
          onClick={() => quick.open({ type: 'txn', kind: dir === 'borrowed' ? 'loan_in' : 'credit_out' })}>
          {dir === 'borrowed' ? 'Borrow' : 'Lend'}
        </Button>
      )}
    >
      {ls.length === 0 ? (
        <Empty title={open ? (dir === 'borrowed' ? 'No borrowed money' : 'Nothing lent out') : (dir === 'borrowed' ? 'Nothing repaid in full yet' : 'Nothing has come back in full yet')}>
          {open
            ? dir === 'borrowed'
              ? 'Money the company borrows is tracked here until it’s fully repaid.'
              : 'Money the company lends or gives on credit is tracked here until it comes back.'
            : 'Loans that are fully settled move here, so the open list stays short.'}
        </Empty>
      ) : (
        <Panel className="ledger overflow-hidden">
          {ls.map((l) => (
            <Row
              key={l.id}
              to={`/money/loans/${l.id}`}
              title={
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{l.party_name}</span>
                  {open && l.overdue && <Chip tone="out">Overdue</Chip>}
                </span>
              }
              meta={(open
                ? [l.owner_name && 'owner', `${money(l.principal)} total`, l.repaid ? `${money(l.repaid)} ${dir === 'borrowed' ? 'repaid' : 'back'}` : null, l.due_date && dueLabel(l.due_date)]
                : [l.owner_name && 'owner', l.last_date && `last entry ${dayInline(l.last_date)}`]
              ).filter(Boolean).join(' · ')}
              trail={<Amount value={open ? l.outstanding : l.principal} tone="plain" />}
              sub={open ? 'left' : dir === 'borrowed' ? 'paid back' : 'came back'}
              chevron
            />
          ))}
        </Panel>
      )}
    </Section>
  )

  return (
    <Page>
      <PageHeader title="Loans and credit" />
      {!list.data ? (
        list.isError ? <LoadError error={list.error} onRetry={() => list.refetch()} /> : <RowsSkeleton />
      ) : (
        <div className="flex flex-col gap-7">
          {group('Company owes', 'money.loans.owes', borrowed, 'borrowed')}
          {group('Owed to the company', 'money.loans.owed', lent, 'lent')}
        </div>
      )}
    </Page>
  )
}
