import { useState } from 'react'
import { CheckCircle2, AlertTriangle } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import { day, monthLabel } from '@/lib/dates'
import { periodOptions, periodRange, type PeriodKey } from '@/lib/period'
import type { Account, PeriodTotals, Position } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Empty, Panel, Section, Skeleton } from '@/components/ui/bits'
import { MonthBars, RankBars } from '@/components/shared/Charts'
import { cn } from '@/lib/cn'
import { MoneyNav } from './shared'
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

export default function Reports() {
  const { company } = useCompany()
  const [period, setPeriod] = useState<PeriodKey>('fy')
  const r0 = periodRange(period, company.fiscal_year_start)
  const q = useApi<Report>('report', period === 'all' ? { from: '2000-01-01' } : { from: r0.from, to: r0.to })
  const r = q.data
  const [showTable, setShowTable] = useState(false)

  return (
    <Page>
      <PageHeader title="Reports" sub={r ? `${day(r.from)} to ${day(r.to)}` : r0.label}
        actions={<select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value as PeriodKey)} className="h-9 rounded-lg border border-rule-strong bg-sheet px-2.5 text-sm">
          {periodOptions.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>} />
      <MoneyNav />
      {!r ? <Skeleton className="h-96" /> : (
        <div className="flex flex-col gap-6">
          <Panel className="grid grid-cols-2 gap-px overflow-hidden bg-rule md:grid-cols-4">
            {[
              ['Sales', r.totals.income, `${r.totals.sales_count} sales`],
              ['Expenses', r.totals.expenses, null],
              ['Profit', r.totals.profit, r.totals.income ? `${Math.round((r.totals.profit / r.totals.income) * 100)}% margin` : null],
              ['Cash now', r.position.cash, null],
            ].map(([label, v, sub]) => (
              <div key={label as string} className="bg-sheet p-4">
                <p className="text-sm text-slate">{label}</p>
                <p className={cn('num mt-1 text-xl font-semibold', (v as number) < 0 && 'text-khata')}>{money(v as number)}</p>
                {sub && <p className="text-xs text-faint">{sub}</p>}
              </div>
            ))}
          </Panel>

          <Section title="Month by month" action={<button type="button" className="text-sm text-indigo" onClick={() => setShowTable(!showTable)}>{showTable ? 'Show chart' : 'Show table'}</button>}>
            <Panel className="p-4 md:p-5">
              {showTable ? (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-slate"><th className="py-1.5 font-medium">Month</th><th className="text-right font-medium">Sales</th><th className="text-right font-medium">Expenses</th><th className="text-right font-medium">Profit</th></tr></thead>
                  <tbody className="num">
                    {r.months.map((m) => (
                      <tr key={m.month} className="border-t border-rule">
                        <td className="py-1.5">{monthLabel(m.month)}</td><td className="text-right">{money(m.income)}</td><td className="text-right">{money(m.expenses)}</td>
                        <td className={cn('text-right', m.income - m.expenses < 0 && 'text-khata')}>{money(m.income - m.expenses)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <MonthBars data={r.months} />}
            </Panel>
          </Section>

          <div className="grid gap-6 md:grid-cols-2">
            <Section title="Where money went">
              <Panel className="p-5">{r.expense_by_category.length ? <RankBars rows={r.expense_by_category} series="out" /> : <p className="text-slate">No expenses in this period.</p>}</Panel>
            </Section>
            <Section title="Where money came from">
              <Panel className="p-5">{r.income_by_category.length ? <RankBars rows={r.income_by_category} series="in" /> : <p className="text-slate">No sales in this period.</p>}</Panel>
            </Section>
          </div>

          {r.by_project.length > 0 && (
            <Section title="Projects">
              <Panel className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm">
                  <thead><tr className="text-left text-slate"><th className="px-4 py-2.5 font-medium">Project</th><th className="px-4 text-right font-medium">Received</th><th className="px-4 text-right font-medium">Spent</th><th className="px-4 text-right font-medium">Profit</th></tr></thead>
                  <tbody className="num">
                    {r.by_project.map((p) => (
                      <tr key={p.id} className="border-t border-rule">
                        <td className="px-4 py-2.5 font-sans">{p.name}</td><td className="px-4 text-right">{money(p.income)}</td><td className="px-4 text-right">{money(p.expenses)}</td>
                        <td className={cn('px-4 text-right font-medium', p.income - p.expenses < 0 && 'text-khata')}>{money(p.income - p.expenses)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            </Section>
          )}

          <div className="grid gap-6 md:grid-cols-2">
            {r.by_client.length > 0 && (
              <Section title="Clients"><Panel className="p-5"><RankBars rows={r.by_client.map((c) => ({ name: c.name, amount: c.income, sub: `${c.count} payments` }))} series="in" /></Panel></Section>
            )}
            {r.by_product.length > 0 && (
              <Section title="Products"><Panel className="p-5"><RankBars rows={r.by_product.map((c) => ({ name: c.name, amount: c.income, sub: `${c.count} sales` }))} series="in" /></Panel></Section>
            )}
          </div>

          <Section title="Whose money is it, today">
            <Panel className="p-5"><WhoseMoney position={r.position} /></Panel>
          </Section>

          <Panel className="flex items-start gap-3 p-4 text-sm">
            {r.trial_total === 0 ? <CheckCircle2 className="size-5 shrink-0 text-rupee" /> : <AlertTriangle className="size-5 shrink-0 text-khata" />}
            <p className="text-slate">
              {r.trial_total === 0
                ? 'Books balance. Every entry is recorded on both sides, so the totals above add up.'
                : `The books are out of balance by ${money(r.trial_total)}. Export your data from Settings and contact whoever set this up.`}
            </p>
          </Panel>
          {r.totals.income === 0 && r.totals.expenses === 0 && <Empty title="No sales or expenses in this period" />}
        </div>
      )}
    </Page>
  )
}
