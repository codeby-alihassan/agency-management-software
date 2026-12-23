import { Link, useNavigate } from 'react-router'
import { format, parseISO } from 'date-fns'
import { ArrowDownLeft, ArrowUpRight, Check, CheckSquare, Clock, Gavel, Headphones, Lightbulb, Mic, Receipt, Scale, TriangleAlert, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money, pct } from '@/lib/money'
import { ago, dueLabel, iso } from '@/lib/dates'
import type { Dashboard } from '@/lib/types'
import { Page } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Avatar, Panel, Progress, Section, Skeleton } from '@/components/ui/bits'
import { IconBadge, Row } from '@/components/ui/row'
import { MonthBars } from '@/components/shared/Charts'
import { WhoseMoney } from '@/features/money/WhoseMoney'
import { QuickTask, TaskRow } from '@/features/plan/TaskRow'
import { GoalCard } from '@/features/plan/Goals'
import { eventKinds } from '@/features/plan/shared'
import { quick } from '@/app/quick'
import { cn } from '@/lib/cn'
import { activityText } from './shared'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export default function Home() {
  const { me, can, members } = useCompany()
  const q = useApi<Dashboard>('dashboard', {})
  const d = q.data
  const first = me.full_name.split(' ')[0]

  return (
    <Page width="wide">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 pt-2">
        <div>
          <p className="text-slate">{format(new Date(), 'EEEE d MMMM')}</p>
          <h1 className="mt-0.5 text-3xl font-semibold tracking-tight md:text-4xl">{greeting()}, {first}</h1>
        </div>
        <div className="hidden flex-wrap gap-2 md:flex">
          {can('finance.edit') && <Button icon={<ArrowDownLeft className="size-4 text-rupee" />} onClick={() => quick.open({ type: 'txn', kind: 'income' })}>Sale</Button>}
          {can('finance.edit') && <Button icon={<ArrowUpRight className="size-4 text-khata" />} onClick={() => quick.open({ type: 'txn', kind: 'expense' })}>Expense</Button>}
          {can('ideas.edit') && <Button icon={<Mic className="size-4" />} onClick={() => quick.open({ type: 'idea', voice: true })}>Record idea</Button>}
          {can('plan.edit') && <Button onClick={() => quick.open({ type: 'task' })}>Task</Button>}
        </div>
      </header>

      {!d ? <HomeSkeleton /> : (
        <>
          <StartHere d={d} partners={members.length} />
          <NeedsYou items={d.attention} />
          <div className="grid gap-8 lg:grid-cols-[1.45fr_1fr]">
            <div className="flex min-w-0 flex-col gap-8">
              {d.money && <MoneyPanel d={d} />}
              {d.projects && d.projects.active.length > 0 && <Projects d={d} />}
              {d.activity.length > 0 && <ActivityFeed d={d} />}
            </div>
            <div className="flex min-w-0 flex-col gap-8">
              {d.my_tasks && (
                <Section title="My tasks" action={<Link to="/plan/tasks" className="text-sm font-medium text-indigo">All tasks</Link>}>
                  <Panel className="ledger overflow-hidden">
                    {d.my_tasks.map((t) => <TaskRow key={t.id} t={t} showProject />)}
                    {can('plan.edit') && <QuickTask preset={{ assignee_id: me.id, due_date: iso(new Date()) }} placeholder={d.my_tasks.length ? 'Add a task for today' : 'Nothing on your list. Add a task for today'} />}
                  </Panel>
                </Section>
              )}
              <Upcoming d={d} />
              {d.ideas && <Ideas d={d} />}
              {d.goals && d.goals.length > 0 && (
                <Section title="Goals" action={<Link to="/plan/goals" className="text-sm font-medium text-indigo">All goals</Link>}>
                  <div className="flex flex-col gap-3">{d.goals.slice(0, 2).map((g) => <GoalCard key={g.id} g={g} />)}</div>
                </Section>
              )}
            </div>
          </div>
        </>
      )}
    </Page>
  )
}

function HomeSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1.45fr_1fr]">
      <div className="flex flex-col gap-6"><Skeleton className="h-72" /><Skeleton className="h-48" /></div>
      <div className="flex flex-col gap-6"><Skeleton className="h-56" /><Skeleton className="h-40" /></div>
    </div>
  )
}

/** A short checklist for a new company. It disappears once each step has happened. */
function StartHere({ d, partners }: { d: Dashboard; partners: number }) {
  const nav = useNavigate()
  const { can } = useCompany()
  const hasMoney = !d.money || (d.series ?? []).some((m) => m.income || m.expenses) || d.money.period.income > 0 || d.money.period.expenses > 0
  const steps = [
    { done: hasMoney, label: 'Add your first sale or expense', go: () => quick.open({ type: 'txn', kind: 'income' }), show: can('finance.edit') },
    { done: !d.projects || Object.keys(d.projects.counts).length > 0, label: 'Add a project you’re working on', go: () => quick.open({ type: 'project' }), show: can('projects.edit') },
    { done: !d.ideas || d.ideas.total > 0 || d.ideas.recent.length > 0, label: 'Record an idea by voice', go: () => quick.open({ type: 'idea', voice: true }), show: can('ideas.edit') },
    { done: partners > 1, label: 'Invite your partner', go: () => nav('/settings/people'), show: can('people.manage') },
  ].filter((s) => s.show)
  if (steps.every((s) => s.done)) return null
  const left = steps.filter((s) => !s.done).length
  return (
    <Panel className="mb-6 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Get set up</h2>
        <span className="text-sm text-slate">{plural(left, 'step')} left</span>
      </div>
      <ol className="mt-3 grid gap-2 sm:grid-cols-2">
        {steps.map((s) => (
          <li key={s.label}>
            <button type="button" disabled={s.done} onClick={s.go}
              className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', s.done ? 'text-faint' : 'bg-sunk hover:bg-rule')}>
              <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border', s.done ? 'border-rupee bg-rupee text-on-ink' : 'border-rule-strong')}>
                {s.done && <Check className="size-3.5" />}
              </span>
              <span className={cn(s.done && 'line-through')}>{s.label}</span>
            </button>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

function NeedsYou({ items }: { items: Dashboard['attention'] }) {
  if (!items.length) return null
  const row = (a: Dashboard['attention'][number]): { icon: ReactNode; tone: 'warn' | 'info' | 'in' | 'out'; title: string; meta?: string; to: string } => {
    switch (a.kind) {
      case 'distribute': return { icon: <Scale className="size-4" />, tone: 'in', title: `${money(a.amount ?? 0)} profit is ready to split`, meta: `${plural(a.count ?? 0, 'entry', 'entries')} since the last split`, to: '/money/distributions/new' }
      case 'approvals': return { icon: <Users className="size-4" />, tone: 'warn', title: `${plural(a.count ?? 0, 'profit split')} waiting for your approval`, to: '/money/distributions' }
      case 'overdue_payments': return { icon: <Clock className="size-4" />, tone: 'out', title: `${money(a.amount ?? 0)} in client payments is late`, meta: 'Follow up with the clients', to: '/money' }
      case 'bills': return { icon: <Receipt className="size-4" />, tone: a.overdue ? 'out' : 'warn', title: `${plural(a.count ?? 0, 'bill')} to pay`, meta: [money(a.amount ?? 0), a.overdue ? `${a.overdue} overdue` : 'due this week'].join(', '), to: '/money/bills' }
      case 'unheard': return { icon: <Headphones className="size-4" />, tone: 'info', title: `${plural(a.count ?? 0, 'voice note')} you haven’t heard`, to: '/ideas?unheard=1' }
      case 'tasks_due': return { icon: <CheckSquare className="size-4" />, tone: 'warn', title: `${plural(a.count ?? 0, 'task')} due today or late`, to: '/plan/tasks' }
      default: return { icon: <TriangleAlert className="size-4" />, tone: 'warn', title: a.kind, to: a.link }
    }
  }
  return (
    <section className="mb-8" aria-labelledby="needs-you">
      <h2 id="needs-you" className="mb-3 font-semibold">Needs you</h2>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((a) => {
          const r = row(a)
          return (
            <Link key={a.kind} to={r.to} className="flex items-center gap-3 rounded-2xl bg-sheet px-4 py-3 shadow-[0_1px_0_var(--rule)] transition-shadow hover:shadow-md">
              <IconBadge tone={r.tone}>{r.icon}</IconBadge>
              <span className="min-w-0">
                <span className="block font-medium">{r.title}</span>
                {r.meta && <span className="block truncate text-sm text-slate">{r.meta}</span>}
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

function MoneyPanel({ d }: { d: Dashboard }) {
  const nav = useNavigate()
  const { can } = useCompany()
  const o = d.money!
  const series = (d.series ?? []).slice(-6)
  const anySeries = series.some((m) => m.income || m.expenses)
  return (
    <Panel className="@container overflow-hidden">
      <div className="grid gap-6 p-5 @xl:grid-cols-[auto_1fr] @xl:gap-10 @xl:p-6">
        <Link to="/money" className="block">
          <p className="text-sm text-slate">Cash in all accounts</p>
          <p className="num mt-1 text-4xl font-semibold tracking-tight md:text-5xl">{money(o.position.cash)}</p>
          {o.accounts.length > 1 && <p className="mt-1 text-sm text-slate">in {plural(o.accounts.filter((a) => !a.is_archived).length, 'account')}</p>}
        </Link>
        <div className="min-w-0">
          <p className="mb-2 text-sm text-slate">Whose money it is</p>
          <WhoseMoney position={o.position} compact />
        </div>
      </div>

      <p className="border-t border-rule px-5 pt-4 text-sm font-medium @xl:px-6">This month</p>
      <div className="grid grid-cols-3 divide-x divide-rule border-b border-rule">
        {(['income', 'expenses', 'profit'] as const).map((k) => {
          const v = o.period[k]
          const prev = o.previous[k]
          const change = prev ? (v - prev) / Math.abs(prev) : null
          return (
            <Link key={k} to={k === 'profit' ? '/money/reports' : `/money/history?kinds=${k === 'income' ? 'income' : 'expense'}&from=${o.from}&to=${o.to}`} className="min-w-0 px-3 pt-2 pb-4 hover:bg-sunk/50 @md:px-4 @xl:px-6">
              <p className="text-sm text-slate">{k === 'income' ? 'Sales' : k === 'expenses' ? 'Expenses' : 'Profit'}</p>
              <p className={cn('num mt-1 text-base font-semibold whitespace-nowrap @md:text-lg @xl:text-xl', k === 'profit' && v < 0 && 'text-khata')}>{money(v)}</p>
              {change !== null && Number.isFinite(change) && (
                <p className={cn('num mt-0.5 text-xs', (k === 'expenses' ? change <= 0 : change >= 0) ? 'text-rupee' : 'text-khata')}>
                  {change >= 0 ? '+' : ''}{pct(change * 100)} vs last month
                </p>
              )}
            </Link>
          )
        })}
      </div>

      {anySeries && <div className="border-b border-rule px-5 pt-5 pb-3 @xl:px-6"><MonthBars data={series} height={170} /></div>}

      <div className="flex flex-col gap-4 p-5 @xl:flex-row @xl:items-center @xl:justify-between @xl:px-6">
        <div>
          <p className="text-sm text-slate">Ready to split between owners</p>
          <p className={cn('num text-xl font-semibold', o.pool.net < 0 && 'text-khata')}>{money(o.pool.net)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {o.owners.map((ow) => (
            <Link key={ow.id} to={`/money/owners/${ow.id}`} className="flex items-center gap-2">
              <Avatar name={ow.name} color={ow.color} size={30} />
              <span className="leading-tight">
                <span className="block text-sm font-medium">{ow.name.split(' ')[0]}</span>
                <span className="num block text-xs text-slate">{ow.payable > 0 ? `owed ${money(ow.payable)}` : ow.profit_pct != null ? `${pct(ow.profit_pct)} share` : 'nothing owed'}</span>
              </span>
            </Link>
          ))}
          {can('finance.distribute') && o.pool.net > 0 && <Button variant="primary" onClick={() => nav('/money/distributions/new')}>Split profit</Button>}
        </div>
      </div>
    </Panel>
  )
}

function Projects({ d }: { d: Dashboard }) {
  const { can } = useCompany()
  const fin = can('finance.view')
  return (
    <Section title="Projects in work" action={<Link to="/projects" className="text-sm font-medium text-indigo">All projects</Link>}>
      <Panel className="ledger overflow-hidden">
        {d.projects!.active.map((p) => (
          <Link key={p.id} to={`/projects/${p.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-sunk/60">
            <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: p.color ?? 'var(--rule-strong)' }} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{p.name}</span>
              <span className="block truncate text-sm text-slate">
                {[p.client_name, p.deadline && dueLabel(p.deadline), p.open_tasks > 0 && plural(p.open_tasks, 'open task')].filter(Boolean).join(' · ')}
              </span>
            </span>
            <span className="hidden w-28 shrink-0 sm:block">
              <Progress value={p.progress} tone={p.progress >= 100 ? 'in' : 'ink'} />
              <span className="num mt-1 block text-right text-xs text-slate">{p.progress}% built</span>
            </span>
            {fin && p.contract_value ? (
              <span className="num w-24 shrink-0 text-right text-sm">
                <span className="block font-medium">{money(p.received ?? 0)}</span>
                <span className="block text-xs text-slate">of {money(p.contract_value)}</span>
              </span>
            ) : null}
          </Link>
        ))}
      </Panel>
    </Section>
  )
}

function Upcoming({ d }: { d: Dashboard }) {
  const nav = useNavigate()
  const items = d.upcoming.filter((e) => !e.done).slice(0, 7)
  return (
    <Section title="Next 7 days" action={<Link to="/plan/calendar" className="text-sm font-medium text-indigo">Calendar</Link>}>
      {items.length === 0 ? <p className="text-slate">Nothing scheduled this week.</p> : (
        <Panel className="ledger overflow-hidden">
          {items.map((e) => {
            const date = parseISO(e.date)
            return (
              <button key={e.type + e.id} type="button" onClick={() => nav(e.link)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-sunk/60">
                <span className="w-12 shrink-0 text-center">
                  <span className="block text-xs text-slate">{format(date, 'EEE')}</span>
                  <span className="num block font-semibold">{format(date, 'd')}</span>
                </span>
                <span className={cn('size-2 shrink-0 rounded-full', eventKinds[e.type].dot)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.title}</span>
                  <span className="block truncate text-sm text-slate">
                    {[eventKinds[e.type].label, e.time && format(parseISO(`${e.date}T${e.time}`), 'h:mm a'), e.amount ? money(e.amount) : null].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
            )
          })}
        </Panel>
      )}
    </Section>
  )
}

function Ideas({ d }: { d: Dashboard }) {
  const { can } = useCompany()
  const ideas = d.ideas!
  return (
    <Section title="Ideas" sub={ideas.new_this_week ? `${plural(ideas.new_this_week, 'new idea')} this week` : undefined}
      action={<Link to="/ideas" className="text-sm font-medium text-indigo">All ideas</Link>}>
      {ideas.recent.length === 0 ? (
        <Panel className="flex items-center gap-4 p-4">
          <IconBadge tone="warn"><Lightbulb className="size-4" /></IconBadge>
          <p className="flex-1 text-slate">Say an idea out loud. Your partner can listen or read it.</p>
          {can('ideas.edit') && <Button size="sm" icon={<Mic className="size-4" />} onClick={() => quick.open({ type: 'idea', voice: true })}>Record</Button>}
        </Panel>
      ) : (
        <Panel className="ledger overflow-hidden">
          {ideas.recent.map((i) => (
            <Row key={i.id} to={`/ideas/${i.id}`}
              lead={<Avatar name={i.author_name ?? '?'} color={i.author_color} size={32} />}
              title={<span dir="auto">{i.title}</span>}
              meta={`${i.author_name?.split(' ')[0] ?? 'Someone'} · ${ago(i.created_at)}`}
              trail={i.unheard > 0 ? <span className="flex items-center gap-1 rounded-full bg-saffron-soft px-2 py-0.5 text-xs font-medium text-saffron"><Mic className="size-3" />new</span>
                : i.voice_count > 0 ? <Mic className="size-4 text-faint" aria-label="Has a voice note" /> : null} />
          ))}
        </Panel>
      )}
    </Section>
  )
}

function ActivityFeed({ d }: { d: Dashboard }) {
  return (
    <Section title="What changed" action={<Link to="/notifications?tab=activity" className="text-sm font-medium text-indigo">All activity</Link>}>
      <Panel className="ledger overflow-hidden">
        {d.activity.map((a) => (
          <Link key={a.id} to={a.link || '#'} className="flex items-start gap-3 px-4 py-3 hover:bg-sunk/60">
            {a.entity_type === 'decisions' ? <IconBadge tone="info"><Gavel className="size-4" /></IconBadge>
              : <Avatar name={a.actor_name ?? '?'} color={a.actor_color} size={32} />}
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-slate">{activityText(a)}</span>
              {a.title && <span dir="auto" className="block truncate font-medium">{a.title}</span>}
            </span>
            <span className="shrink-0 text-right">
              {a.amount != null && <span className="num block text-sm font-medium">{money(a.amount)}</span>}
              <span className="block text-xs text-faint">{ago(a.at)}</span>
            </span>
          </Link>
        ))}
      </Panel>
    </Section>
  )
}
