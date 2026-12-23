// Shapes returned by the database functions (jsonb). Money is integer minor units.

export type Id = string

export interface Company {
  id: Id
  name: string
  legal_name: string | null
  base_currency: string
  fiscal_year_start: number
  number_format: 'intl' | 'lakh'
  default_reserve_pct: number
  require_distribution_approval: boolean
  timezone: string
  logo_path: string | null
  address: string | null
  phone: string | null
  email: string | null
  website: string | null
  reg_no: string | null
  settings: Record<string, unknown>
  version: number
}

export interface Member {
  id: Id
  full_name: string
  email: string | null
  title: string | null
  phone: string | null
  color: string
  avatar_path: string | null
  status: 'invited' | 'active' | 'disabled'
  role_id: Id | null
  role_name?: string
  last_seen_at: string | null
  owner_id?: Id | null
  version: number
}

export interface Role {
  id: Id
  name: string
  description: string | null
  permissions: string[]
  is_system: boolean
  version: number
}

export interface Owner {
  id: Id
  name: string
  member_id: Id | null
  email: string | null
  phone: string | null
  color: string
  status: 'active' | 'inactive'
  joined_on: string | null
  notes: string | null
  ownership_pct: number | null
  profit_pct: number | null
  version: number
}

export interface Account {
  id: Id
  name: string
  type: 'cash' | 'bank' | 'wallet' | 'online' | 'other'
  currency: string
  details: string | null
  is_archived: boolean
  sort: number
  version: number
  balance?: number
  last_date?: string | null
}

export interface Category {
  id: Id
  kind: 'income' | 'expense' | 'idea'
  name: string
  color: string
  icon: string | null
  is_archived: boolean
  sort: number
  version: number
}

export interface Session {
  authenticated: boolean
  member: Member | null
  can_setup?: boolean
  disabled?: boolean
  /** Filled in by the cloud backend from the sign-in, not by the database. */
  must_change_password?: boolean
  permissions?: string[]
  company?: Company
  members?: Member[]
  roles?: Role[]
  owners?: Owner[]
  accounts?: Account[]
  categories?: Category[]
}

export type TxnKind =
  | 'income' | 'expense' | 'loan_in' | 'loan_repay' | 'credit_out' | 'credit_back' | 'owner_invest'
  | 'owner_advance' | 'capital_return' | 'payout' | 'transfer' | 'reserve_add' | 'reserve_release' | 'opening'

export interface Txn {
  id: Id
  number: number
  kind: TxnKind
  kind_label: string
  txn_date: string
  amount: number
  currency: string
  fx_rate: number
  base_amount: number
  account_id: Id | null
  account_name: string | null
  to_account_id: Id | null
  to_account_name: string | null
  category_id: Id | null
  category_name: string | null
  category_color: string | null
  project_id: Id | null
  project_name: string | null
  client_id: Id | null
  client_name: string | null
  product_id: Id | null
  product_name: string | null
  milestone_id: Id | null
  milestone_title: string | null
  owner_id: Id | null
  owner_name: string | null
  owner_color: string | null
  loan_id: Id | null
  loan_party: string | null
  bill_id: Id | null
  distribution_ref: Id | null
  title: string | null
  notes: string | null
  reference: string | null
  tags: string[]
  status: 'posted' | 'void'
  void_reason: string | null
  settled_in: Id | null
  settled_number: number | null
  created_by_name: string | null
  updated_by_name: string | null
  created_at: string
  updated_at: string
  version: number
  attachments: number
  signed?: number
  history?: { action: string; at: string; actor_name: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null }[]
  journal?: { key: string; kind: string; amount: number }[]
}

export interface Position {
  cash: number
  reserve: number
  owed_to_owners: number
  undistributed: number
  borrowed: number
  capital: number
  opening: number
  credit_given: number
  advances: number
}

export interface Pool {
  income: number
  expenses: number
  adjustments: number
  net: number
  count: number
  oldest: string | null
}

export interface OwnerBalance {
  id: Id
  name: string
  color: string
  status: string
  member_id: Id | null
  profit_pct: number | null
  ownership_pct: number | null
  payable: number
  advance: number
  capital: number
  loan_to_company: number
  earned: number
  paid: number
  earned_all: number
}

export interface PeriodTotals {
  income: number
  expenses: number
  profit: number
  sales_count: number
}

export interface MoneyOverview {
  from: string
  to: string
  period: PeriodTotals
  previous: PeriodTotals
  position: Position
  pool: Pool
  accounts: Account[]
  owners: OwnerBalance[]
  receivables: {
    pending: number
    projects: number
    overdue: number
    due: { id: Id; title: string; project_id: Id; project_name: string; due_date: string; amount: number; overdue: boolean }[]
  }
  loans: { borrowed: number; lent: number; open: number }
  bills: { overdue: number; due_soon: number; due_amount: number }
  pending_distributions: number
}

export interface DistributionShare {
  distribution_id: Id
  owner_id: Id
  name: string
  color: string
  pct: number
  share: number
  advance_deducted: number
  payable: number
  paid: number
}

export interface Distribution {
  id: Id
  number: number
  title: string | null
  scope: 'all' | 'period' | 'project' | 'custom'
  project_id: Id | null
  project_name: string | null
  period_from: string | null
  period_to: string | null
  income: number
  expenses: number
  adjustments: number
  net: number
  reserve_amount: number
  distributable: number
  status: 'pending' | 'confirmed' | 'void'
  approvals: Id[]
  needed_approvals: { member_id: Id; name: string; approved: boolean }[]
  notes: string | null
  created_by_name: string | null
  created_at: string
  confirmed_at: string | null
  voided_at: string | null
  void_reason: string | null
  shares: DistributionShare[]
  item_count: number
  items?: Txn[]
  payouts?: Txn[]
}

export interface Loan {
  id: Id
  direction: 'borrowed' | 'lent'
  party_name: string
  owner_id: Id | null
  owner_name: string | null
  phone: string | null
  start_date: string | null
  due_date: string | null
  notes: string | null
  status: 'open' | 'closed'
  principal: number
  repaid: number
  outstanding: number
  last_date: string | null
  overdue: boolean
  version: number
  transactions?: Txn[]
}

export interface Bill {
  id: Id
  title: string
  amount: number
  category_id: Id | null
  category_name: string | null
  category_color: string | null
  account_id: Id | null
  account_name: string | null
  project_id: Id | null
  project_name: string | null
  due_date: string
  repeat: 'none' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'
  remind_days: number
  status: 'open' | 'done'
  notes: string | null
  state: 'done' | 'overdue' | 'due_soon' | 'later'
  version: number
}

export interface Client {
  id: Id
  name: string
  company_name: string | null
  email: string | null
  phone: string | null
  country: string | null
  city: string | null
  source: string | null
  notes: string | null
  status: 'active' | 'inactive'
  project_count?: number
  active_projects?: number
  received?: number | null
  last_payment?: string | null
  version: number
  projects?: Project[]
  payments?: Txn[] | null
}

export interface Product {
  id: Id
  name: string
  description: string | null
  pricing_model: string | null
  price: number | null
  currency: string | null
  status: string
  color: string | null
  projects?: number
  sales?: number | null
  revenue?: number | null
  version: number
}

export type ProjectStatus =
  | 'lead' | 'proposal' | 'negotiation' | 'planned' | 'active' | 'on_hold' | 'delivered' | 'maintenance' | 'closed' | 'lost'

export interface Milestone {
  id: Id
  project_id: Id
  title: string
  amount?: number
  due_date: string | null
  sort: number
  received?: number | null
  version: number
}

export type ProjectDeal = 'custom' | 'product' | 'saas' | 'maintenance' | 'internal'

export interface Project {
  id: Id
  number: number | null
  name: string
  client_id: Id | null
  client_name: string | null
  product_id: Id | null
  product_name: string | null
  type: ProjectDeal
  category: string | null
  status: ProjectStatus
  contract_value?: number | null
  currency: string | null
  probability: number | null
  start_date: string | null
  deadline: string | null
  delivered_on: string | null
  lead_member_id: Id | null
  lead_name: string | null
  member_ids: Id[]
  progress: number
  description: string | null
  links: { label?: string; url: string }[]
  color: string | null
  open_tasks: number
  done_tasks: number
  received: number | null
  expenses: number | null
  next_milestone: { title: string; due_date: string } | null
  version: number
  milestones?: Milestone[]
  transactions?: Txn[] | null
  shares?: { owner_id: Id; name: string; profit_pct: number }[] | null
  tasks?: Task[]
  meetings?: { id: Id; title: string; starts_at: string }[]
  ideas?: { id: Id; title: string; status: string }[]
  undistributed?: number | null
}

export interface FileRec {
  id: Id
  entity_type: string
  entity_id: Id
  kind: 'voice' | 'image' | 'document' | 'other'
  path: string
  name: string | null
  mime: string | null
  size: number | null
  duration_ms: number | null
  waveform: number[] | null
  transcript: string | null
  transcript_status: 'none' | 'pending' | 'done' | 'failed'
  transcript_lang: string | null
  summary: string | null
  created_by: Id | null
  created_by_name: string | null
  created_by_color: string | null
  created_at: string
  listened_by: { member_id: Id; name: string; at: string }[]
  heard_by_me: boolean
  version: number
}

export interface Comment {
  id: Id
  entity_type: string
  entity_id: Id
  body: string | null
  voice_file_id: Id | null
  voice: FileRec | null
  created_by: Id
  author_name: string
  author_color: string | null
  created_at: string
}

export type IdeaStatus = 'new' | 'discussing' | 'researching' | 'validated' | 'planned' | 'building' | 'launched' | 'parked' | 'rejected'

export interface Idea {
  id: Id
  number: number | null
  title: string
  summary: string | null
  body: string | null
  type: 'app' | 'saas' | 'product' | 'business' | 'research' | 'strategy' | 'improvement'
  category_id: Id | null
  category_name: string | null
  category_color: string | null
  status: IdeaStatus
  priority: 'low' | 'medium' | 'high' | null
  impact: number | null
  confidence: number | null
  ease: number | null
  ice: number | null
  potential_revenue: number | null
  effort: string | null
  links: { label?: string; url: string }[]
  tags: string[]
  pinned: boolean
  author_id: Id | null
  author_name: string | null
  author_color: string | null
  voice_count: number
  unheard: number
  voice_ms: number
  comment_count: number
  score: number
  my_vote: number | null
  converted_project_id: Id | null
  project_name: string | null
  created_at: string
  updated_at: string
  version: number
  files?: FileRec[]
  comments?: Comment[]
  votes?: { member_id: Id; name: string; value: number }[]
  tasks?: Task[]
  docs?: { id: Id; title: string; kind: string }[]
}

export interface ChecklistItem {
  text: string
  done: boolean
}

export interface Task {
  id: Id
  title: string
  notes: string | null
  status: 'todo' | 'doing' | 'done'
  priority: 'low' | 'medium' | 'high' | 'urgent'
  due_date: string | null
  assignee_id: Id | null
  assignee_name: string | null
  assignee_color: string | null
  project_id: Id | null
  project_name: string | null
  idea_id: Id | null
  idea_title: string | null
  goal_id: Id | null
  goal_title: string | null
  meeting_id: Id | null
  meeting_title: string | null
  checklist: ChecklistItem[]
  repeat: 'none' | 'daily' | 'weekly' | 'monthly'
  sort: number
  completed_at: string | null
  comment_count: number
  overdue: boolean
  created_at: string
  version: number
}

export interface Goal {
  id: Id
  title: string
  description: string | null
  metric: 'manual' | 'revenue' | 'profit' | 'sales_count' | 'new_clients' | 'projects_delivered'
  target?: number
  current_manual: number
  current: number | null
  unit: string | null
  start_date: string
  end_date: string
  owner_member_id: Id | null
  owner_name: string | null
  status: 'active' | 'achieved' | 'missed' | 'archived'
  pct: number
  days_left: number
  elapsed_pct: number
  open_tasks: number
  version: number
}

export interface Meeting {
  id: Id
  title: string
  starts_at: string
  ends_at: string | null
  location: string | null
  agenda: string | null
  notes: string | null
  attendee_ids: Id[]
  attendees: { id: Id; name: string; color: string }[]
  project_id: Id | null
  project_name: string | null
  decision_count: number
  task_count: number
  voice_count: number
  version: number
  decisions?: Decision[]
  tasks?: Task[]
  files?: FileRec[]
  comments?: Comment[]
}

export interface Decision {
  id: Id
  meeting_id: Id | null
  meeting_title?: string | null
  title: string
  details: string | null
  decided_on: string
  created_by_name: string | null
  version: number
}

export interface Doc {
  id: Id
  title: string
  kind: 'strategy' | 'roadmap' | 'dev_plan' | 'sop' | 'note'
  status: 'draft' | 'active' | 'archived'
  body?: string | null
  excerpt?: string
  idea_id: Id | null
  idea_title?: string | null
  project_id: Id | null
  project_name?: string | null
  updated_by_name: string | null
  created_by_name?: string | null
  updated_at: string
  version: number
  comments?: Comment[]
}

export interface CalEvent {
  type: 'meeting' | 'task' | 'deadline' | 'milestone' | 'bill' | 'loan' | 'goal'
  id: Id
  title: string
  date: string
  time?: string
  done?: boolean
  priority?: string
  amount?: number | null
  assignee_name?: string | null
  link: string
}

export interface Activity {
  id: number
  entity_type: string
  entity_id: Id
  action: 'create' | 'update' | 'delete' | 'void' | 'restore'
  at: string
  actor_id: Id | null
  actor_name: string | null
  actor_color: string | null
  title: string | null
  kind: TxnKind | null
  amount: number | null
  status: string | null
  from_status: string | null
  link: string
}

export interface Notification {
  id: Id
  kind: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
  actor_name: string | null
  actor_color: string | null
}

export interface SearchHit {
  type: string
  id: Id
  title: string
  subtitle?: string
  amount?: number
  kind?: string
  link: string
}

export interface Dashboard {
  money?: MoneyOverview
  series?: { month: string; income: number; expenses: number }[]
  ideas?: { recent: Idea[]; new_this_week: number; total: number; by_status: Record<string, number>; unheard: number }
  my_tasks?: Task[]
  goals?: Goal[]
  projects?: { active: Project[]; counts: Record<string, number> }
  attention: { kind: string; amount?: number; count?: number; overdue?: number; link: string }[]
  upcoming: CalEvent[]
  activity: Activity[]
}
