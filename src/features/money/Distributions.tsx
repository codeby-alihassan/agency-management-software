import { Link, useNavigate } from 'react-router'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import { day } from '@/lib/dates'
import type { Distribution, MoneyOverview } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { AvatarStack, Chip, Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { MoneyNav } from './shared'

export const distStatus = {
  pending: { label: 'Waiting for approval', tone: 'warn' },
  confirmed: { label: 'Confirmed', tone: 'in' },
  void: { label: 'Voided', tone: 'neutral' },
} as const

export function distName(d: Distribution) {
  if (d.title) return d.title
  if (d.scope === 'project') return `${d.project_name ?? 'Project'} profit`
  if (d.scope === 'period' && d.period_from) return `Profit ${day(d.period_from)} to ${day(d.period_to)}`
  return `Profit split #${d.number}`
}

export default function Distributions() {
  const { can } = useCompany()
  const nav = useNavigate()
  const list = useApi<Distribution[]>('list_distributions', {})
  const ov = useApi<MoneyOverview>('money_overview', {})
  const pool = ov.data?.pool.net ?? 0

  return (
    <Page>
      <PageHeader title="Profit splits" actions={can('finance.distribute') && <Button variant="primary" onClick={() => nav('/money/distributions/new')}>Split profit</Button>} />
      <MoneyNav />
      {ov.data && (
        <Panel className="mb-6 flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <p className="text-sm text-slate">Not split yet</p>
            <p className={cn('num text-2xl font-semibold', pool < 0 && 'text-khata')}>{money(pool)}</p>
          </div>
          <p className="max-w-sm text-sm text-slate">Sales minus expenses since the last split. Nothing is split until you do it here.</p>
        </Panel>
      )}
      {!list.data ? <RowsSkeleton /> : list.data.length === 0 ? (
        <Empty title="No profit splits yet">When you split profit, each owner's share and the reserve are recorded here. Entries included in a split are locked so the numbers can't change underneath.</Empty>
      ) : (
        <Panel className="ledger overflow-hidden">
          {list.data.map((d) => (
            <Link key={d.id} to={`/money/distributions/${d.id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-sunk/60">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={cn('truncate font-medium', d.status === 'void' && 'text-slate line-through')}>{distName(d)}</span>
                  {d.status !== 'confirmed' && <Chip tone={distStatus[d.status].tone}>{distStatus[d.status].label}</Chip>}
                </div>
                <p className="mt-0.5 text-sm text-slate">#{d.number} · {day(d.confirmed_at ?? d.created_at)} · {d.item_count} entries{d.reserve_amount ? ` · ${money(d.reserve_amount)} to reserve` : ''}</p>
              </div>
              <AvatarStack people={d.shares.map((s) => ({ name: s.name, color: s.color }))} />
              <span className="num w-28 text-right font-medium">{money(d.net)}</span>
            </Link>
          ))}
        </Panel>
      )}
    </Page>
  )
}
