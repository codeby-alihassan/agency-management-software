import {
  Activity, Archive, Banknote, Bell, BellRing, Briefcase, CalendarDays, ChartColumn, CheckSquare, Code, Compass, Contact,
  Crosshair, Database, Files, FolderKanban, Gavel, Hammer, Headphones, History, Landmark, Layers, Lightbulb, ListChecks, Map,
  MessagesSquare, Package, Receipt, Rocket, Scale, Settings, StickyNote, Tags, Target, UserRound, Users, Wallet, Building2,
  type LucideIcon,
} from 'lucide-react'

/**
 * The whole app's navigation, Discord style: a rail of sections, and each section a vertical list
 * of pages ("items"). An item can have sub-pages ("children") that show under it while it is open;
 * these are the page's filters, kept in the address as ?key=value so a link opens the same view.
 *
 * Every section, item and child has a `help` key: holding it for 2 seconds shows that text
 * (see src/help).
 */

export type SectionKey = 'inbox' | 'work' | 'money' | 'ideas' | 'plans' | 'settings'

/** Counts shown as a red badge (or a dot) on an item, from the dashboard and notifications. */
export type BadgeKey = 'unread' | 'tasks_due' | 'approvals' | 'distribute' | 'bills' | 'unheard' | 'overdue_payments'

export interface NavChild {
  key: string
  label: string
  to: string
  help: string
}

export interface NavItem {
  key: string
  label: string
  to: string
  icon: LucideIcon
  help: string
  perm?: string
  badge?: BadgeKey
  children?: NavChild[]
}

export interface NavGroup {
  title?: string
  items: NavItem[]
}

export interface NavSection {
  key: SectionKey
  label: string
  icon: LucideIcon
  /** Section colour on the rail: one of the palette tokens. */
  tone: 'ink' | 'indigo' | 'rupee' | 'saffron' | 'plum'
  help: string
  groups: NavGroup[]
}

export const sections: NavSection[] = [
  {
    key: 'inbox',
    label: 'Inbox',
    icon: Bell,
    tone: 'ink',
    help: 'nav.inbox',
    groups: [
      {
        items: [
          { key: 'mine', label: 'For me', to: '/notifications', icon: Bell, help: 'nav.inbox.mine', badge: 'unread' },
          { key: 'activity', label: 'Everything that changed', to: '/notifications?tab=activity', icon: Activity, help: 'nav.inbox.activity' },
        ],
      },
    ],
  },
  {
    key: 'work',
    label: 'Work',
    icon: Briefcase,
    tone: 'indigo',
    help: 'nav.work',
    groups: [
      {
        items: [
          {
            key: 'tasks', label: 'Tasks', to: '/plan/tasks', icon: CheckSquare, help: 'nav.work.tasks', perm: 'plan.view', badge: 'tasks_due',
            children: [
              { key: 'today', label: 'Today', to: '/plan/tasks', help: 'nav.work.tasks.today' },
              { key: 'upcoming', label: 'Coming up', to: '/plan/tasks?view=upcoming', help: 'nav.work.tasks.upcoming' },
              { key: 'open', label: 'All open', to: '/plan/tasks?view=open', help: 'nav.work.tasks.open' },
              { key: 'done', label: 'Done', to: '/plan/tasks?view=done', help: 'nav.work.tasks.done' },
            ],
          },
          {
            key: 'meetings', label: 'Meetings', to: '/plan/meetings', icon: MessagesSquare, help: 'nav.work.meetings', perm: 'plan.view',
            children: [
              { key: 'upcoming', label: 'Coming up', to: '/plan/meetings', help: 'nav.work.meetings.upcoming' },
              { key: 'past', label: 'Past meetings', to: '/plan/meetings?when=past', help: 'nav.work.meetings.past' },
            ],
          },
          { key: 'calendar', label: 'Calendar', to: '/plan/calendar', icon: CalendarDays, help: 'nav.work.calendar', perm: 'plan.view' },
        ],
      },
      {
        title: 'Clients and projects',
        items: [
          {
            key: 'projects', label: 'Projects', to: '/projects', icon: FolderKanban, help: 'nav.work.projects', perm: 'projects.view', badge: 'overdue_payments',
            children: [
              { key: 'work', label: 'In work', to: '/projects', help: 'nav.work.projects.work' },
              { key: 'pipeline', label: 'Pipeline', to: '/projects?group=pipeline', help: 'nav.work.projects.pipeline' },
              { key: 'done', label: 'Done', to: '/projects?group=done', help: 'nav.work.projects.done' },
              { key: 'all', label: 'All projects', to: '/projects?group=all', help: 'nav.work.projects.all' },
            ],
          },
          { key: 'clients', label: 'Clients', to: '/projects/clients', icon: Contact, help: 'nav.work.clients', perm: 'projects.view' },
          { key: 'products', label: 'Products and services', to: '/projects/products', icon: Package, help: 'nav.work.products', perm: 'projects.view' },
        ],
      },
    ],
  },
  {
    key: 'money',
    label: 'Money',
    icon: Wallet,
    tone: 'rupee',
    help: 'nav.money',
    groups: [
      {
        items: [
          {
            key: 'history', label: 'History', to: '/money/history', icon: History, help: 'nav.money.history', perm: 'finance.view',
            children: [
              { key: 'all', label: 'All entries', to: '/money/history', help: 'nav.money.history.all' },
              { key: 'in', label: 'Money in', to: '/money/history?group=in', help: 'nav.money.history.in' },
              { key: 'out', label: 'Money out', to: '/money/history?group=out', help: 'nav.money.history.out' },
              { key: 'moves', label: 'Moves', to: '/money/history?group=moves', help: 'nav.money.history.moves' },
            ],
          },
          { key: 'balances', label: 'Balances', to: '/money/accounts', icon: Banknote, help: 'nav.money.balances', perm: 'finance.view' },
          { key: 'reports', label: 'Reports', to: '/money/reports', icon: ChartColumn, help: 'nav.money.reports', perm: 'finance.view' },
        ],
      },
      {
        title: 'Owners and profit',
        items: [
          { key: 'owners', label: 'Owners', to: '/money/owners', icon: Users, help: 'nav.money.owners', perm: 'finance.view' },
          { key: 'splits', label: 'Profit splits', to: '/money/distributions', icon: Scale, help: 'nav.money.splits', perm: 'finance.view', badge: 'approvals' },
        ],
      },
      {
        title: 'Owed and due',
        items: [
          {
            key: 'loans', label: 'Loans and credit', to: '/money/loans', icon: Landmark, help: 'nav.money.loans', perm: 'finance.view',
            children: [
              { key: 'open', label: 'Open', to: '/money/loans', help: 'nav.money.loans.open' },
              { key: 'closed', label: 'Settled', to: '/money/loans?status=closed', help: 'nav.money.loans.closed' },
            ],
          },
          {
            key: 'bills', label: 'Bills', to: '/money/bills', icon: Receipt, help: 'nav.money.bills', perm: 'finance.view', badge: 'bills',
            children: [
              { key: 'open', label: 'Upcoming', to: '/money/bills', help: 'nav.money.bills.open' },
              { key: 'done', label: 'Done', to: '/money/bills?status=done', help: 'nav.money.bills.done' },
            ],
          },
        ],
      },
    ],
  },
  {
    key: 'ideas',
    label: 'Ideas',
    icon: Lightbulb,
    tone: 'saffron',
    help: 'nav.ideas',
    groups: [
      {
        items: [
          { key: 'open', label: 'Open ideas', to: '/ideas', icon: Lightbulb, help: 'nav.ideas.open', perm: 'ideas.view' },
          { key: 'doing', label: 'In progress', to: '/ideas?group=doing', icon: Hammer, help: 'nav.ideas.doing', perm: 'ideas.view' },
          { key: 'done', label: 'Launched', to: '/ideas?group=done', icon: Rocket, help: 'nav.ideas.done', perm: 'ideas.view' },
          { key: 'shelved', label: 'Parked', to: '/ideas?group=shelved', icon: Archive, help: 'nav.ideas.shelved', perm: 'ideas.view' },
          { key: 'all', label: 'All ideas', to: '/ideas?group=all', icon: Layers, help: 'nav.ideas.all', perm: 'ideas.view' },
        ],
      },
      {
        title: 'Voice notes',
        items: [
          { key: 'unheard', label: 'Not heard yet', to: '/ideas?unheard=1', icon: Headphones, help: 'nav.ideas.unheard', perm: 'ideas.view', badge: 'unheard' },
        ],
      },
    ],
  },
  {
    key: 'plans',
    label: 'Plans',
    icon: Compass,
    tone: 'plum',
    help: 'nav.plans',
    groups: [
      {
        items: [
          {
            key: 'goals', label: 'Goals', to: '/plan/goals', icon: Target, help: 'nav.plans.goals', perm: 'plan.view',
            children: [
              { key: 'active', label: 'Active', to: '/plan/goals', help: 'nav.plans.goals.active' },
              { key: 'past', label: 'Past goals', to: '/plan/goals?status=past', help: 'nav.plans.goals.past' },
            ],
          },
          { key: 'decisions', label: 'Decisions', to: '/plan/decisions', icon: Gavel, help: 'nav.plans.decisions', perm: 'plan.view' },
        ],
      },
      {
        title: 'Documents',
        items: [
          { key: 'docs', label: 'All documents', to: '/plan/docs', icon: Files, help: 'nav.plans.docs', perm: 'plan.view' },
          { key: 'strategy', label: 'Strategy', to: '/plan/docs?kind=strategy', icon: Crosshair, help: 'nav.plans.strategy', perm: 'plan.view' },
          { key: 'roadmap', label: 'Roadmaps', to: '/plan/docs?kind=roadmap', icon: Map, help: 'nav.plans.roadmap', perm: 'plan.view' },
          { key: 'dev_plan', label: 'Development plans', to: '/plan/docs?kind=dev_plan', icon: Code, help: 'nav.plans.dev_plan', perm: 'plan.view' },
          { key: 'sop', label: 'How we do things', to: '/plan/docs?kind=sop', icon: ListChecks, help: 'nav.plans.sop', perm: 'plan.view' },
          { key: 'note', label: 'Notes', to: '/plan/docs?kind=note', icon: StickyNote, help: 'nav.plans.note', perm: 'plan.view' },
        ],
      },
    ],
  },
  {
    key: 'settings',
    label: 'Settings',
    icon: Settings,
    tone: 'ink',
    help: 'nav.settings',
    groups: [
      {
        title: 'You',
        items: [
          { key: 'me', label: 'My profile', to: '/settings/me', icon: UserRound, help: 'nav.settings.me' },
          { key: 'notifications', label: 'Notifications', to: '/settings/notifications', icon: BellRing, help: 'nav.settings.notifications' },
        ],
      },
      {
        title: 'Company',
        items: [
          { key: 'company', label: 'Company', to: '/settings/company', icon: Building2, help: 'nav.settings.company', perm: 'settings.manage' },
          { key: 'people', label: 'People and roles', to: '/settings/people', icon: Users, help: 'nav.settings.people', perm: 'people.manage' },
          { key: 'owners', label: 'Owners and shares', to: '/settings/owners', icon: Scale, help: 'nav.settings.owners', perm: 'people.manage' },
          { key: 'accounts', label: 'Money accounts', to: '/settings/accounts', icon: Wallet, help: 'nav.settings.accounts', perm: 'settings.manage' },
          { key: 'categories', label: 'Categories', to: '/settings/categories', icon: Tags, help: 'nav.settings.categories', perm: 'settings.manage' },
          { key: 'data', label: 'Data and history', to: '/settings/data', icon: Database, help: 'nav.settings.data' },
        ],
      },
    ],
  },
]

/** The sections on the main part of the rail, in order. Inbox sits above them, settings below. */
export const mainSections: SectionKey[] = ['work', 'money', 'ideas', 'plans']

export function sectionByKey(key: SectionKey) {
  return sections.find((s) => s.key === key)!
}

/** The section with only the items this person may open. Groups left empty are dropped. */
export function visibleSection(s: NavSection, can: (perm: string) => boolean): NavSection {
  return { ...s, groups: s.groups.map((g) => ({ ...g, items: g.items.filter((i) => !i.perm || can(i.perm)) })).filter((g) => g.items.length) }
}

export function firstItem(s: NavSection) {
  return s.groups[0]?.items[0]
}

/**
 * How well a link matches where we are: -1 if not at all. The path must match (or be a parent of
 * the current path), and every ?key=value in the link must be in the address. More specific links
 * score higher, so `/projects/clients` beats `/projects`, and `/ideas?group=doing` beats `/ideas`.
 */
export function matchScore(to: string, loc: { pathname: string; search: string }) {
  const u = new URL(to, 'http://x')
  const p = u.pathname
  if (!(loc.pathname === p || loc.pathname.startsWith(p.endsWith('/') ? p : `${p}/`))) return -1
  const have = new URLSearchParams(loc.search)
  let score = p.length * 10
  for (const [k, v] of u.searchParams) {
    if (have.get(k) !== v) return -1
    score += 1
  }
  return score
}

export interface Located {
  section: NavSection
  item: NavItem
  child?: NavChild
}

/** Which section, item and child the address belongs to. */
export function locate(loc: { pathname: string; search: string }): Located | null {
  let best: Located | null = null
  let bestScore = -1
  for (const s of sections) {
    for (const g of s.groups) {
      for (const item of g.items) {
        const score = matchScore(item.to, loc)
        if (score > bestScore) {
          bestScore = score
          best = { section: s, item }
        }
      }
    }
  }
  if (best?.item.children) {
    let childScore = -1
    for (const c of best.item.children) {
      const score = matchScore(c.to, loc)
      if (score > childScore) {
        childScore = score
        best.child = c
      }
    }
  }
  return best
}
