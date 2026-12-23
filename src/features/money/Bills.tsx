import { useState } from 'react'
import { Check, Pencil, SkipForward } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money } from '@/lib/money'
import { dueLabel } from '@/lib/dates'
import type { Bill } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Chip, Empty, Panel, RowsSkeleton, Segmented } from '@/components/ui/bits'
import { Sheet } from '@/components/ui/sheet'
import { AmountInput } from '@/components/ui/amount-input'
import { Input, Select } from '@/components/ui/field'
import { today } from '@/lib/dates'
import { cn } from '@/lib/cn'
import { quick } from '@/app/quick'
import { MoneyNav } from './shared'

const repeatLabel: Record<Bill['repeat'], string> = { none: 'Once', weekly: 'Every week', monthly: 'Every month', quarterly: 'Every 3 months', yearly: 'Every year' }

export default function Bills() {
  const { can } = useCompany()
  const [status, setStatus] = useState<'open' | 'done'>('open')
  const list = useApi<Bill[]>('list_bills', { status })
  const skip = useAction('skip_bill', { success: 'Moved to the next date' })
  const [paying, setPaying] = useState<Bill | null>(null)

  return (
    <Page>
      <PageHeader title="Bills and reminders" sub="Rent, salaries, subscriptions. Nothing is paid automatically: you confirm each one."
        actions={can('finance.edit') && <Button variant="primary" onClick={() => quick.open({ type: 'bill' })}>New bill</Button>} />
      <MoneyNav />
      <Segmented className="mb-5" value={status} onChange={setStatus} options={[{ value: 'open', label: 'Upcoming' }, { value: 'done', label: 'Done' }]} />
      {!list.data ? <RowsSkeleton /> : list.data.length === 0 ? (
        <Empty title={status === 'open' ? 'No bills set up' : 'No finished bills'}>Add the payments that come round regularly and you'll be reminded before they're due.</Empty>
      ) : (
        <Panel className="ledger overflow-hidden">
          {list.data.map((b) => (
            <div key={b.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-medium">
                  <span className="truncate">{b.title}</span>
                  {b.state === 'overdue' && <Chip tone="out">Overdue</Chip>}
                  {b.state === 'due_soon' && <Chip tone="warn">Due soon</Chip>}
                </p>
                <p className="text-sm text-slate">{[b.status === 'open' ? dueLabel(b.due_date) : 'Done', repeatLabel[b.repeat], b.category_name, b.account_name].filter(Boolean).join(' · ')}</p>
              </div>
              <span className="num font-medium">{money(b.amount)}</span>
              {can('finance.edit') && b.status === 'open' && (
                <div className="flex items-center">
                  <IconButton label="Edit" size="sm" onClick={() => quick.open({ type: 'bill', edit: b })}><Pencil className="size-4" /></IconButton>
                  {b.repeat !== 'none' && <IconButton label="Skip this time" size="sm" onClick={() => skip.mutate({ id: b.id })}><SkipForward className="size-4" /></IconButton>}
                  <Button size="sm" variant={b.state === 'overdue' || b.state === 'due_soon' ? 'primary' : 'secondary'} icon={<Check className="size-4" />} onClick={() => setPaying(b)}>Paid</Button>
                </div>
              )}
            </div>
          ))}
        </Panel>
      )}
      {paying && <PayBill bill={paying} onClose={() => setPaying(null)} />}
    </Page>
  )
}

function PayBill({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const { accounts } = useCompany()
  const [amount, setAmount] = useState<number | null>(bill.amount)
  const [date, setDate] = useState(today())
  const [account, setAccount] = useState(bill.account_id ?? accounts[0]?.id ?? '')
  const record = useAction('record_bill', { success: 'Recorded as an expense', onSuccess: onClose })
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={`Pay ${bill.title}`} description="Saved as an expense. Repeating bills move to their next date."
      footer={<Button variant="primary" size="lg" block loading={record.isPending} onClick={() => record.mutate({ id: bill.id, amount, txn_date: date, account_id: account })}>Record payment</Button>}>
      <div className="flex flex-col gap-4">
        <AmountInput value={amount} onChange={setAmount} tone="out" autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Select label="Paid from" value={account} onChange={(e) => setAccount(e.target.value)}>
            {accounts.filter((a) => !a.is_archived).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </div>
        <p className={cn('text-sm text-slate')}>Due {dueLabel(bill.due_date)}.</p>
      </div>
    </Sheet>
  )
}
