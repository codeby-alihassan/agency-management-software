import { Link } from 'react-router'
import { ArrowDownLeft, ArrowLeftRight, Landmark, Receipt } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import { dueLabel } from '@/lib/dates'
import type { MoneyOverview } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Amount, Empty, Panel, RowsSkeleton, Section, Skeleton } from '@/components/ui/bits'
import { IconBadge, Row } from '@/components/ui/row'
import { cn } from '@/lib/cn'
import { quick } from '@/app/quick'
import { accountTypes, dayInline, LoadError } from './shared'
import { WhoseMoney } from './WhoseMoney'

/** Balances: how much money the company has, in which account, and whose it really is. */
export default function Accounts() {
  const { can } = useCompany()
  const ov = useApi<MoneyOverview>('money_overview', {})
  const o = ov.data

  if (!o && ov.isError) {
    return (
      <Page>
        <PageHeader title="Balances" />
        <LoadError error={ov.error} onRetry={() => ov.refetch()} />
      </Page>
    )
  }

  // archived accounts only show while they still hold money
  const accounts = (o?.accounts ?? []).filter((a) => !a.is_archived || a.balance)
  const live = (o?.accounts ?? []).filter((a) => !a.is_archived)
  const latest = accounts.reduce<string | null>((m, a) => (a.last_date && (!m || a.last_date > m) ? a.last_date : m), null)
  const billsDue = o ? o.bills.overdue + o.bills.due_soon : 0
  const comingUp = !!o && (o.receivables.due.length > 0 || billsDue > 0 || o.loans.open > 0)

  return (
    <Page>
      <PageHeader title="Balances" />

      <div className="flex flex-col gap-7">
        <Panel className="p-5 md:p-6">
          <div data-help="money.cash">
            <p className="text-sm text-slate">Cash in all accounts</p>
            {o ? (
              <p className={cn('num mt-1 text-4xl font-semibold tracking-tight md:text-5xl', o.position.cash < 0 && 'text-khata')}>{money(o.position.cash)}</p>
            ) : <Skeleton className="mt-2 h-11 w-52" />}
            {o && (
              <p className="mt-2 text-sm text-slate">
                {live.length === 1 ? 'In 1 account' : `In ${live.length} accounts`}{latest ? ` · last entry ${dayInline(latest)}` : ''}
              </p>
            )}
          </div>
          {o && can('finance.edit') && live.length > 1 && (
            <Button className="mt-5" icon={<ArrowLeftRight className="size-4" />} data-help="money.transfer"
              onClick={() => quick.open({ type: 'txn', kind: 'transfer' })}>
              Move between accounts
            </Button>
          )}
        </Panel>

        <Section
          title={<span data-help="money.accounts">Accounts</span>}
          action={can('settings.manage') && <Link to="/settings/accounts" data-help="money.accounts.manage" className="text-sm font-medium text-indigo">Manage</Link>}
        >
          {!o ? <RowsSkeleton rows={3} /> : accounts.length === 0 ? (
            <Empty title="No money accounts yet"
              action={can('settings.manage') && <Link to="/settings/accounts" className="text-sm font-medium text-indigo">Add an account</Link>}>
              Add the bank accounts, cash box and wallets the company uses. Every entry goes into or out of one of them.
            </Empty>
          ) : (
            <Panel className="ledger overflow-hidden">
              {accounts.map((a) => (
                <Row
                  key={a.id}
                  to={`/money/history?account=${a.id}`}
                  title={a.name}
                  meta={[accountTypes[a.type], a.is_archived && 'archived', a.last_date ? `last entry ${dayInline(a.last_date)}` : 'no entries yet'].filter(Boolean).join(' · ')}
                  trail={<Amount value={a.balance ?? 0} tone={(a.balance ?? 0) < 0 ? 'out' : 'plain'} />}
                  chevron
                />
              ))}
            </Panel>
          )}
        </Section>

        <Section title={<span data-help="money.whose">Whose money is it?</span>} sub="The same cash, split by who it belongs to.">
          <Panel className="p-5">{o ? <WhoseMoney position={o.position} /> : <Skeleton className="h-48" />}</Panel>
        </Section>

        {o && comingUp && (
          <Section title={<span data-help="money.comingUp">Coming up</span>} sub="Money expected in, and payments due soon.">
            <Panel className="ledger overflow-hidden">
              {o.receivables.due.slice(0, 4).map((m) => (
                <Row
                  key={m.id}
                  to={can('projects.view') ? `/projects/${m.project_id}` : undefined}
                  lead={<IconBadge tone="in"><ArrowDownLeft /></IconBadge>}
                  title={m.title}
                  meta={`${m.project_name} · ${dueLabel(m.due_date)}`}
                  trail={<Amount value={m.amount} tone="plain" />}
                  sub={m.overdue ? 'overdue' : 'expected'}
                  chevron={can('projects.view')}
                />
              ))}
              {billsDue > 0 && (
                <Row
                  to="/money/bills"
                  lead={<IconBadge tone="out"><Receipt /></IconBadge>}
                  title={billsDue === 1 ? '1 bill due soon' : `${billsDue} bills due soon`}
                  meta={o.bills.overdue ? `${o.bills.overdue} overdue` : 'In the next few days'}
                  trail={<Amount value={o.bills.due_amount} tone="plain" />}
                  chevron
                />
              )}
              {o.loans.open > 0 && (
                <Row
                  to="/money/loans"
                  lead={<IconBadge><Landmark /></IconBadge>}
                  title="Loans and credit"
                  meta={[
                    o.loans.borrowed > 0 && `company owes ${money(o.loans.borrowed)}`,
                    o.loans.lent > 0 && `owed to the company ${money(o.loans.lent)}`,
                  ].filter(Boolean).join(' · ') || `${o.loans.open} open`}
                  chevron
                />
              )}
            </Panel>
          </Section>
        )}
      </div>
    </Page>
  )
}
