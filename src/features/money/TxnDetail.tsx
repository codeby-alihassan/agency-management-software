import { Link } from 'react-router'
import { Copy, Lock, Pencil, Ban } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import { dateTime, dayLong } from '@/lib/dates'
import type { Txn } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Kv, Skeleton } from '@/components/ui/bits'
import { Dot } from '@/components/ui/row'
import { useConfirm } from '@/components/ui/confirm'
import { Attachments } from '@/components/shared/Attachments'
import { cn } from '@/lib/cn'
import { quick } from '@/app/quick'
import { kinds, LoadError, txnTitle } from './shared'

const ledgerName = (key: string) => {
  const [k] = key.split(':')
  return ({
    money: 'Account', income: 'Income', expense: 'Expense', loan_payable: 'Loan owed', credit_receivable: 'Credit to collect',
    owner_capital: 'Owner capital', owner_advance: 'Owner advance', owner_payable: 'Owed to owner', reserve: 'Reserve', retained: 'Profit pool', opening: 'Opening balance',
  } as Record<string, string>)[k] ?? k
}

export function TxnDetail({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { can } = useCompany()
  const confirm = useConfirm()
  const q = useApi<Txn>('get_transaction', id ? { id } : null)
  const voidTxn = useAction('void_transaction', { success: 'Entry voided' })
  const t = q.data
  const k = t ? kinds[t.kind] : null
  const canEdit = can('finance.edit') && (t?.kind !== 'payout' || can('finance.distribute'))
  const locked = !!t?.settled_in

  async function doVoid() {
    if (!t) return
    const reason = await confirm({
      title: 'Void this entry?',
      body: 'Voided entries stay in history with a line through them and stop counting in balances. This can\'t be undone, but you can add the entry again.',
      reason: 'Why are you voiding it?',
      confirm: 'Void entry',
      danger: true,
    })
    if (reason) voidTxn.mutate({ id: t.id, reason })
  }

  return (
    <Sheet
      open={!!id}
      onOpenChange={(v) => !v && onClose()}
      title={t ? txnTitle(t) : 'Entry'}
      description={t ? `${k?.label} #${t.number}` : undefined}
      footer={t && canEdit && t.status === 'posted' ? (
        <div className="flex flex-wrap gap-2">
          {!locked && <Button icon={<Pencil className="size-4" />} data-help="money.txn.edit" onClick={() => { onClose(); quick.open({ type: 'txn', edit: t }) }}>Edit</Button>}
          <Button variant="quiet" icon={<Copy className="size-4" />} data-help="money.txn.repeat" onClick={() => {
            onClose()
            const { id: _i, number: _n, version: _v, status: _s, settled_in: _x, ...rest } = t
            void _i; void _n; void _v; void _s; void _x
            quick.open({ type: 'txn', kind: t.kind, preset: { ...rest, txn_date: undefined } })
          }}>Repeat</Button>
          {!locked && <Button variant="quiet" className="ml-auto text-khata" icon={<Ban className="size-4" />} loading={voidTxn.isPending} data-help="money.txn.void" onClick={doVoid}>Void</Button>}
        </div>
      ) : undefined}
    >
      {!t ? (q.isError ? <LoadError error={q.error} onRetry={() => q.refetch()} /> : <Skeleton className="h-60" />) : (
        <div className="flex flex-col gap-5">
          <div>
            <p className={cn('num text-4xl font-semibold tracking-tight', t.status === 'void' && 'line-through opacity-50', k?.dir === 'in' && 'text-rupee', k?.dir === 'out' && 'text-khata')}>
              {k?.dir === 'in' ? '+' : k?.dir === 'out' ? '−' : ''}{money(t.base_amount)}
            </p>
            {Number(t.fx_rate) !== 1 && <p className="mt-1 text-sm text-slate">{money(t.amount, { currency: t.currency })} at {t.fx_rate}</p>}
            {t.status === 'void' && (
              <p className="mt-3 rounded-lg bg-khata-soft px-3 py-2 text-sm text-khata">Voided{t.void_reason ? `: ${t.void_reason}` : ''}</p>
            )}
            {locked && (
              <div data-help="money.locked" className="mt-3 flex items-start gap-2.5 rounded-lg bg-indigo-soft px-3 py-2.5 text-sm">
                <Lock className="mt-0.5 size-4 shrink-0 text-indigo" aria-hidden />
                <p className="text-slate">
                  <span className="font-medium text-ink">In profit split #{t.settled_number}.</span> It was counted when profit was split, so it can't be changed. To fix it, void <Link className="text-indigo underline" to={`/money/distributions/${t.settled_in}`}>split #{t.settled_number}</Link> first.
                </p>
              </div>
            )}
          </div>

          <div className="ledger rounded-xl bg-sheet px-4">
            <Kv k="Date" v={dayLong(t.txn_date)} />
            {t.category_name && <Kv k="Category" v={<span className="inline-flex items-center gap-2">{t.category_color && <Dot color={t.category_color} />}{t.category_name}</span>} />}
            {t.account_name && <Kv k={t.kind === 'transfer' ? 'From' : k?.dir === 'in' ? 'Into' : 'From'} v={t.account_name} />}
            {t.to_account_name && <Kv k="To" v={t.to_account_name} />}
            {t.owner_name && <Kv k="Owner" v={<Link className="text-indigo" to={`/money/owners/${t.owner_id}`}>{t.owner_name}</Link>} />}
            {t.loan_party && <Kv k={t.kind === 'loan_in' || t.kind === 'loan_repay' ? 'Lender' : 'Borrower'} v={<Link className="text-indigo" to={`/money/loans/${t.loan_id}`}>{t.loan_party}</Link>} />}
            {t.project_name && <Kv k="Project" v={<Link className="text-indigo" to={`/projects/${t.project_id}`}>{t.project_name}</Link>} />}
            {t.milestone_title && <Kv k="Milestone" v={t.milestone_title} />}
            {t.client_name && <Kv k="Client" v={<Link className="text-indigo" to={`/projects/clients/${t.client_id}`}>{t.client_name}</Link>} />}
            {t.product_name && <Kv k="Product" v={t.product_name} />}
            {t.reference && <Kv k="Reference" v={t.reference} />}
          </div>
          {t.notes && <p className="whitespace-pre-wrap rounded-xl bg-sheet px-4 py-3">{t.notes}</p>}

          <Attachments entityType="transactions" entityId={t.id} canEdit={canEdit && t.status === 'posted'} title="Receipts and files" />

          <details className="group rounded-xl bg-sheet px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium text-slate" data-help="money.txn.books">How this changes the books</summary>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {(t.journal ?? []).map((j, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="text-slate">{ledgerName(j.key)}</span>
                  <span className="num">{money(j.amount, { sign: true })}</span>
                </li>
              ))}
            </ul>
          </details>

          <div>
            <h3 className="mb-2 text-sm font-medium text-slate">History</h3>
            <ol className="flex flex-col gap-2 text-sm">
              {(t.history ?? []).map((h, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-faint" />
                  <span>
                    <span className="font-medium">{h.actor_name ?? 'Someone'}</span>{' '}
                    {h.action === 'create' ? 'added it' : h.action === 'delete' ? 'deleted it' : h.action === 'void' ? 'voided it' : h.action === 'restore' ? 'restored it' : changeText(h.before, h.after)}
                    <span className="block text-xs text-faint">{dateTime(h.at)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </Sheet>
  )
}

function changeText(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  if (!before || !after) return 'changed it'
  if (before.status !== after.status && after.status === 'void') return 'voided it'
  if (before.settled_in !== after.settled_in) return after.settled_in ? 'included it in a profit split' : 'released it from a split'
  const labels: Record<string, string> = { amount: 'amount', base_amount: 'amount', txn_date: 'date', account_id: 'account', category_id: 'category', title: 'description', notes: 'note', project_id: 'project', reference: 'reference' }
  const changed = [...new Set(Object.keys(labels).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map((k) => labels[k]))]
  if (changed.includes('amount')) return `changed the amount from ${money(Number(before.base_amount))} to ${money(Number(after.base_amount))}${changed.length > 1 ? ` and the ${changed.filter((c) => c !== 'amount').join(', ')}` : ''}`
  return changed.length ? `changed the ${changed.join(', ')}` : 'edited it'
}
