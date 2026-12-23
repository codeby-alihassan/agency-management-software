import { useState } from 'react'
import { useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import type { Loan } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { Switch } from '@/components/ui/bits'

/** Edits a loan's details. Money moves through loan entries, not here. */
export default function LoanSheet({ open, onClose, edit, direction }: { open: boolean; onClose: () => void; edit?: Loan; direction?: 'borrowed' | 'lent' }) {
  const { owners } = useCompany()
  const [f, setF] = useState({
    party_name: edit?.party_name ?? '', owner_id: edit?.owner_id ?? '', phone: edit?.phone ?? '',
    start_date: edit?.start_date ?? '', due_date: edit?.due_date ?? '', notes: edit?.notes ?? '', status: edit?.status ?? 'open',
  })
  const save = useAction<Loan>('save_loan', { success: 'Saved', onSuccess: onClose })
  const dir = edit?.direction ?? direction ?? 'borrowed'
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={edit ? 'Loan details' : dir === 'borrowed' ? 'New lender' : 'New borrower'}
      footer={<Button variant="primary" size="lg" block loading={save.isPending} onClick={() => save.mutate({
        ...(edit ? { id: edit.id, version: edit.version } : { direction: dir }),
        ...f, owner_id: f.owner_id || null, start_date: f.start_date || null, due_date: f.due_date || null,
      })}>Save</Button>}>
      <div className="flex flex-col gap-4">
        <Input label={dir === 'borrowed' ? 'Lender' : 'Borrower'} value={f.party_name} onChange={(e) => setF({ ...f, party_name: e.target.value })} autoFocus={!edit} />
        <Select label="Is this one of the owners?" value={f.owner_id} onChange={(e) => setF({ ...f, owner_id: e.target.value, party_name: f.party_name || owners.find((o) => o.id === e.target.value)?.name || '' })} placeholder="No, someone else">
          {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
        <Input label="Phone" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <Input label="Started" type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} />
        <Input label="Due back" type="date" value={f.due_date} min={f.start_date || undefined} onChange={(e) => setF({ ...f, due_date: e.target.value })}
          hint="Leave it empty if there is no fixed date" />
        <Textarea label="Notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Terms, profit share, anything agreed" />
        {edit && (
          <div data-help="money.loan.settled">
            <Switch label="Settled" hint="Hide it from open loans. Balances still come from the entries." checked={f.status === 'closed'} onChange={(v) => setF({ ...f, status: v ? 'closed' : 'open' })} />
          </div>
        )}
      </div>
    </Sheet>
  )
}
