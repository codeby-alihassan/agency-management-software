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
import { Chip, Panel, Section } from '@/components/ui/bits'
import { Sheet } from '@/components/ui/sheet'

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
  const list = [...accounts].sort((a, b) => Number(a.is_archived) - Number(b.is_archived) || a.sort - b.sort)

  return (
    <Section title="Money accounts" sub="Every place the company keeps money. Each entry says which account it came from or went to."
      action={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Add account</Button>}>
      <Panel className="ledger overflow-hidden">
        {list.map((a) => {
          const T = types[a.type] ?? types.other
          return (
            <button key={a.id} type="button" onClick={() => setEditing(a)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-sunk/60">
              <T.icon className="size-5 shrink-0 text-slate" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{a.name}</span>
                <span className="block truncate text-sm text-slate">{[T.label.toLowerCase() !== a.name.toLowerCase() && T.label, a.currency !== 'PKR' && a.currency].filter(Boolean).join(' · ')}</span>
              </span>
              {a.is_archived && <Chip>Hidden</Chip>}
              {bal.has(a.id) && <span className="num font-medium">{money(bal.get(a.id))}</span>}
            </button>
          )
        })}
      </Panel>
      {editing && <AccountSheet account={editing === 'new' ? undefined : editing} balance={editing !== 'new' ? bal.get(editing.id) : undefined} onClose={() => setEditing(null)} />}
    </Section>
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
    <Sheet open onOpenChange={(v) => !v && onClose()} title={account ? account.name : 'Add account'}
      footer={
        <div className="flex gap-2">
          {account && (
            <Button variant="quiet" size="lg" loading={save.isPending} onClick={() => save.mutate({ ...base(), is_archived: !account.is_archived })}>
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
            {(opening ?? 0) > 0 && <Input label="As of" type="date" value={openingDate} max={today()} onChange={(e) => setOpeningDate(e.target.value)} wrap="max-w-[14rem]" />}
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
