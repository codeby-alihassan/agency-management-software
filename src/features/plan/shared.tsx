import { SubNav } from '@/app/AppShell'
import type { CalEvent, Doc, Goal } from '@/lib/types'

export function PlanNav() {
  return (
    <SubNav links={[
      { to: '/plan', label: 'Overview', end: true },
      { to: '/plan/tasks', label: 'Tasks' },
      { to: '/plan/calendar', label: 'Calendar' },
      { to: '/plan/goals', label: 'Goals' },
      { to: '/plan/meetings', label: 'Meetings' },
      { to: '/plan/decisions', label: 'Decisions' },
      { to: '/plan/docs', label: 'Plans and docs' },
    ]} />
  )
}

export const goalMetrics: Record<Goal['metric'], { label: string; money: boolean; hint: string }> = {
  revenue: { label: 'Sales (money in)', money: true, hint: 'Counts income entries in the goal’s dates' },
  profit: { label: 'Profit', money: true, hint: 'Income minus expenses in the goal’s dates' },
  sales_count: { label: 'Number of sales', money: false, hint: 'Counts income entries' },
  new_clients: { label: 'New clients', money: false, hint: 'Clients added in the goal’s dates' },
  projects_delivered: { label: 'Projects delivered', money: false, hint: 'Projects marked delivered' },
  manual: { label: 'Something else (update by hand)', money: false, hint: 'You update the number yourself' },
}

export const docKinds: Record<Doc['kind'], { label: string; template: string }> = {
  strategy: { label: 'Strategy', template: '## Where we are\n\n## Where we want to be\n\n## How we get there\n\n## What we will not do\n' },
  roadmap: { label: 'Roadmap', template: '## This month\n\n- \n\n## Next 3 months\n\n- \n\n## Later\n\n- \n' },
  dev_plan: { label: 'Development plan', template: '## Problem\n\n## Users\n\n## Features (first version)\n\n- \n\n## Tech\n\n## Timeline\n\n## Cost and price\n' },
  sop: { label: 'How we do things', template: '## When\n\n## Steps\n\n1. \n2. \n3. \n\n## Who is responsible\n' },
  note: { label: 'Note', template: '' },
}

// Each kind of event has a colour and a word, so it never relies on colour alone.
export const eventKinds: Record<CalEvent['type'], { label: string; dot: string }> = {
  meeting: { label: 'Meeting', dot: 'bg-indigo' },
  task: { label: 'Task', dot: 'bg-ink' },
  deadline: { label: 'Deadline', dot: 'bg-khata' },
  milestone: { label: 'Payment due', dot: 'bg-rupee' },
  bill: { label: 'Bill', dot: 'bg-saffron' },
  loan: { label: 'Loan', dot: 'bg-saffron' },
  goal: { label: 'Goal ends', dot: 'bg-slate' },
}
