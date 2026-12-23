import { useNavigate, useParams } from 'react-router'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money, pct } from '@/lib/money'
import { day } from '@/lib/dates'
import type { Owner } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Avatar, Empty, Panel, Section, Skeleton } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { quick } from '@/app/quick'

interface Statement {
  owner: Owner
  shares: { ownership_pct: number | null; profit_pct: number | null } | null
  payable: number
  advance: number
  capital: number
  loan_to_company: number
  earned_all: number
  paid_all: number
  lines: { date: string; type: string; title: string; amount: number; txn_id: string | null; distribution_id: string | null; number: number | null; dir: 'in' | 'out' | 'settle' }[]
}

const typeLabel: Record<string, string> = {
  share: 'Profit share', advance_settled: 'Advance taken back', payout: 'Paid out', owner_advance: 'Advance',
  owner_invest: 'Invested', capital_return: 'Capital returned', loan_in: 'Lent to company', loan_repay: 'Loan repaid',
}

export default function OwnerStatement() {
  const { id } = useParams()
  const nav = useNavigate()
  const { can } = useCompany()
  const q = useApi<Statement>('owner_statement', { owner_id: id })
  const s = q.data
  if (!s) return <Page width="narrow"><Skeleton className="h-96" /></Page>
  const o = s.owner

  const tiles = [
    { label: 'Owed to them', value: s.payable, help: 'Split but not paid yet', strong: true },
    { label: 'Advance taken', value: s.advance, help: 'Taken back from the next share' },
    { label: 'Invested', value: s.capital, help: 'Their money in the company' },
    s.loan_to_company ? { label: 'Lent to company', value: s.loan_to_company, help: 'Company has to repay' } : null,
  ].filter(Boolean) as { label: string; value: number; help: string; strong?: boolean }[]

  return (
    <Page width="narrow">
      <PageHeader
        back="/money"
        title={<span className="flex items-center gap-3"><Avatar name={o.name} color={o.color} size={40} />{o.name}</span>}
        sub={s.shares ? `Owns ${pct(s.shares.ownership_pct, 2)} · gets ${pct(s.shares.profit_pct, 2)} of profit` : undefined}
      />
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-3">
          {tiles.map((t) => (
            <Panel key={t.label} className="p-4">
              <p className="text-sm text-slate">{t.label}</p>
              <p className={cn('num mt-1 font-semibold', t.strong ? 'text-2xl' : 'text-lg')}>{money(t.value)}</p>
              <p className="mt-0.5 text-xs text-faint">{t.help}</p>
            </Panel>
          ))}
        </div>
        {can('finance.edit') && (
          <div className="flex flex-wrap gap-2">
            {can('finance.distribute') && s.payable > 0 && (
              <Button variant="primary" onClick={() => quick.open({ type: 'txn', kind: 'payout', preset: { owner_id: o.id, amount: s.payable } })}>Pay {money(s.payable)}</Button>
            )}
            <Button onClick={() => quick.open({ type: 'txn', kind: 'owner_advance', preset: { owner_id: o.id } })}>Give advance</Button>
            <Button variant="quiet" onClick={() => quick.open({ type: 'txn', kind: 'owner_invest', preset: { owner_id: o.id } })}>Record investment</Button>
            {s.capital > 0 && <Button variant="quiet" onClick={() => quick.open({ type: 'txn', kind: 'capital_return', preset: { owner_id: o.id } })}>Return capital</Button>}
          </div>
        )}
        <p className="text-sm text-slate">Earned {money(s.earned_all)} from profit splits so far, paid {money(s.paid_all)}.</p>

        <Section title="Statement">
          {s.lines.length === 0 ? <Empty title="Nothing yet">Shares, payouts, advances and investments for {o.name} show up here.</Empty> : (
            <Panel className="ledger overflow-hidden">
              {s.lines.map((l, i) => (
                <button key={i} type="button" onClick={() => nav(l.distribution_id ? `/money/distributions/${l.distribution_id}` : `/money/history?txn=${l.txn_id}`)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-sunk/60">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{l.title}</p>
                    <p className="text-sm text-slate">{typeLabel[l.type] ?? l.type} · {day(l.date)}</p>
                  </div>
                  <span className={cn('num font-medium', l.dir === 'in' && 'text-rupee', l.dir === 'out' && 'text-ink', l.dir === 'settle' && 'text-slate')}>
                    {l.dir === 'in' ? '+' : l.dir === 'out' ? '−' : ''}{money(l.amount)}
                  </span>
                </button>
              ))}
            </Panel>
          )}
        </Section>
      </div>
    </Page>
  )
}
