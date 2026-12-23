import { useState } from 'react'
import { endOfMonth, endOfQuarter, endOfYear, format, startOfMonth, startOfQuarter, startOfYear } from 'date-fns'
import { useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { iso } from '@/lib/dates'
import type { Goal } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { AmountInput } from '@/components/ui/amount-input'
import { useConfirm } from '@/components/ui/confirm'
import { ChoiceList } from '@/components/ui/bits'
import { goalMetrics } from './shared'

type Period = 'month' | 'quarter' | 'year' | 'custom'

export default function GoalSheet({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Goal }) {
  const { members, can } = useCompany()
  const confirm = useConfirm()
  const now = new Date()
  const [f, setF] = useState({
    title: edit?.title ?? '',
    description: edit?.description ?? '',
    metric: edit?.metric ?? (can('finance.view') ? 'revenue' : 'manual') as Goal['metric'],
    target: edit?.target ?? null as number | null,
    unit: edit?.unit ?? '',
    start_date: edit?.start_date ?? iso(startOfMonth(now)),
    end_date: edit?.end_date ?? iso(endOfMonth(now)),
    owner_member_id: edit?.owner_member_id ?? '',
    status: edit?.status ?? 'active',
  })
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const save = useAction<Goal>('save_goal', { success: edit ? 'Saved' : 'Goal set', onSuccess: onClose })
  const del = useAction('delete_record', { success: 'Goal deleted', onSuccess: onClose })
  const money = goalMetrics[f.metric].money
  const periods: { value: Exclude<Period, 'custom'>; label: string; from: Date; to: Date }[] = [
    { value: 'month', label: 'This month', from: startOfMonth(now), to: endOfMonth(now) },
    { value: 'quarter', label: 'This quarter', from: startOfQuarter(now), to: endOfQuarter(now) },
    { value: 'year', label: 'This year', from: startOfYear(now), to: endOfYear(now) },
  ]
  const matched = periods.find((p) => f.start_date === iso(p.from) && f.end_date === iso(p.to))
  // "Other dates" stays picked once chosen, even if the dates happen to match a period
  const [custom, setCustom] = useState(false)
  const period: Period = custom || !matched ? 'custom' : matched.value
  function pickPeriod(v: Period) {
    if (v === 'custom') return setCustom(true)
    const p = periods.find((x) => x.value === v)!
    setCustom(false)
    setF((x) => ({ ...x, start_date: iso(p.from), end_date: iso(p.to) }))
  }
  const metrics = Object.entries(goalMetrics).filter(([, m]) => !m.money || can('finance.view'))
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={edit ? 'Edit goal' : 'New goal'}
      footer={
        <div className="flex gap-2">
          {edit && <Button variant="quiet" size="lg" onClick={async () => { if (await confirm({ title: 'Delete this goal?', confirm: 'Delete', danger: true })) del.mutate({ type: 'goals', id: edit.id }) }}>Delete</Button>}
          <Button variant="primary" size="lg" block loading={save.isPending} disabled={!f.title.trim() || !f.target || f.target <= 0}
            onClick={() => save.mutate({ ...(edit ? { id: edit.id, version: edit.version } : {}), ...f, unit: f.unit || null, description: f.description || null, owner_member_id: f.owner_member_id || null })}>
            {edit ? 'Save' : 'Set goal'}
          </Button>
        </div>
      }>
      <div className="flex flex-col gap-4">
        <Input label="Goal" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Rs 10 lakh in sales this quarter" autoFocus={!edit} />
        <Select label="Measure it by" value={f.metric} onChange={(e) => set('metric', e.target.value as Goal['metric'])} hint={goalMetrics[f.metric].hint}>
          {metrics.map(([v, m]) => <option key={v} value={v}>{m.label}</option>)}
        </Select>
        {money
          ? <AmountInput size="md" label="Target" value={f.target} onChange={(v) => set('target', v)} />
          : <Input label="Target" type="number" inputMode="numeric" min={1} value={f.target ?? ''} onChange={(e) => set('target', e.target.value === '' ? null : Math.round(Number(e.target.value)))} />}
        {f.metric === 'manual' && <Input label="Unit" value={f.unit} onChange={(e) => set('unit', e.target.value)} placeholder="e.g. demos, followers" />}
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate">Period</p>
          <ChoiceList<Period>
            label="Period"
            value={period}
            onChange={pickPeriod}
            options={[
              ...periods.map((p) => ({ value: p.value, label: p.label, hint: `${format(p.from, 'd MMM')} to ${format(p.to, 'd MMM yyyy')}` })),
              { value: 'custom' as const, label: 'Other dates', hint: 'Pick your own start and end' },
            ]}
          />
          {period === 'custom' && (
            <div className="mt-3 flex flex-col gap-3">
              <Input label="From" type="date" value={f.start_date} onChange={(e) => set('start_date', e.target.value)} />
              <Input label="To" type="date" value={f.end_date} min={f.start_date} onChange={(e) => set('end_date', e.target.value)} />
            </div>
          )}
        </div>
        <Select label="Who's responsible" value={f.owner_member_id} onChange={(e) => set('owner_member_id', e.target.value)} placeholder="Everyone">
          {members.filter((m) => m.status !== 'disabled').map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </Select>
        <Textarea label="Why it matters" value={f.description} onChange={(e) => set('description', e.target.value)} rows={2} />
        {edit && (
          <Select label="Status" value={f.status} onChange={(e) => set('status', e.target.value as Goal['status'])}>
            <option value="active">Active</option><option value="achieved">Achieved</option><option value="missed">Missed</option><option value="archived">Archived</option>
          </Select>
        )}
      </div>
    </Sheet>
  )
}
