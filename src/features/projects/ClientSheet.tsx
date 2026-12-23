import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAction } from '@/lib/api'
import type { Client } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { Switch } from '@/components/ui/bits'

export const clientSources = ['Referral', 'Facebook', 'Instagram', 'LinkedIn', 'Fiverr', 'Upwork', 'Website', 'Walk-in', 'Old client', 'Other']

export default function ClientSheet({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Client }) {
  const nav = useNavigate()
  const [f, setF] = useState({
    name: edit?.name ?? '', company_name: edit?.company_name ?? '', phone: edit?.phone ?? '', email: edit?.email ?? '',
    city: edit?.city ?? '', country: edit?.country ?? 'Pakistan', source: edit?.source ?? '', notes: edit?.notes ?? '', status: edit?.status ?? 'active',
  })
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))
  const save = useAction<Client>('save_client', { success: edit ? 'Saved' : 'Client added', onSuccess: (c) => { onClose(); if (!edit) nav(`/projects/clients/${c.id}`) } })
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={edit ? 'Edit client' : 'New client'}
      footer={<Button variant="primary" size="lg" block loading={save.isPending} disabled={!f.name.trim()}
        onClick={() => save.mutate({ ...(edit ? { id: edit.id, version: edit.version } : {}), ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null])), status: f.status })}>
        {edit ? 'Save' : 'Add client'}</Button>}>
      <div className="flex flex-col gap-4">
        <Input label="Name" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Person you deal with" autoFocus={!edit} />
        <Input label="Business" value={f.company_name} onChange={(e) => set('company_name', e.target.value)} placeholder="e.g. Al-Madina Pharmacy" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Phone / WhatsApp" type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
          <Input label="Email" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="City" value={f.city} onChange={(e) => set('city', e.target.value)} />
          <Input label="Country" value={f.country} onChange={(e) => set('country', e.target.value)} />
        </div>
        <Select label="How they found us" value={f.source} onChange={(e) => set('source', e.target.value)} placeholder="Choose">
          {clientSources.map((s) => <option key={s}>{s}</option>)}
        </Select>
        <Textarea label="Notes" value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Preferences, how they like to pay, anything useful" />
        {edit && <Switch label="Inactive" hint="Hide from the client picker. Their history stays." checked={f.status === 'inactive'} onChange={(v) => set('status', v ? 'inactive' : 'active')} />}
      </div>
    </Sheet>
  )
}
