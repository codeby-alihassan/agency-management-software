import { useState } from 'react'
import { Banknote, Building, Globe, Plus, Smartphone, Wallet } from 'lucide-react'
import { useAction, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { today } from '@/lib/dates'
import { money } from '@/lib/money'
import type { Account } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { AmountInput } from '@/components/ui/amount-input'
import { Panel, Section } from '@/components/ui/bits'
import { IconBadge } from '@/components/ui/row'
import { Sheet } from '@/components/ui/sheet'
import { ActionRow } from './shared'

const types: Record<Account['type'], { label: string; icon: typeof Wallet }> = {
  cash: { label: 'Cash', icon: Banknote },
  bank: { label: 'Bank account', icon: Building },
  wallet: { label: 'Mobile wallet', icon: Smartphone },
  online: { label: 'Online (Payoneer, Wise…)', icon: Globe },
  other: { label: 'Other', icon: Wallet },
}

export default function Accounts() {
  const { accounts, can } = useCompany()
  const ov = useApi<{ accounts: Account[] }>('money_overview', {}, { enabled: can('finance.view') })
  const bal = new Map((ov.data?.accounts ?? []).map((a) => [a.id, a.balance ?? 0]))
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const sorted = [...accounts].sort((a, b) => a.sort - b.sort)
  const inUse = sorted.filter((a) => !a.is_archived)
  const hidden = sorted.filter((a) => a.is_archived)
  const row = (a: Account) => {
    const T = types[a.type] ?? types.other
    return (
      <button key={a.id} type="button" onClick={() => setEditing(a)} data-help="settings.accounts.account"
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60 active:bg-sunk">
        <IconBadge><T.icon /></IconBadge>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{a.name}</span>
          <span className="block truncate text-sm text-slate">{[T.label.toLowerCase() !== a.name.toLowerCase() && T.label, a.currency !== 'PKR' && a.currency].filter(Boolean).join(' · ')}</span>
        </span>
        {bal.has(a.id) && <span className="num shrink-0 font-medium">{money(bal.get(a.id))}</span>}
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <Panel className="ledger overflow-hidden">
        {inUse.map(row)}
        <ActionRow tone="add" icon={<Plus />} label="Add an account" hint="A bank, wallet, or cash you keep." help="settings.accounts.add" onClick={() => setEditing('new')} />
      </Panel>
      {hidden.length > 0 && (
        <Section title="Hidden accounts" sub="Their history stays, but they can’t be picked for new entries.">
          <Panel className="ledger overflow-hidden opacity-80">{hidden.map(row)}</Panel>
        </Section>
      )}
      {editing && <AccountSheet account={editing === 'new' ? undefined : editing} balance={editing !== 'new' ? bal.get(editing.id) : undefined} onClose={() => setEditing(null)} />}
    </div>
  )
}

function AccountSheet({ account, balance, onClose }: { account?: Account; balance?: number; onClose: () => void }) {
  const { company, accounts } = useCompany()
  const [f, setF] = useState({ name: account?.name ?? '', type: account?.type ?? 'bank', notes: (account as { notes?: string | null } | undefined)?.notes ?? '' })
  const [opening, setOpening] = useState<number | null>(null)
  const [openingDate, setOpeningDate] = useState(today())
  const save = useAction('save_account', { success: account ? 'Account saved' : 'Account added', onSuccess: onClose })
  const base = () => ({ ...(account ? { id: account.id, version: account.version } : {}), name: f.name.trim(), type: f.type, notes: f.notes.trim() || null })
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={account ? account.name : 'Add an account'}
      footer={
        <div className="flex gap-2">
          {account && (
            <Button variant="quiet" size="lg" loading={save.isPending} data-help={account.is_archived ? 'settings.accounts.show' : 'settings.accounts.hide'}
              onClick={() => save.mutate({ ...base(), is_archived: !account.is_archived })}>
              {account.is_archived ? 'Show again' : 'Hide'}
            </Button>
          )}
          <Button variant="primary" size="lg" block loading={save.isPending} disabled={!f.name.trim()}
            onClick={() => save.mutate(account ? base() : { ...base(), sort: Math.max(0, ...accounts.map((a) => a.sort)) + 1, currency: company.base_currency, opening_balance: opening ?? 0, opening_date: openingDate })}>
            {account ? 'Save account' : 'Add account'}
          </Button>
        </div>
      }>
      <div className="flex flex-col gap-4">
        <Input label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Meezan Bank, JazzCash, Office cash" autoFocus={!account} />
        <Select label="Kind" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as Account['type'] })}>
          {Object.entries(types).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
        </Select>
        {!account && (
          <>
            <AmountInput label="Money in it now" value={opening} onChange={setOpening} size="md" hint="Recorded as the opening balance. Leave empty if it starts at zero." />
            {(opening ?? 0) > 0 && <Input label="As of" type="date" value={openingDate} max={today()} onChange={(e) => setOpeningDate(e.target.value)} />}
          </>
        )}
        {account && balance != null && (
          <p className="text-sm text-slate">Balance now <span className="num font-medium text-ink">{money(balance)}</span>. To correct it, add an entry from Money. Balances only change through entries, so the history stays complete.</p>
        )}
        <Textarea label="Notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} placeholder="e.g. last 4 digits, who holds it" />
        {account?.is_archived === false && <p className="text-sm text-slate">Hiding an account keeps its history but removes it from the account pickers.</p>}
      </div>
    </Sheet>
  )
}
