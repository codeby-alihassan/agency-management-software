import { useSearchParams } from 'react-router'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, HandCoins, Landmark, PiggyBank, Receipt, UserMinus, UserPlus, Undo2, Vault, Wallet, Lock } from 'lucide-react'
import type { Account, TxnKind, Txn } from '@/lib/types'
import { day } from '@/lib/dates'
import { money } from '@/lib/money'
import { Amount, Empty } from '@/components/ui/bits'
import { Button } from '@/components/ui/button'
import { IconBadge, Row } from '@/components/ui/row'

export type Dir = 'in' | 'out' | 'move'

export const kinds: Record<TxnKind, { label: string; short: string; dir: Dir; icon: typeof Wallet; help: string }> = {
  income: { label: 'Sale or income', short: 'Sale', dir: 'in', icon: ArrowDownLeft, help: 'Money a client or customer paid you' },
  expense: { label: 'Expense', short: 'Expense', dir: 'out', icon: ArrowUpRight, help: 'Salaries, rent, tools, ads, anything the business pays for' },
  loan_in: { label: 'Borrowed money', short: 'Borrowed', dir: 'in', icon: Landmark, help: 'A loan the company took. You will pay it back.' },
  loan_repay: { label: 'Loan repayment', short: 'Repaid loan', dir: 'out', icon: Undo2, help: 'Paying back money the company borrowed' },
  credit_out: { label: 'Credit given', short: 'Lent', dir: 'out', icon: HandCoins, help: 'Money the company lent to someone' },
  credit_back: { label: 'Credit returned', short: 'Credit back', dir: 'in', icon: Banknote, help: 'Someone paying back money the company lent them' },
  owner_invest: { label: 'Owner investment', short: 'Invested', dir: 'in', icon: UserPlus, help: 'An owner putting their own money into the company' },
  owner_advance: { label: 'Owner advance', short: 'Advance', dir: 'out', icon: UserMinus, help: "An owner takes money before profit is split. It's deducted from their next share." },
  capital_return: { label: 'Capital returned', short: 'Capital back', dir: 'out', icon: Undo2, help: 'Returning money an owner invested' },
  payout: { label: 'Owner payout', short: 'Payout', dir: 'out', icon: Wallet, help: "Paying an owner the profit share they're owed" },
  transfer: { label: 'Transfer', short: 'Transfer', dir: 'move', icon: ArrowLeftRight, help: 'Moving money between your own accounts. Not income or expense.' },
  reserve_add: { label: 'Add to reserve', short: 'To reserve', dir: 'move', icon: PiggyBank, help: 'Set aside undistributed profit in the business reserve' },
  reserve_release: { label: 'Release from reserve', short: 'From reserve', dir: 'move', icon: Vault, help: 'Make reserve money available to distribute again' },
  opening: { label: 'Opening balance', short: 'Opening', dir: 'in', icon: Receipt, help: 'Money that was in the account when you started' },
}

/** The kinds a person can choose when adding an entry, in the order the form shows them. */
export const kindGroups: { title: string; kinds: TxnKind[] }[] = [
  { title: 'Money in', kinds: ['income', 'loan_in', 'credit_back', 'owner_invest'] },
  { title: 'Money out', kinds: ['expense', 'payout', 'owner_advance', 'loan_repay', 'credit_out', 'capital_return'] },
  { title: 'Moves', kinds: ['transfer', 'reserve_add', 'reserve_release'] },
]

export const accountTypes: Record<Account['type'], string> = { cash: 'Cash', bank: 'Bank', wallet: 'Wallet', online: 'Online', other: 'Other' }

export function signed(t: Pick<Txn, 'kind' | 'base_amount'>) {
  const d = kinds[t.kind].dir
  return d === 'in' ? t.base_amount : d === 'out' ? -t.base_amount : t.base_amount
}

export function txnTitle(t: Txn) {
  if (t.title) return t.title
  if (t.kind === 'income' || t.kind === 'expense') return t.category_name ?? kinds[t.kind].label
  if (t.owner_name) return `${kinds[t.kind].short}: ${t.owner_name}`
  if (t.loan_party) return `${kinds[t.kind].short}: ${t.loan_party}`
  if (t.kind === 'transfer') return `${t.account_name} to ${t.to_account_name}`
  return kinds[t.kind].label
}

export function TxnRow({ t, onClick, showDate = true }: { t: Txn; onClick?: () => void; showDate?: boolean }) {
  const k = kinds[t.kind]
  const meta = [
    showDate && day(t.txn_date),
    t.kind === 'income' || t.kind === 'expense' ? (t.title ? t.category_name : null) : null,
    t.project_name ?? t.client_name,
    t.kind !== 'transfer' && t.kind !== 'reserve_add' && t.kind !== 'reserve_release' ? t.account_name : null,
  ].filter(Boolean)
  const tone = k.dir === 'in' ? 'in' : k.dir === 'out' ? 'out' : 'neutral'
  return (
    <Row
      onClick={onClick}
      lead={<IconBadge tone={t.status === 'void' ? 'neutral' : tone}><k.icon /></IconBadge>}
      title={
        <span className="flex items-center gap-1.5">
          <span className="truncate">{txnTitle(t)}</span>
          {t.settled_in && <Lock className="size-3 shrink-0 text-faint" aria-label="Distributed" />}
        </span>
      }
      meta={meta.join(' · ')}
      muted={t.status === 'void'}
      trail={
        <Amount
          value={k.dir === 'move' ? t.base_amount : signed(t)}
          tone={k.dir === 'move' || t.status === 'void' ? 'plain' : 'auto'}
          sign={k.dir === 'in'}
          strike={t.status === 'void'}
        />
      }
      sub={t.status === 'void' ? 'Voided' : Number(t.fx_rate) !== 1 ? money(t.amount, { currency: t.currency }) : undefined}
    />
  )
}

/**
 * A page filter kept in the address (?key=value), as the menu's sub-pages set it. Anything missing
 * or not allowed reads as the default.
 */
export function useParamChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const [params] = useSearchParams()
  const v = params.get(key)
  return v !== null && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

/** A date inside a sentence: "last entry today", "since 3 Dec". */
export function dayInline(v: string | null | undefined) {
  const s = day(v)
  return /^(Today|Yesterday|Tomorrow)$/.test(s) ? s.toLowerCase() : s
}

/** An owner's share without needless zeros: 50%, 33.33%, 12.5%. */
export function sharePct(n: number | null | undefined) {
  return n == null ? '—' : `${Number(Number(n).toFixed(2))}%`
}

/** Shown when a page's numbers could not be loaded (and nothing was saved from before). */
export function LoadError({ error, onRetry }: { error: { message: string } | null; onRetry: () => void }) {
  return (
    <Empty title="Couldn't load this page" action={<Button onClick={onRetry}>Try again</Button>}>
      {error?.message ?? 'Something went wrong.'}
    </Empty>
  )
}
