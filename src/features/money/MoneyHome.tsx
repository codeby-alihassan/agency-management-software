import { Link, useNavigate } from 'react-router'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Landmark, Receipt, Users } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useLocalState } from '@/lib/hooks'
import { money, pct } from '@/lib/money'
import { day, dueLabel } from '@/lib/dates'
import { periodOptions, periodRange, type PeriodKey } from '@/lib/period'
import type { MoneyOverview, Txn } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Amount, Avatar, Empty, Panel, RowsSkeleton, Section, Skeleton } from '@/components/ui/bits'
import { Row } from '@/components/ui/row'
import { cn } from '@/lib/cn'
import { quick } from '@/app/quick'
import { MoneyNav, TxnRow } from './shared'
import { WhoseMoney } from './WhoseMoney'

const accountIcon: Record<string, string> = { cash: 'Cash', bank: 'Bank', wallet: 'Wallet', online: 'Online', other: 'Other' }

export default function MoneyHome() {
  const { can, company } = useCompany()
  const nav = useNavigate()
  const [period, setPeriod] = useLocalState<PeriodKey>('cos.money.period', 'month')
  const range = periodRange(period, company.fiscal_year_start)
  const ov = useApi<MoneyOverview>('money_overview', { from: range.from ?? '1900-01-01', to: range.to ?? '2999-12-31' })
  const recent = useApi<{ items: Txn[] }>('list_transactions', { limit: 8 })
  const o = ov.data

  return (
    <Page>
      <PageHeader
        title="Money"
        actions={can('finance.edit') && (
          <div className="hidden gap-2 md:flex">
            <Button icon={<ArrowDownLeft className="size-4 text-rupee" />} onClick={() => quick.open({ type: 'txn', kind: 'income' })}>Sale</Button>
            <Button icon={<ArrowUpRight className="size-4 text-khata" />} onClick={() => quick.open({ type: 'txn', kind: 'expense' })}>Expense</Button>
            <Button variant="primary" onClick={() => quick.open({ type: 'txn' })}>New entry</Button>
          </div>
        )}
      />
      <MoneyNav />

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="flex flex-col gap-6">
          {/* Cash and whose it is */}
          <Panel className="p-5 md:p-6">
            {!o ? <Skeleton className="h-40" /> : (
              <>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-sm text-slate">Cash in all accounts</p>
                    <p className="num mt-1 text-4xl font-semibold tracking-tight md:text-5xl">{money(o.position.cash)}</p>
                  </div>
                  {can('finance.edit') && o.accounts.length > 1 && (
                    <Button size="sm" variant="quiet" icon={<ArrowLeftRight className="size-4" />} onClick={() => quick.open({ type: 'txn', kind: 'transfer' })}>Move between accounts</Button>
                  )}
                </div>
                <h2 className="mt-6 mb-3 font-semibold">Whose money is it?</h2>
                <WhoseMoney position={o.position} />
              </>
            )}
          </Panel>

          {/* Period */}
          <Section
            title="Sales and expenses"
            action={
              <select value={period} onChange={(e) => setPeriod(e.target.value as PeriodKey)} className="h-9 rounded-lg border border-rule-strong bg-sheet px-2.5 text-sm" aria-label="Period">
                {periodOptions.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            }
          >
            <Panel className="grid grid-cols-3 divide-x divide-rule">
              {(['income', 'expenses', 'profit'] as const).map((k) => {
                const v = o?.period[k] ?? 0
                const prev = o?.previous[k] ?? 0
                const change = period !== 'all' && prev ? (v - prev) / Math.abs(prev) : null
                return (
                  <Link key={k} to={k === 'profit' ? '/money/reports' : `/money/history?kinds=${k === 'income' ? 'income' : 'expense'}${range.from ? `&from=${range.from}&to=${range.to}` : ''}`} className="px-4 py-4 hover:bg-sunk/50 md:px-5">
                    <p className="text-sm text-slate">{k === 'income' ? 'Sales' : k === 'expenses' ? 'Expenses' : 'Profit'}</p>
                    {o ? <p className={cn('num mt-1 text-lg font-semibold md:text-xl', k === 'profit' && v < 0 && 'text-khata')}>{money(v)}</p> : <Skeleton className="mt-2 h-6 w-20" />}
                    {change !== null && Number.isFinite(change) && (
                      <p className={cn('num mt-0.5 text-xs', (k === 'expenses' ? change <= 0 : change >= 0) ? 'text-rupee' : 'text-khata')}>
                        {change >= 0 ? '+' : ''}{pct(change * 100)} vs before
                      </p>
                    )}
                  </Link>
                )
              })}
            </Panel>
          </Section>

          {/* Recent */}
          <Section title="Latest entries" action={<Link to="/money/history" className="text-sm font-medium text-indigo">See all</Link>}>
            {!recent.data ? <RowsSkeleton rows={4} /> : recent.data.items.length === 0 ? (
              <Empty title="No money entries yet" action={can('finance.edit') && <Button variant="primary" onClick={() => quick.open({ type: 'txn', kind: 'income' })}>Add your first sale</Button>}>
                Add sales and expenses as they happen. Profit is only split when you decide.
              </Empty>
            ) : (
              <Panel className="ledger overflow-hidden">
                {recent.data.items.map((t) => <TxnRow key={t.id} t={t} onClick={() => nav(`/money/history?txn=${t.id}`)} />)}
              </Panel>
            )}
          </Section>
        </div>

        <div className="flex flex-col gap-6">
          {/* Distribution */}
          {o && (
            <Panel className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-slate">Ready to split</p>
                  <p className={cn('num mt-1 text-2xl font-semibold', o.pool.net < 0 && 'text-khata')}>{money(o.pool.net)}</p>
                  <p className="mt-1 text-sm text-slate">
                    {o.pool.count === 0 ? 'Nothing new since the last split.' : `${o.pool.count} entries since ${day(o.pool.oldest)}: ${money(o.pool.income)} in, ${money(o.pool.expenses)} out.`}
                  </p>
                </div>
                <Users className="size-5 text-faint" />
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {can('finance.distribute') && o.pool.net > 0 && <Button variant="primary" onClick={() => nav('/money/distributions/new')}>Split profit</Button>}
                {o.pending_distributions > 0 && <Button onClick={() => nav('/money/distributions')}>{o.pending_distributions} waiting for approval</Button>}
              </div>
            </Panel>
          )}

          {/* Owners */}
          <Section title="Owners" action={<Link to="/money/distributions" className="text-sm font-medium text-indigo">Past splits</Link>}>
            <Panel className="ledger overflow-hidden">
              {!o ? <div className="p-4"><Skeleton className="h-20" /></div> : o.owners.map((ow) => (
                <Row
                  key={ow.id}
                  to={`/money/owners/${ow.id}`}
                  lead={<Avatar name={ow.name} color={ow.color} size={36} />}
                  title={ow.name}
                  meta={[ow.profit_pct != null && `${pct(ow.profit_pct)} of profit`, ow.advance > 0 && `advance ${money(ow.advance)}`].filter(Boolean).join(' · ') || 'No balance'}
                  trail={ow.payable > 0 ? <Amount value={ow.payable} tone="plain" /> : <span className="text-sm text-faint">Nothing owed</span>}
                  sub={ow.payable > 0 ? 'owed' : undefined}
                  chevron
                />
              ))}
            </Panel>
            {o && can('finance.distribute') && o.owners.some((x) => x.payable > 0) && (
              <p className="px-1 text-sm text-slate">Open an owner to pay what they're owed.</p>
            )}
          </Section>

          {/* Accounts */}
          <Section title="Accounts">
            <Panel className="ledger overflow-hidden">
              {!o ? <div className="p-4"><Skeleton className="h-16" /></div> : o.accounts.filter((a) => !a.is_archived || a.balance).map((a) => (
                <Row
                  key={a.id}
                  to={`/money/history?account=${a.id}`}
                  title={a.name}
                  meta={[accountIcon[a.type], a.last_date && `last entry ${day(a.last_date)}`].filter(Boolean).join(' · ')}
                  trail={<Amount value={a.balance ?? 0} tone={(a.balance ?? 0) < 0 ? 'out' : 'plain'} />}
                />
              ))}
            </Panel>
          </Section>

          {/* Coming in and going out */}
          {o && (o.receivables.due.length > 0 || o.bills.overdue + o.bills.due_soon > 0 || o.loans.open > 0) && (
            <Section title="Coming up">
              <Panel className="ledger overflow-hidden">
                {o.receivables.due.slice(0, 4).map((m) => (
                  <Row key={m.id} to={`/projects/${m.project_id}`} lead={<ArrowDownLeft className="size-4 text-rupee" />}
                    title={m.title} meta={`${m.project_name} · ${dueLabel(m.due_date)}`}
                    trail={<Amount value={m.amount} tone="plain" />} sub={m.overdue ? 'overdue' : 'expected'} />
                ))}
                {o.bills.overdue + o.bills.due_soon > 0 && (
                  <Row to="/money/bills" lead={<Receipt className="size-4 text-khata" />} title={`${o.bills.overdue + o.bills.due_soon} bills due soon`}
                    meta={o.bills.overdue ? `${o.bills.overdue} overdue` : 'In the next week'} trail={<Amount value={o.bills.due_amount} tone="plain" />} chevron />
                )}
                {o.loans.open > 0 && (
                  <Row to="/money/loans" lead={<Landmark className="size-4 text-slate" />} title="Loans and credit"
                    meta={[o.loans.borrowed > 0 && `you owe ${money(o.loans.borrowed)}`, o.loans.lent > 0 && `owed to you ${money(o.loans.lent)}`].filter(Boolean).join(' · ')} chevron />
                )}
              </Panel>
            </Section>
          )}
        </div>
      </div>
    </Page>
  )
}
