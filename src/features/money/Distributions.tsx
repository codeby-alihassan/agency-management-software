import { Link, useNavigate } from 'react-router'
import { ChevronRight, Clock, Scale } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import { day } from '@/lib/dates'
import type { Distribution, MoneyOverview } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { AvatarStack, Chip, Empty, Panel, RowsSkeleton, Section, Skeleton } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { dayInline, LoadError } from './shared'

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
  const o = ov.data
  const pending = (list.data ?? []).filter((d) => d.status === 'pending')
  const past = (list.data ?? []).filter((d) => d.status !== 'pending')
  const waiting = o?.pending_distributions ?? pending.length

  const openPending = () => {
    if (pending.length === 1) nav(`/money/distributions/${pending[0].id}`)
    else document.getElementById('pending-splits')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <Page>
      <PageHeader title="Profit splits" />

      <div className="flex flex-col gap-7">
        <Panel className="overflow-hidden">
          <div className="p-5 md:p-6" data-help="money.pool">
            <p className="text-sm text-slate">Ready to split</p>
            {o ? (
              <>
                <p className={cn('num mt-1 text-4xl font-semibold tracking-tight', o.pool.net < 0 && 'text-khata')}>{money(o.pool.net)}</p>
                <p className="mt-2 text-sm text-slate">
                  {o.pool.count === 0
                    ? 'Nothing new since the last split.'
                    : `${o.pool.count} ${o.pool.count === 1 ? 'entry' : 'entries'} since ${dayInline(o.pool.oldest)}: ${money(o.pool.income)} in, ${money(o.pool.expenses)} out${o.pool.adjustments ? `, reserve moves ${money(o.pool.adjustments, { sign: true })}` : ''}.`}
                </p>
                <p className="mt-1 text-sm text-faint">Sales minus expenses since the last split. Nothing is split until you do it here.</p>
              </>
            ) : ov.isError ? (
              <p className="mt-1 text-sm text-khata">Couldn't load this number. <button type="button" className="underline" onClick={() => ov.refetch()}>Try again</button></p>
            ) : (
              <><Skeleton className="mt-2 h-10 w-44" /><Skeleton className="mt-3 h-4 w-64" /></>
            )}
            {can('finance.distribute') && (
              <Button className="mt-5" variant={!o || o.pool.net > 0 ? 'primary' : 'secondary'} icon={<Scale className="size-4" />} data-help="money.split"
                onClick={() => nav('/money/distributions/new')}>
                Split profit
              </Button>
            )}
          </div>
          {waiting > 0 && (
            <button type="button" onClick={openPending} data-help="money.split.pending"
              className="flex w-full items-center gap-3 border-t border-rule bg-saffron-soft/50 px-5 py-3.5 text-left transition-colors hover:bg-saffron-soft">
              <Clock className="size-[18px] shrink-0 text-saffron" />
              <span className="min-w-0 flex-1 font-medium">{waiting === 1 ? '1 split waiting for approval' : `${waiting} splits waiting for approval`}</span>
              <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
            </button>
          )}
        </Panel>

        {!list.data ? (list.isError ? <LoadError error={list.error} onRetry={() => list.refetch()} /> : <RowsSkeleton />) : list.data.length === 0 ? (
          <Empty title="No profit splits yet">
            When you split profit, each owner's share and the reserve are recorded here. Entries included in a split are locked so the numbers can't change underneath.
          </Empty>
        ) : (
          <>
            {pending.length > 0 && (
              <div id="pending-splits" className="scroll-mt-20">
                <Section title={<span data-help="money.split.pending">Waiting for approval</span>} sub="Each owner approves before these take effect.">
                  <Panel className="ledger overflow-hidden">{pending.map((d) => <SplitRow key={d.id} d={d} />)}</Panel>
                </Section>
              </div>
            )}
            {past.length > 0 && (
              <Section title={pending.length ? 'Earlier splits' : undefined}>
                <Panel className="ledger overflow-hidden">{past.map((d) => <SplitRow key={d.id} d={d} />)}</Panel>
              </Section>
            )}
          </>
        )}
      </div>
    </Page>
  )
}

function SplitRow({ d }: { d: Distribution }) {
  const voided = d.status === 'void'
  return (
    <Link to={`/money/distributions/${d.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-sunk/60 active:bg-sunk">
      <div className="min-w-0 flex-1">
        <p className={cn('truncate font-medium', voided && 'text-slate line-through decoration-faint')}>{distName(d)}</p>
        <p className="mt-0.5 truncate text-sm text-slate">
          #{d.number} · {day(d.confirmed_at ?? d.created_at)} · {d.item_count} {d.item_count === 1 ? 'entry' : 'entries'}{d.reserve_amount ? ` · ${money(d.reserve_amount)} to reserve` : ''}
        </p>
        {d.status !== 'confirmed' && <Chip tone={distStatus[d.status].tone} className="mt-1.5">{distStatus[d.status].label}</Chip>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span className={cn('num font-medium', voided && 'text-slate line-through decoration-faint')}>{money(d.net)}</span>
        {d.shares.length > 0 && <AvatarStack people={d.shares.map((s) => ({ name: s.name, color: s.color }))} size={20} />}
      </div>
      <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
    </Link>
  )
}
