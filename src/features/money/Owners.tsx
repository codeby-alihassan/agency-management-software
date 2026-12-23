import { Link } from 'react-router'
import { Info } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import type { MoneyOverview } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Amount, Avatar, Empty, Panel, RowsSkeleton, Skeleton } from '@/components/ui/bits'
import { Row } from '@/components/ui/row'
import { LoadError, sharePct } from './shared'

/** The owners, their share of profit, and what the company owes each of them. */
export default function Owners() {
  const { can } = useCompany()
  const ov = useApi<MoneyOverview>('money_overview', {})
  const o = ov.data
  const owners = o?.owners ?? []
  const owed = owners.reduce((s, x) => s + x.payable, 0)
  const advances = owners.reduce((s, x) => s + x.advance, 0)

  if (!o && ov.isError) {
    return (
      <Page>
        <PageHeader title="Owners" />
        <LoadError error={ov.error} onRetry={() => ov.refetch()} />
      </Page>
    )
  }

  return (
    <Page>
      <PageHeader title="Owners" />

      <div className="flex flex-col gap-6">
        <Panel className="ledger overflow-hidden">
          <div data-help="money.owners.owed" className="flex items-center justify-between gap-4 px-4 py-3.5">
            <span className="min-w-0">
              <span className="block font-medium">Owed to owners</span>
              <span className="block text-sm text-faint">Profit already split, not paid out yet</span>
            </span>
            {o ? <span className="num shrink-0 text-xl font-semibold">{money(owed)}</span> : <Skeleton className="h-6 w-24" />}
          </div>
          {advances > 0 && (
            <div data-help="money.owners.advances" className="flex items-center justify-between gap-4 px-4 py-3.5">
              <span className="min-w-0">
                <span className="block font-medium">Advances taken</span>
                <span className="block text-sm text-faint">Taken back from their next shares</span>
              </span>
              <span className="num shrink-0 font-medium">{money(advances)}</span>
            </div>
          )}
        </Panel>

        {!o ? <RowsSkeleton rows={3} /> : owners.length === 0 ? (
          <Empty title="No owners set up yet"
            action={can('people.manage') && <Link to="/settings/owners" className="text-sm font-medium text-indigo">Add owners</Link>}>
            Add the company's owners and their profit percentages. Profit splits and payouts use them.
          </Empty>
        ) : (
          <Panel className="ledger overflow-hidden">
            {owners.map((ow) => (
              <Row
                key={ow.id}
                to={`/money/owners/${ow.id}`}
                lead={<Avatar name={ow.name} color={ow.color} size={36} />}
                title={ow.name}
                meta={[
                  ow.status !== 'active' && 'Former owner',
                  ow.profit_pct != null && `${sharePct(ow.profit_pct)} of profit`,
                  ow.advance > 0 && `advance ${money(ow.advance)}`,
                ].filter(Boolean).join(' · ') || 'No balance'}
                trail={ow.payable > 0 ? <Amount value={ow.payable} tone="plain" /> : <span className="text-sm text-faint">Nothing owed</span>}
                sub={ow.payable > 0 ? 'owed' : undefined}
                chevron
              />
            ))}
          </Panel>
        )}

        <div className="flex flex-col gap-2 px-1">
          <p className="flex gap-2 text-sm text-slate">
            <Info className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden />
            {can('finance.distribute')
              ? <span>To pay an owner, open their name and tap <span className="font-medium text-ink">Pay</span>. It is saved as an owner payout and comes off what they're owed.</span>
              : <span>Owners are paid from their own page, by someone who is allowed to split profit.</span>}
          </p>
          {can('people.manage') && (
            <Link to="/settings/owners" data-help="money.owners.shares" className="self-start pl-6 text-sm font-medium text-indigo">Change owners and profit shares</Link>
          )}
        </div>
      </div>
    </Page>
  )
}
