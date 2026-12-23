-- Company OS: session, setup, company settings, people, accounts, categories.
-- Every API function takes one jsonb argument `p` and returns jsonb.

create or replace function app.company_json(c uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select to_jsonb(x) from app.companies x where x.id = c
$$;

create or replace function app.current_rule(c uuid, d date default current_date) returns uuid
language sql stable security definer set search_path = app, public as $$
  select id from app.share_rules where company_id = c and effective_from <= d
  order by effective_from desc limit 1
$$;

create or replace function app.bootstrap(c uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select jsonb_build_object(
    'company', app.company_json(c),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'full_name', m.full_name, 'email', m.email, 'title', m.title, 'phone', m.phone,
        'color', m.color, 'avatar_path', m.avatar_path, 'status', m.status, 'role_id', m.role_id,
        'role_name', r.name, 'last_seen_at', m.last_seen_at, 'version', m.version,
        'owner_id', (select o.id from app.owners o where o.member_id = m.id)
      ) order by m.created_at)
      from app.members m left join app.roles r on r.id = m.role_id where m.company_id = c), '[]'),
    'roles', coalesce((select jsonb_agg(to_jsonb(r) order by r.is_system desc, r.name) from app.roles r where r.company_id = c), '[]'),
    'owners', coalesce((
      select jsonb_agg(to_jsonb(o) || jsonb_build_object(
        'ownership_pct', l.ownership_pct, 'profit_pct', l.profit_pct) order by o.status, o.created_at)
      from app.owners o
      left join app.share_rule_lines l on l.owner_id = o.id and l.rule_id = app.current_rule(c)
      where o.company_id = c), '[]'),
    'accounts', coalesce((select jsonb_agg(to_jsonb(a) order by a.is_archived, a.sort, a.created_at) from app.money_accounts a where a.company_id = c), '[]'),
    'categories', coalesce((select jsonb_agg(to_jsonb(k) order by k.kind, k.is_archived, k.sort, k.name) from app.categories k where k.company_id = c), '[]')
  )
$$;

create or replace function public.session(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  m app.members;
  em text := lower(nullif(auth.jwt()->>'email', ''));
begin
  if auth.uid() is null then
    return jsonb_build_object('authenticated', false);
  end if;
  select * into m from app.members where user_id = auth.uid();
  if m.id is null and em is not null then
    update app.members set user_id = auth.uid(), status = 'active'
    where id = (select id from app.members where lower(email) = em and user_id is null and status = 'invited' limit 1)
    returning * into m;
  end if;
  if m.id is null then
    return jsonb_build_object('authenticated', true, 'member', null,
      'can_setup', not exists (select 1 from app.companies));
  end if;
  if m.status <> 'active' then
    return jsonb_build_object('authenticated', true, 'member', null, 'disabled', true, 'can_setup', false);
  end if;
  update app.members set last_seen_at = now() where id = m.id
    and (last_seen_at is null or last_seen_at < now() - interval '5 minutes');
  return jsonb_build_object(
    'authenticated', true,
    'member', to_jsonb(m),
    'permissions', to_jsonb(app.perms())
  ) || app.bootstrap(m.company_id);
end $$;

create or replace function app.default_roles(c uuid) returns void
language sql security definer set search_path = app, public as $$
  insert into app.roles (company_id, name, description, permissions, is_system) values
    (c, 'Admin', 'Everything, including people, roles and security', array['*'], true),
    (c, 'Owner', 'Everything except managing people and roles',
       array['finance.*', 'projects.*', 'ideas.*', 'plan.*', 'settings.manage', 'audit.view'], true),
    (c, 'Manager', 'Projects, ideas and planning. No money.', array['projects.*', 'ideas.*', 'plan.*'], true),
    (c, 'Accountant', 'Money only', array['finance.*', 'projects.view'], true),
    (c, 'Team member', 'Assigned work, ideas and tasks', array['projects.view', 'ideas.*', 'plan.*'], true),
    (c, 'Viewer', 'Read-only access', array['finance.view', 'projects.view', 'ideas.view', 'plan.view'], true);
$$;

create or replace function app.default_categories(c uuid) returns void
language sql security definer set search_path = app, public as $$
  insert into app.categories (company_id, kind, name, color, sort) values
    (c, 'income', 'Project payment', '#17775A', 1),
    (c, 'income', 'Product sale', '#2E7D8C', 2),
    (c, 'income', 'Subscription', '#4C6FD6', 3),
    (c, 'income', 'Maintenance', '#7A5BC7', 4),
    (c, 'income', 'Other income', '#6B7280', 9),
    (c, 'expense', 'Hosting and servers', '#B0243A', 1),
    (c, 'expense', 'Domains', '#C4512E', 2),
    (c, 'expense', 'Software and tools', '#B26B12', 3),
    (c, 'expense', 'Salaries', '#8A3FA0', 4),
    (c, 'expense', 'Freelancers', '#5B4BC4', 5),
    (c, 'expense', 'Marketing', '#C23C78', 6),
    (c, 'expense', 'Office and rent', '#3E6C8F', 7),
    (c, 'expense', 'Internet and phone', '#2D7F86', 8),
    (c, 'expense', 'Equipment', '#59705A', 9),
    (c, 'expense', 'Travel', '#8C6A3F', 10),
    (c, 'expense', 'Bank and payment fees', '#6E6A8A', 11),
    (c, 'expense', 'Taxes', '#7C4A4A', 12),
    (c, 'expense', 'Other expense', '#6B7280', 99),
    (c, 'idea', 'Mobile app', '#4C6FD6', 1),
    (c, 'idea', 'SaaS', '#17775A', 2),
    (c, 'idea', 'Web', '#2E7D8C', 3),
    (c, 'idea', 'AI', '#7A5BC7', 4),
    (c, 'idea', 'Internal tool', '#B26B12', 5),
    (c, 'idea', 'Marketing', '#C23C78', 6);
$$;

-- First-run setup: creates the company, roles, the caller as Admin, owners and
-- their shares, money accounts with opening balances, and default categories.
create or replace function public.setup_company(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  c uuid;
  me uuid;
  admin_role uuid;
  owner_role uuid;
  rule uuid;
  o jsonb;
  a jsonb;
  own_id uuid;
  mid uuid;
  aid uuid;
  sum_own numeric := 0;
  sum_profit numeric := 0;
  colors text[] := array['#3B54D9', '#17775A', '#B26B12', '#B0243A', '#7A5BC7', '#2E7D8C'];
  i int := 0;
  opening date := coalesce(nullif(p->>'opening_date', '')::date, current_date);
  em text := lower(nullif(auth.jwt()->>'email', ''));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from app.members where user_id = auth.uid()) then
    raise exception 'You already belong to a company';
  end if;
  if exists (select 1 from app.companies) and coalesce(current_setting('app.allow_multi_company', true), 'off') <> 'on' then
    raise exception 'This workspace is already set up. Ask an owner to invite you.';
  end if;
  if coalesce(trim(p->'company'->>'name'), '') = '' then raise exception 'Enter your company name'; end if;
  if coalesce(trim(p->'me'->>'full_name'), '') = '' then raise exception 'Enter your name'; end if;
  if jsonb_array_length(coalesce(p->'owners', '[]')) = 0 then raise exception 'Add at least one owner'; end if;

  for o in select * from jsonb_array_elements(p->'owners') loop
    sum_own := sum_own + coalesce((o->>'ownership_pct')::numeric, 0);
    sum_profit := sum_profit + coalesce((o->>'profit_pct')::numeric, 0);
  end loop;
  if abs(sum_own - 100) > 0.001 then raise exception 'Ownership shares must add up to 100%% (now %)', sum_own; end if;
  if abs(sum_profit - 100) > 0.001 then raise exception 'Profit shares must add up to 100%% (now %)', sum_profit; end if;

  insert into app.companies (name, legal_name, base_currency, fiscal_year_start, number_format, default_reserve_pct, timezone,
                             require_distribution_approval)
  values (
    trim(p->'company'->>'name'),
    nullif(p->'company'->>'legal_name', ''),
    coalesce(nullif(p->'company'->>'base_currency', ''), 'PKR'),
    coalesce((p->'company'->>'fiscal_year_start')::int, 7),
    coalesce(nullif(p->'company'->>'number_format', ''), 'intl'),
    coalesce((p->'company'->>'default_reserve_pct')::numeric, 10),
    coalesce(nullif(p->'company'->>'timezone', ''), 'Asia/Karachi'),
    coalesce((p->'company'->>'require_distribution_approval')::boolean, false))
  returning id into c;

  perform app.default_roles(c);
  select id into admin_role from app.roles where company_id = c and name = 'Admin';
  select id into owner_role from app.roles where company_id = c and name = 'Owner';

  insert into app.members (company_id, user_id, email, full_name, title, phone, role_id, status, color)
  values (c, auth.uid(), em, trim(p->'me'->>'full_name'), nullif(p->'me'->>'title', ''),
          nullif(p->'me'->>'phone', ''), admin_role, 'active', colors[1])
  returning id into me;

  insert into app.share_rules (company_id, effective_from, note, created_by)
  values (c, coalesce(nullif(p->>'shares_from', '')::date, date '2000-01-01'), 'Initial shares', me)
  returning id into rule;

  for o in select * from jsonb_array_elements(p->'owners') loop
    i := i + 1;
    mid := null;
    if coalesce((o->>'is_me')::boolean, false) then
      mid := me;
    elsif nullif(trim(o->>'email'), '') is not null then
      insert into app.members (company_id, email, full_name, role_id, status, color, created_by)
      values (c, lower(trim(o->>'email')), trim(o->>'name'), owner_role, 'invited', colors[1 + (i - 1) % 6], me)
      returning id into mid;
    end if;
    insert into app.owners (company_id, member_id, name, email, color, joined_on, created_by)
    values (c, mid, trim(o->>'name'), nullif(lower(trim(o->>'email')), ''), colors[1 + (i - 1) % 6],
            opening, me)
    returning id into own_id;
    insert into app.share_rule_lines (rule_id, owner_id, ownership_pct, profit_pct)
    values (rule, own_id, coalesce((o->>'ownership_pct')::numeric, 0), coalesce((o->>'profit_pct')::numeric, 0));
  end loop;

  perform app.default_categories(c);

  i := 0;
  for a in select * from jsonb_array_elements(coalesce(p->'accounts', '[]')) loop
    i := i + 1;
    if coalesce(trim(a->>'name'), '') = '' then continue; end if;
    insert into app.money_accounts (company_id, name, type, currency, sort, created_by)
    values (c, trim(a->>'name'), coalesce(nullif(a->>'type', ''), 'bank'), coalesce(nullif(a->>'currency', ''), 'PKR'), i, me)
    returning id into aid;
    if coalesce((a->>'opening_balance')::bigint, 0) > 0 then
      perform app.insert_txn(c, jsonb_build_object(
        'kind', 'opening', 'txn_date', opening, 'amount', (a->>'opening_balance')::bigint,
        'account_id', aid, 'title', 'Opening balance'));
    end if;
  end loop;

  return public.session('{}');
end $$;

-- ───────────────────────────── company settings

create or replace function public.update_company(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('settings.manage');
begin
  p := app.clean(p);
  if p ? 'default_reserve_pct' and ((p->>'default_reserve_pct')::numeric < 0 or (p->>'default_reserve_pct')::numeric > 100) then
    raise exception 'Reserve must be between 0 and 100%%';
  end if;
  if p ? 'require_distribution_approval' and not app.has_perm('people.manage') then
    raise exception 'Only an admin can change approval rules';
  end if;
  update app.companies x set
    name = coalesce(nullif(trim(p->>'name'), ''), x.name),
    legal_name = case when p ? 'legal_name' then p->>'legal_name' else x.legal_name end,
    logo_path = case when p ? 'logo_path' then p->>'logo_path' else x.logo_path end,
    address = case when p ? 'address' then p->>'address' else x.address end,
    phone = case when p ? 'phone' then p->>'phone' else x.phone end,
    email = case when p ? 'email' then p->>'email' else x.email end,
    website = case when p ? 'website' then p->>'website' else x.website end,
    reg_no = case when p ? 'reg_no' then p->>'reg_no' else x.reg_no end,
    fiscal_year_start = coalesce((p->>'fiscal_year_start')::int, x.fiscal_year_start),
    timezone = coalesce(p->>'timezone', x.timezone),
    number_format = coalesce(p->>'number_format', x.number_format),
    default_reserve_pct = coalesce((p->>'default_reserve_pct')::numeric, x.default_reserve_pct),
    require_distribution_approval = coalesce((p->>'require_distribution_approval')::boolean, x.require_distribution_approval),
    settings = case when p ? 'settings' then x.settings || (p->'settings') else x.settings end
  where x.id = c;
  return app.company_json(c);
end $$;

-- ───────────────────────────── people: members, roles, owners, shares

create or replace function public.save_member(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  c uuid := app.cid();
  mid uuid := nullif(p->>'id', '')::uuid;
  self boolean := mid is not null and mid = app.me_id();
  admins int;
begin
  p := app.clean(p);
  if not self and not app.has_perm('people.manage') then
    raise exception 'You don''t have permission to manage people';
  end if;
  if self and not app.has_perm('people.manage') then
    -- people can edit their own profile, not their role or status
    p := p - 'role_id' - 'status' - 'email';
  end if;
  if mid is null then
    if coalesce(trim(p->>'email'), '') = '' then raise exception 'Enter an email to invite'; end if;
    if exists (select 1 from app.members where company_id = c and lower(email) = lower(trim(p->>'email'))) then
      raise exception 'Someone with this email is already in the team';
    end if;
    p := p || jsonb_build_object('email', lower(trim(p->>'email')), 'status', 'invited');
  end if;
  if p ? 'role_id' and not exists (select 1 from app.roles where id = (p->>'role_id')::uuid and company_id = c) then
    raise exception 'Choose a valid role';
  end if;
  mid := app.save_row('members', p, array['full_name', 'title', 'phone', 'avatar_path', 'color', 'role_id', 'status', 'email']);
  select count(*) into admins from app.members m join app.roles r on r.id = m.role_id
    where m.company_id = c and m.status = 'active' and '*' = any(r.permissions);
  if admins = 0 then raise exception 'At least one active admin is required'; end if;
  return (select to_jsonb(m) from app.members m where m.id = mid);
end $$;

create or replace function public.save_role(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('people.manage'); rid uuid;
begin
  p := app.clean(p);
  if (p->>'id') is not null and exists (select 1 from app.roles where id = (p->>'id')::uuid and is_system and name = 'Admin') then
    raise exception 'The Admin role can''t be changed';
  end if;
  rid := app.save_row('roles', p, array['name', 'description', 'permissions']);
  return (select to_jsonb(r) from app.roles r where r.id = rid);
end $$;

create or replace function public.delete_role(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('people.manage'); rid uuid := (p->>'id')::uuid;
begin
  if exists (select 1 from app.roles where id = rid and is_system) then raise exception 'Built-in roles can''t be deleted'; end if;
  if exists (select 1 from app.members where role_id = rid) then raise exception 'Move people out of this role first'; end if;
  delete from app.roles where id = rid and company_id = c;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.save_owner(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('people.manage'); oid uuid;
begin
  p := app.clean(p);
  if (p->>'member_id') is not null and not exists (select 1 from app.members where id = (p->>'member_id')::uuid and company_id = c) then
    raise exception 'Choose a valid team member';
  end if;
  if p->>'status' = 'inactive' and (p->>'id') is not null then
    if exists (select 1 from app.share_rule_lines l where l.owner_id = (p->>'id')::uuid
               and l.rule_id = app.current_rule(c) and (l.profit_pct > 0 or l.ownership_pct > 0)) then
      raise exception 'Set this owner''s shares to 0%% with a new share rule before deactivating';
    end if;
  end if;
  oid := app.save_row('owners', p, array['member_id', 'name', 'title', 'email', 'phone', 'color', 'avatar_path',
                                          'payout_note', 'joined_on', 'left_on', 'status', 'notes']);
  return (select to_jsonb(o) from app.owners o where o.id = oid);
end $$;

-- New version of the sharing rule, effective from a date. Past distributions keep their own percentages.
create or replace function public.set_share_rule(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  c uuid := app.require('people.manage');
  d date := coalesce(nullif(p->>'effective_from', '')::date, current_date);
  rid uuid;
  ln jsonb;
  so numeric := 0; sp numeric := 0;
begin
  for ln in select * from jsonb_array_elements(coalesce(p->'lines', '[]')) loop
    if not exists (select 1 from app.owners where id = (ln->>'owner_id')::uuid and company_id = c) then
      raise exception 'Unknown owner in share rule';
    end if;
    so := so + coalesce((ln->>'ownership_pct')::numeric, 0);
    sp := sp + coalesce((ln->>'profit_pct')::numeric, 0);
  end loop;
  if abs(so - 100) > 0.001 then raise exception 'Ownership shares must add up to 100%% (now %)', so; end if;
  if abs(sp - 100) > 0.001 then raise exception 'Profit shares must add up to 100%% (now %)', sp; end if;
  select id into rid from app.share_rules where company_id = c and effective_from = d;
  if rid is null then
    insert into app.share_rules (company_id, effective_from, note, created_by)
    values (c, d, nullif(p->>'note', ''), app.me_id()) returning id into rid;
  else
    update app.share_rules set note = nullif(p->>'note', '') where id = rid;
    delete from app.share_rule_lines where rule_id = rid;
  end if;
  insert into app.share_rule_lines (rule_id, owner_id, ownership_pct, profit_pct)
  select rid, (l->>'owner_id')::uuid, coalesce((l->>'ownership_pct')::numeric, 0), coalesce((l->>'profit_pct')::numeric, 0)
  from jsonb_array_elements(p->'lines') l;
  perform app.touch(c, 'share_rules', rid);
  return public.list_share_rules('{}');
end $$;

create or replace function public.list_share_rules(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'effective_from', r.effective_from, 'note', r.note, 'created_at', r.created_at,
    'created_by_name', app.member_name(r.created_by),
    'is_current', r.id = app.current_rule(r.company_id),
    'lines', (select jsonb_agg(jsonb_build_object('owner_id', l.owner_id, 'name', o.name, 'color', o.color,
                'ownership_pct', l.ownership_pct, 'profit_pct', l.profit_pct) order by o.created_at)
              from app.share_rule_lines l join app.owners o on o.id = l.owner_id where l.rule_id = r.id)
  ) order by r.effective_from desc), '[]')
  from app.share_rules r where r.company_id = app.require('finance.view')
$$;

-- ───────────────────────────── money accounts and categories

create or replace function public.save_account(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('settings.manage'); aid uuid; isnew boolean := nullif(p->>'id', '') is null;
begin
  p := app.clean(p);
  aid := app.save_row('money_accounts', p, array['name', 'type', 'currency', 'number_hint', 'color', 'notes', 'is_archived', 'sort']);
  if isnew and coalesce((p->>'opening_balance')::bigint, 0) > 0 then
    perform app.insert_txn(c, jsonb_build_object(
      'kind', 'opening', 'txn_date', coalesce(nullif(p->>'opening_date', '')::date, current_date),
      'amount', (p->>'opening_balance')::bigint, 'account_id', aid, 'title', 'Opening balance'));
  end if;
  return (select to_jsonb(a) from app.money_accounts a where a.id = aid);
end $$;

create or replace function public.save_category(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.cid(); kid uuid;
begin
  p := app.clean(p);
  if coalesce(p->>'kind', (select kind from app.categories where id = (p->>'id')::uuid)) = 'idea' then
    perform app.require('ideas.edit');
  else
    perform app.require('settings.manage');
  end if;
  if (p->>'id') is not null then p := p - 'kind'; end if;
  begin
    kid := app.save_row('categories', p, array['kind', 'name', 'color', 'icon', 'is_archived', 'sort']);
  exception when unique_violation then
    raise exception 'A category with this name already exists';
  end;
  return (select to_jsonb(k) from app.categories k where k.id = kid);
end $$;

-- ───────────────────────────── audit

create or replace function public.list_audit(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
    select a.id, a.entity_type, a.entity_id, a.action, a.at, a.before, a.after,
           app.member_name(a.actor_id) as actor_name, a.actor_id
    from app.audit_log a
    where a.company_id = app.require('audit.view')
      and ((p->>'entity_type') is null or a.entity_type = p->>'entity_type')
      and ((p->>'entity_id') is null or a.entity_id = (p->>'entity_id')::uuid)
      and ((p->>'before') is null or a.id < (p->>'before')::bigint)
    order by a.at desc, a.id desc
    limit least(coalesce((p->>'limit')::int, 50), 200)
  ) x
$$;
