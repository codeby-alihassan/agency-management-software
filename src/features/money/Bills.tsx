import { useState } from 'react'
import { Check, Pencil, Plus, SkipForward } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDesktop } from '@/lib/hooks'
import { money } from '@/lib/money'
import { dueLabel, today } from '@/lib/dates'
import type { Bill } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Chip, Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { Menu } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { AmountInput } from '@/components/ui/amount-input'
import { Input, Select } from '@/components/ui/field'
import { quick } from '@/app/quick'
import { LoadError, useParamChoice } from './shared'

const repeatLabel: Record<Bill['repeat'], string> = { none: 'Once', weekly: 'Every week', monthly: 'Every month', quarterly: 'Every 3 months', yearly: 'Every year' }
const statuses = ['open', 'done'] as const

/** Payments that come round: upcoming (the default) or done (?status=done). */
export default function Bills() {
  const { can } = useCompany()
  const desktop = useDesktop()
  const status = useParamChoice('status', statuses, 'open')
  const open = status === 'open'
  const list = useApi<Bill[]>('list_bills', { status })
  const skip = useAction('skip_bill', { success: 'Moved to the next date' })
  const [paying, setPaying] = useState<Bill | null>(null)
  const edit = can('finance.edit')
  const add = () => quick.open({ type: 'bill' })

  return (
    <Page>
      <PageHeader
        title="Bills and reminders"
        sub="Rent, salaries, subscriptions. Nothing is paid automatically: you confirm each one."
        actions={edit && (desktop ? (
          <Button variant="primary" icon={<Plus className="size-4" />} data-help="money.bill.new" onClick={add}>New bill</Button>
        ) : (
          <IconButton label="New bill" data-help="money.bill.new" onClick={add}><Plus className="size-[22px]" /></IconButton>
        ))}
      />
      {!list.data ? (
        list.isError ? <LoadError error={list.error} onRetry={() => list.refetch()} /> : <RowsSkeleton />
      ) : list.data.length === 0 ? (
        <Empty
          title={open ? 'No bills set up' : 'No finished bills'}
          action={open && edit && <Button variant="primary" icon={<Plus className="size-4" />} onClick={add}>Add a bill</Button>}
        >
          {open
            ? 'Add the payments that come round regularly and you’ll be reminded before they’re due.'
            : 'One-time bills move here once their payment is recorded.'}
        </Empty>
      ) : (
        <Panel className="ledger overflow-hidden">
          {list.data.map((b) => {
            const actionable = edit && b.status === 'open'
            const urgent = b.state === 'overdue' || b.state === 'due_soon'
            return (
              <div key={b.id} className="flex items-start gap-2 py-3 pr-2 pl-4">
                <div className="min-w-0 flex-1 py-0.5">
                  <p className="flex min-w-0 items-center gap-2 font-medium">
                    <span className="truncate">{b.title}</span>
                    {b.state === 'overdue' && <Chip tone="out">Overdue</Chip>}
                    {b.state === 'due_soon' && <Chip tone="warn">Due soon</Chip>}
                  </p>
                  <p className="text-sm text-slate">
                    {[b.status === 'open' ? dueLabel(b.due_date) : 'Done', repeatLabel[b.repeat], b.category_name, b.account_name].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2 py-0.5">
                  <span className="num font-medium">{money(b.amount)}</span>
                  {actionable && (
                    <Button size="sm" variant={urgent ? 'primary' : 'secondary'} icon={<Check className="size-4" />}
                      data-help="money.bill.paid" onClick={() => setPaying(b)}>
                      Paid
                    </Button>
                  )}
                </div>
                {actionable && (
                  <Menu
                    label={`More for ${b.title}`}
                    items={[
                      { label: 'Edit', icon: <Pencil className="size-4" />, onSelect: () => quick.open({ type: 'bill', edit: b }) },
                      { label: 'Skip this time', icon: <SkipForward className="size-4" />, hidden: b.repeat === 'none', disabled: skip.isPending, onSelect: () => skip.mutate({ id: b.id }) },
                    ]}
                  />
                )}
              </div>
            )
          })}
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
  const [account, setAccount] = useState(bill.account_id ?? accounts.find((a) => !a.is_archived)?.id ?? '')
  const record = useAction('record_bill', { success: 'Recorded as an expense', onSuccess: onClose })
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={`Pay ${bill.title}`} description="Saved as an expense. Repeating bills move to their next date."
      footer={
        <Button variant="primary" size="lg" block loading={record.isPending} data-help="money.bill.record"
          onClick={() => record.mutate({ id: bill.id, amount, txn_date: date, account_id: account })}>
          Record payment
        </Button>
      }>
      <div className="flex flex-col gap-4">
        <AmountInput value={amount} onChange={setAmount} tone="out" autoFocus />
        <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Select label="Paid from" value={account} onChange={(e) => setAccount(e.target.value)}>
          {accounts.filter((a) => !a.is_archived || a.id === account).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
        <p className="text-sm text-slate">Due {dueLabel(bill.due_date)}.</p>
      </div>
    </Sheet>
  )
}
