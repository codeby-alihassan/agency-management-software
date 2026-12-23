-- Company OS: core schema.
-- Portable: runs on Supabase Postgres and on PGlite (local mode).
-- Money is always stored as bigint in minor units (paisa / cents).

create schema if not exists app;

-- ───────────────────────────── companies, people, permissions

create table app.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  legal_name text,
  logo_path text,
  address text,
  phone text,
  email text,
  website text,
  reg_no text,
  base_currency text not null default 'PKR',
  fiscal_year_start int not null default 7 check (fiscal_year_start between 1 and 12),
  timezone text not null default 'Asia/Karachi',
  number_format text not null default 'intl' check (number_format in ('intl', 'lakh')),
  default_reserve_pct numeric(6,2) not null default 10 check (default_reserve_pct between 0 and 100),
  require_distribution_approval boolean not null default false,
  settings jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1
);

create table app.roles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  name text not null,
  description text,
  permissions text[] not null default '{}',
  is_system boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  unique (company_id, name)
);

create table app.members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  user_id uuid unique,
  email text,
  full_name text not null check (length(trim(full_name)) > 0),
  title text,
  phone text,
  avatar_path text,
  color text,
  role_id uuid references app.roles(id),
  status text not null default 'active' check (status in ('invited', 'active', 'disabled')),
  last_seen_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1
);
create unique index members_company_email on app.members (company_id, lower(email)) where email is not null;

create table app.owners (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  member_id uuid unique references app.members(id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  title text,
  email text,
  phone text,
  color text,
  avatar_path text,
  payout_note text,
  joined_on date,
  left_on date,
  status text not null default 'active' check (status in ('active', 'inactive')),
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1
);

create table app.share_rules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  effective_from date not null,
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  unique (company_id, effective_from)
);

create table app.share_rule_lines (
  rule_id uuid not null references app.share_rules(id) on delete cascade,
  owner_id uuid not null references app.owners(id) on delete cascade,
  ownership_pct numeric(7,4) not null check (ownership_pct between 0 and 100),
  profit_pct numeric(7,4) not null check (profit_pct between 0 and 100),
  primary key (rule_id, owner_id)
);

-- ───────────────────────────── money setup

create table app.money_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  type text not null default 'bank' check (type in ('cash', 'bank', 'wallet', 'online', 'other')),
  currency text not null default 'PKR',
  number_hint text,
  color text,
  notes text,
  is_archived boolean not null default false,
  sort int not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1
);

create table app.categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  kind text not null check (kind in ('income', 'expense', 'idea')),
  name text not null check (length(trim(name)) > 0),
  color text,
  icon text,
  is_archived boolean not null default false,
  sort int not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  unique (company_id, kind, name)
);

-- Chart of accounts used by the double-entry journal. Keys look like
-- 'money:<id>', 'income:<category id>', 'owner_payable:<owner id>', 'reserve'.
create table app.ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  key text not null,
  kind text not null check (kind in ('asset', 'liability', 'equity', 'income', 'expense')),
  created_at timestamptz not null default now(),
  unique (company_id, key)
);

-- ───────────────────────────── clients, products, projects

create table app.clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  company_name text,
  email text,
  phone text,
  country text,
  city text,
  source text,
  notes text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);

create table app.products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text,
  pricing_model text not null default 'one_time' check (pricing_model in ('one_time', 'subscription', 'custom')),
  price bigint check (price >= 0),
  currency text not null default 'PKR',
  status text not null default 'active' check (status in ('active', 'retired')),
  color text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);

create table app.projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  number int,
  name text not null check (length(trim(name)) > 0),
  client_id uuid references app.clients(id),
  product_id uuid references app.products(id),
  type text not null default 'custom' check (type in ('custom', 'product', 'saas', 'maintenance', 'internal')),
  status text not null default 'active' check (status in
    ('lead', 'proposal', 'negotiation', 'planned', 'active', 'on_hold', 'delivered', 'maintenance', 'closed', 'lost')),
  contract_value bigint check (contract_value >= 0),
  currency text not null default 'PKR',
  probability int check (probability between 0 and 100),
  start_date date,
  deadline date,
  delivered_on date,
  lead_member_id uuid references app.members(id) on delete set null,
  member_ids uuid[] not null default '{}',
  progress int not null default 0 check (progress between 0 and 100),
  description text,
  links jsonb not null default '[]',
  color text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);

create table app.project_shares (
  project_id uuid not null references app.projects(id) on delete cascade,
  owner_id uuid not null references app.owners(id) on delete cascade,
  profit_pct numeric(7,4) not null check (profit_pct between 0 and 100),
  primary key (project_id, owner_id)
);

create table app.milestones (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  project_id uuid not null references app.projects(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  amount bigint not null default 0 check (amount >= 0),
  due_date date,
  sort int not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);

-- ───────────────────────────── loans, bills, distributions, transactions

create table app.loans (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  direction text not null check (direction in ('borrowed', 'lent')),
  party_name text not null check (length(trim(party_name)) > 0),
  owner_id uuid references app.owners(id),
  phone text,
  start_date date,
  due_date date,
  notes text,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1
);

create table app.bills (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  amount bigint not null check (amount > 0),
  category_id uuid references app.categories(id),
  account_id uuid references app.money_accounts(id),
  project_id uuid references app.projects(id),
  due_date date not null,
  repeat text not null default 'none' check (repeat in ('none', 'weekly', 'monthly', 'quarterly', 'yearly')),
  remind_days int not null default 3 check (remind_days between 0 and 60),
  status text not null default 'open' check (status in ('open', 'done')),
  notes text,
  last_txn_id uuid,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);

create table app.distributions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  number int,
  title text,
  scope text not null default 'all' check (scope in ('all', 'project', 'period', 'custom')),
  project_id uuid references app.projects(id),
  period_from date,
  period_to date,
  income bigint not null default 0,
  expenses bigint not null default 0,
  adjustments bigint not null default 0,
  net bigint not null check (net > 0),
  reserve_amount bigint not null default 0 check (reserve_amount >= 0),
  distributable bigint not null check (distributable >= 0),
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'void')),
  approvals uuid[] not null default '{}',
  notes text,
  confirmed_at timestamptz,
  voided_at timestamptz,
  void_reason text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  check (reserve_amount + distributable = net)
);

create table app.distribution_shares (
  distribution_id uuid not null references app.distributions(id) on delete cascade,
  owner_id uuid not null references app.owners(id),
  pct numeric(7,4) not null,
  share bigint not null check (share >= 0),
  advance_deducted bigint not null default 0 check (advance_deducted >= 0),
  payable bigint not null check (payable >= 0),
  primary key (distribution_id, owner_id),
  check (share = advance_deducted + payable)
);

create table app.transactions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  number int,
  kind text not null check (kind in (
    'income', 'expense',
    'loan_in', 'loan_repay', 'credit_out', 'credit_back',
    'owner_invest', 'owner_advance', 'capital_return', 'payout',
    'transfer', 'reserve_add', 'reserve_release', 'opening')),
  txn_date date not null,
  amount bigint not null check (amount > 0),
  currency text not null default 'PKR',
  fx_rate numeric(18,8) not null default 1 check (fx_rate > 0),
  base_amount bigint not null check (base_amount > 0),
  account_id uuid references app.money_accounts(id),
  to_account_id uuid references app.money_accounts(id),
  category_id uuid references app.categories(id),
  project_id uuid references app.projects(id),
  client_id uuid references app.clients(id),
  product_id uuid references app.products(id),
  milestone_id uuid references app.milestones(id),
  owner_id uuid references app.owners(id),
  loan_id uuid references app.loans(id),
  bill_id uuid references app.bills(id),
  distribution_ref uuid references app.distributions(id),
  title text,
  notes text,
  reference text,
  tags text[] not null default '{}',
  status text not null default 'posted' check (status in ('posted', 'void')),
  void_reason text,
  settled_in uuid references app.distributions(id),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  version int not null default 1
);
create index transactions_company_date on app.transactions (company_id, txn_date desc, created_at desc);
create index transactions_project on app.transactions (project_id);
create index transactions_owner on app.transactions (owner_id);
create index transactions_loan on app.transactions (loan_id);
create index transactions_settled on app.transactions (settled_in);

create table app.journal_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  txn_id uuid references app.transactions(id) on delete cascade,
  distribution_id uuid references app.distributions(id) on delete cascade,
  entry_date date not null,
  memo text,
  created_at timestamptz not null default now(),
  check ((txn_id is null) <> (distribution_id is null))
);
create index journal_entries_txn on app.journal_entries (txn_id);
create index journal_entries_dist on app.journal_entries (distribution_id);

-- amount > 0 is a debit, amount < 0 is a credit. Every entry must sum to zero.
create table app.journal_lines (
  id bigserial primary key,
  entry_id uuid not null references app.journal_entries(id) on delete cascade,
  account_id uuid not null references app.ledger_accounts(id),
  amount bigint not null check (amount <> 0)
);
create index journal_lines_entry on app.journal_lines (entry_id);
create index journal_lines_account on app.journal_lines (account_id);

-- ───────────────────────────── ideas, files, comments

create table app.ideas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  number int,
  title text not null check (length(trim(title)) > 0),
  summary text,
  body text,
  type text not null default 'app' check (type in ('app', 'saas', 'product', 'business', 'research', 'strategy', 'improvement')),
  category_id uuid references app.categories(id),
  status text not null default 'new' check (status in
    ('new', 'discussing', 'researching', 'validated', 'planned', 'building', 'launched', 'parked', 'rejected')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  impact int check (impact between 1 and 10),
  confidence int check (confidence between 1 and 10),
  ease int check (ease between 1 and 10),
  potential_revenue bigint check (potential_revenue >= 0),
  effort text,
  links jsonb not null default '[]',
  tags text[] not null default '{}',
  pinned boolean not null default false,
  author_id uuid references app.members(id) on delete set null,
  converted_project_id uuid references app.projects(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);

create table app.idea_votes (
  idea_id uuid not null references app.ideas(id) on delete cascade,
  member_id uuid not null references app.members(id) on delete cascade,
  value int not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (idea_id, member_id)
);

-- Voice notes, receipts, attachments. Attach to any record by (entity_type, entity_id).
create table app.files (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  kind text not null default 'document' check (kind in ('voice', 'image', 'document', 'other')),
  path text not null,
  name text,
  mime text,
  size bigint,
  duration_ms int,
  waveform jsonb,
  transcript text,
  transcript_status text not null default 'none' check (transcript_status in ('none', 'pending', 'done', 'failed')),
  transcript_lang text,
  summary text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);
create index files_entity on app.files (entity_type, entity_id);

create table app.file_listens (
  file_id uuid not null references app.files(id) on delete cascade,
  member_id uuid not null references app.members(id) on delete cascade,
  listened_at timestamptz not null default now(),
  primary key (file_id, member_id)
);

create table app.comments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  body text,
  voice_file_id uuid references app.files(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz,
  check (coalesce(length(trim(body)), 0) > 0 or voice_file_id is not null)
);
create index comments_entity on app.comments (entity_type, entity_id);

-- ───────────────────────────── planning

create table app.goals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text,
  metric text not null default 'manual' check (metric in ('manual', 'revenue', 'profit', 'sales_count', 'new_clients', 'projects_delivered')),
  target bigint not null check (target > 0),
  current_manual bigint not null default 0,
  unit text,
  start_date date not null,
  end_date date not null,
  owner_member_id uuid references app.members(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'achieved', 'missed', 'archived')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz,
  check (end_date >= start_date)
);

create table app.meetings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  agenda text,
  notes text,
  attendee_ids uuid[] not null default '{}',
  project_id uuid references app.projects(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);

create table app.tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  notes text,
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  due_date date,
  assignee_id uuid references app.members(id) on delete set null,
  project_id uuid references app.projects(id) on delete set null,
  idea_id uuid references app.ideas(id) on delete set null,
  goal_id uuid references app.goals(id) on delete set null,
  meeting_id uuid references app.meetings(id) on delete set null,
  checklist jsonb not null default '[]',
  repeat text not null default 'none' check (repeat in ('none', 'daily', 'weekly', 'monthly')),
  sort double precision not null default 0,
  completed_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);
create index tasks_company_status on app.tasks (company_id, status, due_date);

create table app.decisions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  meeting_id uuid references app.meetings(id) on delete set null,
  title text not null check (length(trim(title)) > 0),
  details text,
  decided_on date not null default current_date,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);

create table app.docs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  kind text not null default 'strategy' check (kind in ('strategy', 'roadmap', 'dev_plan', 'sop', 'note')),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  body text,
  idea_id uuid references app.ideas(id) on delete set null,
  project_id uuid references app.projects(id) on delete set null,
  updated_by uuid,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  deleted_at timestamptz
);

-- ───────────────────────────── history, notifications, sync

create table app.audit_log (
  id bigserial primary key,
  company_id uuid not null,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  actor_id uuid,
  at timestamptz not null default now(),
  before jsonb,
  after jsonb
);
create index audit_entity on app.audit_log (entity_type, entity_id);
create index audit_company_at on app.audit_log (company_id, at desc);

create table app.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  member_id uuid not null references app.members(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  actor_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_member on app.notifications (member_id, created_at desc);

-- One row per change, used only to tell other devices to refresh (no data inside).
create table app.changes (
  id bigserial primary key,
  company_id uuid not null,
  entity text not null,
  entity_id uuid,
  at timestamptz not null default now()
);

create table app.counters (
  company_id uuid not null references app.companies(id) on delete cascade,
  key text not null,
  value int not null default 0,
  primary key (company_id, key)
);

-- ───────────────────────────── context helpers

create or replace function app.me() returns app.members
language sql stable security definer set search_path = app, public as $$
  select m.* from app.members m where m.user_id = auth.uid() and m.status = 'active' limit 1
$$;

create or replace function app.me_id() returns uuid
language sql stable security definer set search_path = app, public as $$
  select m.id from app.members m where m.user_id = auth.uid() and m.status = 'active' limit 1
$$;

create or replace function app.cid() returns uuid
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid;
begin
  select m.company_id into c from app.members m where m.user_id = auth.uid() and m.status = 'active' limit 1;
  if c is null then
    raise exception 'You are signed out or not a member of this company' using errcode = '28000';
  end if;
  return c;
end $$;

create or replace function app.perms() returns text[]
language sql stable security definer set search_path = app, public as $$
  select coalesce(r.permissions, '{}')
  from app.members m left join app.roles r on r.id = m.role_id
  where m.user_id = auth.uid() and m.status = 'active' limit 1
$$;

create or replace function app.has_perm(perm text) returns boolean
language sql stable security definer set search_path = app, public as $$
  select coalesce(
    '*' = any(p) or perm = any(p) or (split_part(perm, '.', 1) || '.*') = any(p), false)
  from (select app.perms() as p) x
$$;

create or replace function app.require(perm text) returns uuid
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.cid();
begin
  if not app.has_perm(perm) then
    raise exception 'You don''t have permission to do this (%)', perm using errcode = '42501';
  end if;
  return c;
end $$;

create or replace function app.next_no(c uuid, k text) returns int
language plpgsql security definer set search_path = app, public as $$
declare v int;
begin
  insert into app.counters (company_id, key, value) values (c, k, 1)
  on conflict (company_id, key) do update set value = app.counters.value + 1
  returning value into v;
  return v;
end $$;

create or replace function app.touch(c uuid, e text, eid uuid) returns void
language sql security definer set search_path = app, public as $$
  insert into app.changes (company_id, entity, entity_id) values (c, e, eid);
$$;

create or replace function app.notify(c uuid, target uuid, k text, t text, b text, l text) returns void
language plpgsql security definer set search_path = app, public as $$
begin
  if target is null or target = app.me_id() then return; end if;
  insert into app.notifications (company_id, member_id, kind, title, body, link, actor_id)
  values (c, target, k, t, b, l, app.me_id());
  perform app.touch(c, 'notifications', target);
end $$;

-- Notify every active member except the actor (optionally only those with a permission).
create or replace function app.notify_all(c uuid, k text, t text, b text, l text, perm text default null) returns void
language plpgsql security definer set search_path = app, public as $$
declare m record;
begin
  for m in
    select mm.id, r.permissions from app.members mm left join app.roles r on r.id = mm.role_id
    where mm.company_id = c and mm.status = 'active' and mm.id is distinct from app.me_id()
  loop
    if perm is null or '*' = any(m.permissions) or perm = any(m.permissions)
       or (split_part(perm, '.', 1) || '.*') = any(m.permissions) then
      perform app.notify(c, m.id, k, t, b, l);
    end if;
  end loop;
end $$;

-- ───────────────────────────── triggers: versioning + audit + change feed

create or replace function app.bump_version() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end $$;

create or replace function app.track() returns trigger
language plpgsql security definer set search_path = app, public as $$
declare
  n jsonb; o jsonb; act text; c uuid; eid uuid;
begin
  if tg_op = 'DELETE' then
    o := to_jsonb(old); act := 'delete';
  elsif tg_op = 'INSERT' then
    n := to_jsonb(new); act := 'create';
  else
    o := to_jsonb(old); n := to_jsonb(new); act := 'update';
    if (n - 'updated_at' - 'version' - 'last_seen_at') = (o - 'updated_at' - 'version' - 'last_seen_at') then
      return new;
    end if;
    if (n->>'deleted_at') is not null and (o->>'deleted_at') is null then act := 'delete';
    elsif (n->>'deleted_at') is null and (o->>'deleted_at') is not null then act := 'restore';
    elsif n->>'status' = 'void' and o->>'status' is distinct from 'void' then act := 'void';
    end if;
  end if;
  c := coalesce(n->>'company_id', o->>'company_id', n->>'id')::uuid;
  eid := coalesce(n->>'id', o->>'id')::uuid;
  if tg_table_name <> 'members' or act <> 'update' or (n - 'last_seen_at') <> (o - 'last_seen_at') then
    insert into app.audit_log (company_id, entity_type, entity_id, action, actor_id, before, after)
    values (c, tg_table_name, eid, act, app.me_id(), o, n);
  end if;
  insert into app.changes (company_id, entity, entity_id) values (c, tg_table_name, eid);
  if random() < 0.02 then
    delete from app.changes where at < now() - interval '2 days';
  end if;
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'companies', 'roles', 'members', 'owners', 'share_rules', 'money_accounts', 'categories',
    'clients', 'products', 'projects', 'milestones', 'loans', 'bills', 'distributions',
    'transactions', 'ideas', 'files', 'comments', 'goals', 'meetings', 'tasks', 'decisions', 'docs']
  loop
    execute format('create trigger %I before update on app.%I for each row execute function app.bump_version()', t || '_version', t);
    execute format('create trigger %I after insert or update or delete on app.%I for each row execute function app.track()', t || '_track', t);
  end loop;
end $$;

-- Every journal entry must balance (checked at commit).
create or replace function app.check_entry_balanced() returns trigger
language plpgsql as $$
declare s bigint; eid uuid := coalesce(new.entry_id, old.entry_id);
begin
  if exists (select 1 from app.journal_entries where id = eid) then
    select coalesce(sum(amount), 0) into s from app.journal_lines where entry_id = eid;
    if s <> 0 then
      raise exception 'Journal entry % does not balance (off by %)', eid, s;
    end if;
  end if;
  return null;
end $$;

create constraint trigger journal_balanced
  after insert or update or delete on app.journal_lines
  deferrable initially deferred
  for each row execute function app.check_entry_balanced();

-- ───────────────────────────── generic save helper

-- Removes empty strings so '' never reaches date/number columns.
create or replace function app.clean(p jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, case when v = '""'::jsonb then 'null'::jsonb else v end), '{}'::jsonb)
  from jsonb_each(coalesce(p, '{}'::jsonb)) as e(k, v)
$$;

-- Insert or update a row of app.<tbl> from a JSON payload, touching only the
-- listed columns that are present in the payload. Checks optimistic version.
create or replace function app.save_row(tbl text, p jsonb, cols text[]) returns uuid
language plpgsql security definer set search_path = app, public as $$
declare
  rid uuid;
  keys text[];
  c uuid := app.cid();
  ver int;
  n int;
begin
  p := app.clean(p);
  rid := nullif(p->>'id', '')::uuid;
  select array_agg(k) into keys from unnest(cols) as k where p ? k;
  if rid is null then
    rid := gen_random_uuid();
    execute format(
      'insert into app.%I (id, company_id, created_by%s) select $1, $2, $3%s from jsonb_populate_record(null::app.%I, $4) r',
      tbl,
      coalesce((select string_agg(', ' || quote_ident(k), '') from unnest(keys) k), ''),
      coalesce((select string_agg(', r.' || quote_ident(k), '') from unnest(keys) k), ''),
      tbl)
    using rid, c, app.me_id(), p;
  else
    execute format('select version from app.%I where id = $1 and company_id = $2', tbl) into ver using rid, c;
    if ver is null then
      raise exception 'This record no longer exists';
    end if;
    if p ? 'version' and ver <> (p->>'version')::int then
      raise exception 'Someone else changed this just now. Reload it and try again.' using errcode = '40001';
    end if;
    if keys is not null then
      execute format(
        'update app.%I t set (%s) = (select %s from jsonb_populate_record(null::app.%I, $1) r) where t.id = $2 and t.company_id = $3',
        tbl,
        (select string_agg(quote_ident(k), ', ') from unnest(keys) k),
        (select string_agg('r.' || quote_ident(k), ', ') from unnest(keys) k),
        tbl)
      using p, rid, c;
      get diagnostics n = row_count;
      if n = 0 then raise exception 'Record not found'; end if;
    end if;
  end if;
  return rid;
end $$;

-- Member display helper
create or replace function app.member_name(mid uuid) returns text
language sql stable security definer set search_path = app, public as $$
  select full_name from app.members where id = mid
$$;
