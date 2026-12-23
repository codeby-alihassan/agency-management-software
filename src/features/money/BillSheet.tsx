import { useState } from 'react'
import { useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { today } from '@/lib/dates'
import type { Bill } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { AmountInput } from '@/components/ui/amount-input'
import { useConfirm } from '@/components/ui/confirm'

export default function BillSheet({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Bill }) {
  const { accounts, categories } = useCompany()
  const confirm = useConfirm()
  const [f, setF] = useState({
    title: edit?.title ?? '', amount: edit?.amount ?? null as number | null, category_id: edit?.category_id ?? '', account_id: edit?.account_id ?? '',
    due_date: edit?.due_date ?? today(), repeat: edit?.repeat ?? 'monthly', remind_days: edit?.remind_days ?? 3, notes: edit?.notes ?? '',
  })
  const save = useAction<Bill>('save_bill', { success: 'Bill saved', onSuccess: onClose })
  const del = useAction('delete_record', { success: 'Bill removed', onSuccess: onClose })
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={edit ? 'Edit bill' : 'New bill'}
      footer={
        <div className="flex gap-2">
          {edit && <Button variant="quiet" className="text-khata" onClick={async () => { if (await confirm({ title: 'Remove this bill?', body: 'Past payments stay in history.', confirm: 'Remove', danger: true })) del.mutate({ type: 'bills', id: edit.id }) }}>Remove</Button>}
          <Button variant="primary" size="lg" className="flex-1" loading={save.isPending} onClick={() => save.mutate({
            ...(edit ? { id: edit.id, version: edit.version } : {}), ...f, category_id: f.category_id || null, account_id: f.account_id || null, notes: f.notes || null,
          })}>Save</Button>
        </div>
      }>
      <div className="flex flex-col gap-4">
        <Input label="What is it?" placeholder="e.g. Office rent" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus={!edit} />
        <AmountInput label="Usual amount" size="md" value={f.amount} onChange={(v) => setF({ ...f, amount: v })} hint="You can change it each time you pay" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Next due" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
          <Select label="Repeats" value={f.repeat} onChange={(e) => setF({ ...f, repeat: e.target.value as Bill['repeat'] })}>
            <option value="none">Once</option><option value="weekly">Every week</option><option value="monthly">Every month</option>
            <option value="quarterly">Every 3 months</option><option value="yearly">Every year</option>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Category" value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })} placeholder="Choose">
            {categories.filter((c) => c.kind === 'expense' && !c.is_archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select label="Usually paid from" value={f.account_id} onChange={(e) => setF({ ...f, account_id: e.target.value })} placeholder="Choose">
            {accounts.filter((a) => !a.is_archived).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </div>
        <Select label="Remind me" value={String(f.remind_days)} onChange={(e) => setF({ ...f, remind_days: Number(e.target.value) })}>
          {[0, 1, 3, 7, 14].map((d) => <option key={d} value={d}>{d === 0 ? 'On the day' : `${d} day${d > 1 ? 's' : ''} before`}</option>)}
        </Select>
        <Textarea label="Note" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </div>
    </Sheet>
  )
}
