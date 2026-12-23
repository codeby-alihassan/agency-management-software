import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Plus, Target } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDesktop } from '@/lib/hooks'
import { money } from '@/lib/money'
import { day } from '@/lib/dates'
import type { Goal } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Chip, Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { quick } from '@/app/quick'
import { cn } from '@/lib/cn'
import { goalMetrics } from './shared'

export function goalValue(g: Goal, v: number | null | undefined) {
  if (v == null) return '–'
  return goalMetrics[g.metric].money ? money(v) : `${v.toLocaleString()}${g.unit ? ` ${g.unit}` : ''}`
}

/** Goals, active or past. Which ones comes from the address (?status=past), set by the menu. */
export default function Goals() {
  const { can } = useCompany()
  const desktop = useDesktop()
  const [params] = useSearchParams()
  const past = params.get('status') === 'past'
  const list = useApi<Goal[]>('list_goals', {})
  const goals = (list.data ?? []).filter((g) => (past ? g.status !== 'active' : g.status === 'active'))
  // the newest past goals first; active ones come soonest-ending first from the server
  if (past) goals.sort((a, b) => b.end_date.localeCompare(a.end_date))
  const edit = can('plan.edit')
  const add = () => quick.open({ type: 'goal' })
  return (
    <Page>
      <PageHeader
        title={desktop ? (past ? 'Past goals' : 'Goals') : 'Goals'}
        sub={desktop ? (past ? 'Goals that were achieved, missed or archived.' : 'What you’re aiming for, and how close you are today.') : undefined}
        actions={edit && (desktop
          ? <Button variant="primary" icon={<Plus className="size-4" />} onClick={add} data-help="plans.goal.new">New goal</Button>
          : <IconButton label="New goal" onClick={add} data-help="plans.goal.new"><Plus className="size-5" /></IconButton>)}
      />
      {list.isPending ? <RowsSkeleton /> : goals.length === 0 ? (
        past ? (
          <Empty icon={<Target />} title="No past goals">Goals you mark as achieved, missed or archived show here.</Empty>
        ) : (
          <Empty icon={<Target />} title="No active goals" action={edit && <Button variant="primary" onClick={add}>Set a goal</Button>}>
            Sales, profit and client goals track themselves from your entries.
          </Empty>
        )
      ) : (
        <div className="flex flex-col gap-3">{goals.map((g) => <GoalCard key={g.id} g={g} />)}</div>
      )}
    </Page>
  )
}

export function GoalCard({ g }: { g: Goal }) {
  const { can } = useCompany()
  const [val, setVal] = useState('')
  const update = useAction('save_goal', { success: 'Updated', onSuccess: () => setVal('') })
  const ahead = g.pct >= g.elapsed_pct
  const done = g.pct >= 100
  return (
    <Panel className="p-5">
      <button type="button" className="block w-full text-left" onClick={() => can('plan.edit') && quick.open({ type: 'goal', edit: g })}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-semibold leading-snug">{g.title}</h3>
          {g.status !== 'active' ? <Chip tone={g.status === 'achieved' ? 'in' : 'neutral'}>{g.status === 'achieved' ? 'Achieved' : g.status === 'missed' ? 'Missed' : 'Archived'}</Chip>
            : done ? <Chip tone="in">Reached</Chip> : <Chip tone={ahead ? 'in' : 'warn'}>{ahead ? 'On track' : 'Behind'}</Chip>}
        </div>
        <p className="mt-3 flex items-baseline gap-1.5">
          <span className="num text-2xl font-semibold">{goalValue(g, g.current)}</span>
          <span className="text-sm text-slate">of {goalValue(g, g.target)}</span>
        </p>
        <div className="relative mt-3 h-2.5 rounded-full bg-sunk" role="progressbar" aria-valuenow={g.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${g.pct}% done`}>
          <div className={cn('h-full rounded-full transition-[width] duration-500', done ? 'bg-rupee' : ahead ? 'bg-indigo' : 'bg-saffron')} style={{ width: `${Math.min(100, g.pct)}%` }} />
          {g.status === 'active' && <span className="absolute -top-1 h-4.5 w-0.5 rounded bg-ink/60" style={{ left: `${g.elapsed_pct}%` }} title="Where you should be by today" />}
        </div>
        <p className="mt-2 text-sm text-slate">
          {g.pct}% · {g.status === 'active' ? (g.days_left > 0 ? `${g.days_left} days left` : g.days_left === 0 ? 'Ends today' : 'Ended') : `${day(g.start_date)} to ${day(g.end_date)}`}
          {g.owner_name ? ` · ${g.owner_name}` : ''}
        </p>
      </button>
      {g.metric === 'manual' && g.status === 'active' && can('plan.edit') && (
        <div className="mt-3 flex gap-2">
          <input type="number" value={val} onChange={(e) => setVal(e.target.value)} placeholder={`Now at… (${g.current_manual})`} aria-label="Current value"
            className="h-9 min-w-0 flex-1 rounded-lg border border-rule-strong bg-sheet px-3 text-sm" />
          <Button size="sm" disabled={val === ''} loading={update.isPending} onClick={() => update.mutate({ id: g.id, version: g.version, current_manual: Math.round(Number(val)) })} data-help="plans.goal.update">Update</Button>
        </div>
      )}
    </Panel>
  )
}
