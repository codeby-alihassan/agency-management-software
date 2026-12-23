import { Link, useNavigate, useParams } from 'react-router'
import { Check, Clock } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money, pct } from '@/lib/money'
import { dateTime, day } from '@/lib/dates'
import type { Distribution } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Avatar, Chip, Kv, Panel, Section, Skeleton } from '@/components/ui/bits'
import { Menu } from '@/components/ui/menu'
import { useConfirm } from '@/components/ui/confirm'
import { quick } from '@/app/quick'
import { LoadError, TxnRow } from './shared'
import { distName, distStatus } from './Distributions'

export default function DistributionDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { can, me } = useCompany()
  const confirm = useConfirm()
  const q = useApi<Distribution>('get_distribution', { id })
  const approve = useAction('approve_distribution', { success: (r: Distribution) => (r.status === 'confirmed' ? 'Approved. The split is now confirmed.' : 'Approved') })
  const voidD = useAction('void_distribution', { success: 'Split voided. Its entries are unlocked.' })
  const d = q.data
  if (!d) {
    return (
      <Page width="narrow">
        <PageHeader back="/money/distributions" title="Profit split" />
        {q.isError ? <LoadError error={q.error} onRetry={() => q.refetch()} /> : <Skeleton className="h-96 rounded-2xl" />}
      </Page>
    )
  }
  const st = distStatus[d.status]
  const mine = d.needed_approvals.find((a) => a.member_id === me.id)
  const hasPayouts = (d.payouts ?? []).some((p) => p.status === 'posted')

  return (
    <Page width="narrow">
      <PageHeader
        back="/money/distributions"
        title={distName(d)}
        sub={<span className="flex flex-wrap items-center gap-2">#{d.number} <Chip tone={st.tone}>{st.label}</Chip> {d.created_by_name && <span>by {d.created_by_name}, {dateTime(d.created_at)}</span>}</span>}
        actions={can('finance.distribute') && d.status !== 'void' && (
          <Menu items={[{
            label: 'Void this split', danger: true, onSelect: async () => {
              if (hasPayouts) { await confirm({ title: 'Void the payouts first', body: 'Money has already been paid out from this split. Void those payouts, then void the split.', confirm: 'OK' }); return }
              const reason = await confirm({ title: 'Void this split?', body: 'The owners’ shares and the reserve go back to "not split yet", and the entries are unlocked for editing.', reason: 'Why?', confirm: 'Void split', danger: true })
              if (reason) voidD.mutate({ id: d.id, reason })
            },
          }]} />
        )}
      />

      <div className="flex flex-col gap-6">
        {d.status === 'pending' && (
          <Panel className="p-5">
            <h2 className="font-semibold">Approvals</h2>
            <p className="mt-1 text-sm text-slate">Takes effect once every owner approves.</p>
            <ul className="mt-3 flex flex-col gap-2">
              {d.needed_approvals.map((a) => (
                <li key={a.member_id} className="flex items-center gap-2">
                  {a.approved ? <Check className="size-4 text-rupee" /> : <Clock className="size-4 text-saffron" />}
                  <span>{a.name}</span>
                  <span className="text-sm text-slate">{a.approved ? 'approved' : 'waiting'}</span>
                </li>
              ))}
            </ul>
            {mine && !mine.approved && (
              <Button className="mt-4" variant="primary" loading={approve.isPending} data-help="money.split.approve" onClick={() => approve.mutate({ id: d.id })}>Approve this split</Button>
            )}
          </Panel>
        )}
        {d.status === 'void' && d.void_reason && <p className="rounded-xl bg-sunk px-4 py-3 text-sm">Voided: {d.void_reason}</p>}

        <Panel className="px-5 py-3">
          <Kv k="Sales" v={<span className="num">{money(d.income)}</span>} />
          <Kv k="Expenses" v={<span className="num">−{money(d.expenses)}</span>} />
          {d.adjustments !== 0 && <Kv k="Reserve moves" v={<span className="num">{money(d.adjustments, { sign: true })}</span>} />}
          <Kv k={<span className="font-semibold text-ink">Profit</span>} v={<span className="num font-semibold">{money(d.net)}</span>} className="border-t border-rule" />
          <div data-help="money.split.kept"><Kv k="Kept in reserve" v={<span className="num">{money(d.reserve_amount)}</span>} /></div>
          <div data-help="money.split.shared"><Kv k="Shared between owners" v={<span className="num">{money(d.distributable)}</span>} /></div>
        </Panel>

        <Section title="Owners">
          <Panel className="ledger overflow-hidden">
            {d.shares.map((s) => {
              const remaining = s.payable - s.paid
              return (
                <div key={s.owner_id} className="flex items-center gap-3 px-4 py-3.5">
                  <Avatar name={s.name} color={s.color} size={36} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/money/owners/${s.owner_id}`} className="font-medium hover:underline">{s.name}</Link>
                    <p className="text-sm text-slate">
                      {pct(s.pct, 2)} · share {money(s.share)}{s.advance_deducted ? ` − advance ${money(s.advance_deducted)}` : ''}
                      {d.status === 'confirmed' && (s.paid ? ` · paid ${money(s.paid)}` : ' · not paid yet')}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end text-right">
                    <p className="num font-medium">{money(s.payable)}</p>
                    {d.status === 'confirmed' && remaining > 0 && can('finance.distribute') && (
                      <Button size="sm" variant="primary" className="mt-1" data-help="money.split.pay" onClick={() => quick.open({ type: 'txn', kind: 'payout', preset: { owner_id: s.owner_id, amount: remaining, distribution_ref: d.id, title: `Payout from ${distName(d)}` } })}>Pay</Button>
                    )}
                    {d.status === 'confirmed' && remaining <= 0 && <Chip tone="in" className="mt-1">Paid</Chip>}
                  </div>
                </div>
              )
            })}
          </Panel>
        </Section>

        {!!d.payouts?.length && (
          <Section title="Payouts">
            <Panel className="ledger overflow-hidden">
              {d.payouts.map((t) => <TxnRow key={t.id} t={t} onClick={() => nav(`/money/history?txn=${t.id}`)} />)}
            </Panel>
          </Section>
        )}

        <Section title={`Included entries (${d.items?.length ?? d.item_count})`} sub={d.scope === 'period' ? `${day(d.period_from)} to ${day(d.period_to)}` : d.project_name ?? undefined}>
          <Panel className="ledger overflow-hidden">
            {(d.items ?? []).map((t) => <TxnRow key={t.id} t={t} onClick={() => nav(`/money/history?txn=${t.id}`)} />)}
          </Panel>
        </Section>
        {d.notes && <p className="whitespace-pre-wrap text-slate">{d.notes}</p>}
      </div>
    </Page>
  )
}
