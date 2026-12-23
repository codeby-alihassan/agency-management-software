import type { ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money, pct } from '@/lib/money'
import { day } from '@/lib/dates'
import type { Owner, TxnKind } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Avatar, Empty, Panel, Section, Skeleton } from '@/components/ui/bits'
import { IconBadge } from '@/components/ui/row'
import { cn } from '@/lib/cn'
import { quick } from '@/app/quick'
import { kinds, LoadError } from './shared'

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
  if (!s) {
    return (
      <Page width="narrow">
        <PageHeader back="/money/owners" title="Owner" />
        {q.isError ? <LoadError error={q.error} onRetry={() => q.refetch()} /> : <Skeleton className="h-96 rounded-2xl" />}
      </Page>
    )
  }
  const o = s.owner

  const position: { label: string; value: number; note: string; help: string; strong?: boolean }[] = [
    { label: 'Owed to them', value: s.payable, note: 'Split but not paid yet', help: 'money.owner.owed', strong: true },
    { label: 'Advance taken', value: s.advance, note: 'Taken back from the next share', help: 'money.owner.advance' },
    { label: 'Invested', value: s.capital, note: 'Their money in the company', help: 'money.owner.invested' },
    ...(s.loan_to_company ? [{ label: 'Lent to company', value: s.loan_to_company, note: 'The company has to repay it', help: 'money.owner.lent' }] : []),
  ]
  const entry = (kind: TxnKind) => () => quick.open({ type: 'txn', kind, preset: { owner_id: o.id } })

  return (
    <Page width="narrow">
      <PageHeader
        back="/money/owners"
        title={<span className="flex min-w-0 items-center gap-3"><Avatar name={o.name} color={o.color} size={32} /><span className="truncate">{o.name}</span></span>}
        sub={s.shares ? `Owns ${pct(s.shares.ownership_pct, 2)} · gets ${pct(s.shares.profit_pct, 2)} of profit` : undefined}
      />
      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-3">
          <Panel className="ledger overflow-hidden">
            {position.map((t) => (
              <div key={t.label} data-help={t.help} className="flex items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t.label}</p>
                  <p className="text-sm text-slate">{t.note}</p>
                </div>
                <p className={cn('num shrink-0 text-right font-semibold tracking-tight', t.strong ? 'text-2xl' : 'text-lg')}>{money(t.value)}</p>
              </div>
            ))}
          </Panel>
          {can('finance.edit') && can('finance.distribute') && s.payable > 0 && (
            <Button variant="primary" size="lg" block data-help="money.owner.pay"
              onClick={() => quick.open({ type: 'txn', kind: 'payout', preset: { owner_id: o.id, amount: s.payable } })}>
              Pay {money(s.payable)}
            </Button>
          )}
        </div>

        {can('finance.edit') && (
          <Section title="Record for this owner">
            <Panel className="ledger overflow-hidden">
              <Action kind="owner_advance" help="money.owner.giveAdvance" title="Give advance" hint="They take money now. It comes out of their next profit share." onClick={entry('owner_advance')} />
              <Action kind="owner_invest" help="money.owner.invest" title="Record investment" hint="They put their own money into the company." onClick={entry('owner_invest')} />
              {s.capital > 0 && (
                <Action kind="capital_return" help="money.owner.returnCapital" title="Return capital" hint="Give back some of the money they invested." onClick={entry('capital_return')} />
              )}
            </Panel>
          </Section>
        )}

        <Section title="All time">
          <Panel className="ledger overflow-hidden">
            <div data-help="money.owner.earned" className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-slate">Earned from profit splits</span>
              <span className="num font-medium">{money(s.earned_all)}</span>
            </div>
            <div data-help="money.owner.paid" className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-slate">Paid to them</span>
              <span className="num font-medium">{money(s.paid_all)}</span>
            </div>
          </Panel>
        </Section>

        <Section title="Statement">
          {s.lines.length === 0 ? <Empty title="Nothing yet">Shares, payouts, advances and investments for {o.name} show up here.</Empty> : (
            <Panel className="ledger overflow-hidden">
              {s.lines.map((l, i) => {
                const to = l.distribution_id ? `/money/distributions/${l.distribution_id}` : l.txn_id ? `/money/history?txn=${l.txn_id}` : null
                const inner = (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{l.title}</p>
                      <p className="text-sm text-slate">{typeLabel[l.type] ?? l.type} · {day(l.date)}</p>
                    </div>
                    <span className={cn('num shrink-0 font-medium', l.dir === 'in' && 'text-rupee', l.dir === 'out' && 'text-ink', l.dir === 'settle' && 'text-slate')}>
                      {l.dir === 'in' ? '+' : l.dir === 'out' ? '−' : ''}{money(l.amount)}
                    </span>
                  </>
                )
                return to ? (
                  <button key={i} type="button" onClick={() => nav(to)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60">
                    {inner}
                  </button>
                ) : (
                  <div key={i} className="flex items-center gap-3 px-4 py-3">{inner}</div>
                )
              })}
            </Panel>
          )}
        </Section>
      </div>
    </Page>
  )
}

function Action({ kind, title, hint, help, onClick }: { kind: TxnKind; title: string; hint: ReactNode; help: string; onClick: () => void }) {
  const K = kinds[kind]
  return (
    <button type="button" data-help={help} onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60 active:bg-sunk">
      <IconBadge tone={K.dir === 'in' ? 'in' : K.dir === 'out' ? 'out' : 'neutral'}><K.icon /></IconBadge>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-slate">{hint}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
    </button>
  )
}
