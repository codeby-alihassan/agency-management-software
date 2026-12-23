import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AlertTriangle, CalendarRange, CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react'
import { keepPreviousData } from '@tanstack/react-query'
import { endOfMonth } from 'date-fns'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import { format, parseISO, today } from '@/lib/dates'
import { periodOptions, periodRange, type PeriodKey } from '@/lib/period'
import type { Account, PeriodTotals, Position } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Amount, ChoiceList, Empty, Panel, Section, Skeleton } from '@/components/ui/bits'
import { Row } from '@/components/ui/row'
import { Sheet } from '@/components/ui/sheet'
import { MonthBars, RankBars } from '@/components/shared/Charts'
import { cn } from '@/lib/cn'
import { LoadError, useParamChoice } from './shared'
import { WhoseMoney } from './WhoseMoney'

interface Report {
  from: string
  to: string
  totals: PeriodTotals
  months: { month: string; income: number; expenses: number }[]
  expense_by_category: { id: string | null; name: string; color: string | null; amount: number; count: number }[]
  income_by_category: { id: string | null; name: string; color: string | null; amount: number; count: number }[]
  by_project: { id: string; name: string; income: number; expenses: number }[]
  by_client: { id: string; name: string; income: number; count: number }[]
  by_product: { id: string; name: string; income: number; count: number }[]
  by_account: Account[]
  position: Position
  trial_total: number
}

const periods = periodOptions.map((p) => p.value)
const longDay = (v: string) => format(parseISO(v), 'd MMM yyyy')
const span = (from?: string, to?: string) => (from && to ? `${longDay(from)} to ${longDay(to)}` : 'Everything recorded so far')
const monthName = (ym: string) => format(parseISO(`${ym}-01`), 'MMMM yyyy')
const monthEnd = (ym: string) => format(endOfMonth(parseISO(`${ym}-01`)), 'yyyy-MM-dd')

/** Sales, expenses and profit for a period (?period=, the financial year by default). */
export default function Reports() {
  const { company } = useCompany()
  const [, setParams] = useSearchParams()
  const period = useParamChoice<PeriodKey>('period', periods, 'fy')
  const [picking, setPicking] = useState(false)
  const [asList, setAsList] = useState(false)
  const fy = company.fiscal_year_start
  const r0 = periodRange(period, fy)
  const q = useApi<Report>('report', period === 'all' ? { from: '2000-01-01' } : { from: r0.from, to: r0.to }, { placeholderData: keepPreviousData })
  const r = q.data

  const choose = (v: PeriodKey) => {
    setParams((prev) => {
      const n = new URLSearchParams(prev)
      if (v === 'fy') n.delete('period')
      else n.set('period', v)
      return n
    }, { replace: true })
    setPicking(false)
  }

  // the entries behind a number, in Money history
  const historyLink = (extra: Record<string, string>) => {
    const p = new URLSearchParams(extra)
    if (r0.from) p.set('from', r0.from)
    if (r0.to) p.set('to', r0.to)
    return `/money/history?${p.toString()}`
  }

  // "All time" starts in 2000: skip the empty years before the first entry
  let months = r?.months ?? []
  if (period === 'all') {
    const first = months.findIndex((m) => m.income || m.expenses)
    months = first < 0 ? months.slice(-1) : months.slice(first)
  }
  const thisMonth = today().slice(0, 7)
  const pastMonths = months.filter((m) => m.month <= thisMonth).reverse()
  const quiet = !!r && r.totals.income === 0 && r.totals.expenses === 0

  return (
    <Page>
      <PageHeader title="Reports" />

      <div className="flex flex-col gap-7">
        <button type="button" data-help="money.report.period" onClick={() => setPicking(true)}
          className="flex w-full items-center gap-3 rounded-2xl bg-sheet px-4 py-3.5 text-left transition-colors hover:bg-sunk/60 active:bg-sunk">
          <CalendarRange className="size-5 shrink-0 text-slate" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{periodOptions.find((p) => p.value === period)?.label ?? r0.label}</span>
            <span className="block truncate text-sm text-slate">{span(r0.from, r0.to)}</span>
          </span>
          <span className="text-sm text-slate">Change</span>
          <ChevronDown className="size-4 shrink-0 text-faint" aria-hidden />
        </button>

        {!r ? (
          q.isError ? <LoadError error={q.error} onRetry={() => q.refetch()} /> : <Skeleton className="h-96 rounded-2xl" />
        ) : (
          <div className={cn('flex flex-col gap-7 transition-opacity', q.isPlaceholderData && 'opacity-60')}>
            <Panel className="ledger overflow-hidden">
              <Total label="Sales" help="money.report.sales" value={r.totals.income}
                note={r.totals.sales_count === 1 ? '1 sale' : `${r.totals.sales_count} sales`}
                to={historyLink({ group: 'in', kinds: 'income' })} />
              <Total label="Expenses" help="money.report.expenses" value={r.totals.expenses}
                to={historyLink({ group: 'out', kinds: 'expense' })} />
              <Total label="Profit" help="money.report.profit" value={r.totals.profit} big
                note={r.totals.income ? `${Math.round((r.totals.profit / r.totals.income) * 100)}% of sales` : 'Sales minus expenses'} />
              <Total label="Cash now" help="money.report.cash" value={r.position.cash} note="In all accounts today" to="/money/accounts" />
            </Panel>

            {quiet ? (
              <Empty title="No sales or expenses in this period">Pick another period above, or add sales and expenses in Money history.</Empty>
            ) : (
              <>
                {months.length > 1 && (
                  <Section
                    title={<span data-help="money.report.months">Month by month</span>}
                    action={
                      <button type="button" data-help="money.report.view" onClick={() => setAsList(!asList)}
                        className="text-sm font-medium text-indigo">
                        {asList ? 'Show chart' : 'Show list'}
                      </button>
                    }
                  >
                    {asList ? (
                      <Panel className="ledger overflow-hidden">
                        {pastMonths.map((m) => (
                          <Row
                            key={m.month}
                            to={`/money/history?from=${m.month}-01&to=${monthEnd(m.month)}`}
                            title={monthName(m.month)}
                            meta={`Sales ${money(m.income)} · Expenses ${money(m.expenses)}`}
                            trail={<Amount value={m.income - m.expenses} tone={m.income - m.expenses < 0 ? 'out' : 'plain'} />}
                            sub="profit"
                            chevron
                          />
                        ))}
                      </Panel>
                    ) : (
                      <Panel className="p-4 md:p-5"><MonthBars data={months} /></Panel>
                    )}
                  </Section>
                )}

                <Section title={<span data-help="money.report.earned">Where money came from</span>}>
                  <Panel className="p-5">
                    {r.income_by_category.length ? <RankBars rows={r.income_by_category} series="in" /> : <p className="text-slate">No sales in this period.</p>}
                  </Panel>
                </Section>

                <Section title={<span data-help="money.report.spent">Where money went</span>}>
                  <Panel className="p-5">
                    {r.expense_by_category.length ? <RankBars rows={r.expense_by_category} series="out" /> : <p className="text-slate">No expenses in this period.</p>}
                  </Panel>
                </Section>

                {r.by_project.length > 0 && (
                  <Section title={<span data-help="money.report.projects">Projects</span>} sub="Received and spent on each project in this period.">
                    <Panel className="ledger overflow-hidden">
                      {r.by_project.map((p) => (
                        <Row
                          key={p.id}
                          to={historyLink({ project: p.id })}
                          title={p.name}
                          meta={`Received ${money(p.income)} · Spent ${money(p.expenses)}`}
                          trail={<Amount value={p.income - p.expenses} tone={p.income - p.expenses < 0 ? 'out' : 'plain'} />}
                          sub="profit"
                          chevron
                        />
                      ))}
                    </Panel>
                  </Section>
                )}

                {r.by_client.length > 0 && (
                  <Section title="Clients">
                    <Panel className="p-5"><RankBars rows={r.by_client.map((c) => ({ name: c.name, amount: c.income, sub: c.count === 1 ? '1 payment' : `${c.count} payments` }))} series="in" /></Panel>
                  </Section>
                )}

                {r.by_product.length > 0 && (
                  <Section title="Products">
                    <Panel className="p-5"><RankBars rows={r.by_product.map((c) => ({ name: c.name, amount: c.income, sub: c.count === 1 ? '1 sale' : `${c.count} sales` }))} series="in" /></Panel>
                  </Section>
                )}
              </>
            )}

            <Section title={<span data-help="money.whose">Whose money is it, today</span>}>
              <Panel className="p-5"><WhoseMoney position={r.position} /></Panel>
            </Section>

            <div data-help="money.report.books" className="flex items-start gap-3 rounded-2xl bg-sheet p-4 text-sm">
              {r.trial_total === 0 ? <CheckCircle2 className="size-5 shrink-0 text-rupee" /> : <AlertTriangle className="size-5 shrink-0 text-khata" />}
              <p className="text-slate">
                {r.trial_total === 0
                  ? 'Books balance. Every entry is recorded on both sides, so the totals above add up.'
                  : `The books are out of balance by ${money(r.trial_total)}. Export your data from Settings and contact whoever set this up.`}
              </p>
            </div>
          </div>
        )}
      </div>

      <Sheet open={picking} onOpenChange={setPicking} title="Report period" description="Every number on this page covers the dates you pick.">
        <ChoiceList
          label="Report period"
          value={period}
          onChange={choose}
          options={periodOptions.map((p) => {
            const x = periodRange(p.value, fy)
            return { value: p.value, label: p.label, hint: span(x.from, x.to) }
          })}
        />
      </Sheet>
    </Page>
  )
}

/** One headline number: label (and a note) on the left, the amount on the right. */
function Total({ label, value, note, help, to, big }: { label: string; value: number; note?: ReactNode; help: string; to?: string; big?: boolean }) {
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {note && <span className="mt-0.5 block text-sm text-slate">{note}</span>}
      </span>
      <span className={cn('num shrink-0 text-right font-semibold tracking-tight', big ? 'text-2xl' : 'text-lg', value < 0 && 'text-khata')}>{money(value)}</span>
      {to && <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />}
    </>
  )
  const cls = 'flex w-full items-center gap-3 px-4 py-3.5'
  return to ? (
    <Link to={to} data-help={help} className={cn(cls, 'transition-colors hover:bg-sunk/60 active:bg-sunk')}>{inner}</Link>
  ) : (
    <div data-help={help} className={cls}>{inner}</div>
  )
}
