-- Notifications for everything, including what you do yourself (a switch in Settings, on by default),
-- and for accounts, categories, roles and company details too.
alter table app.push_prefs add column own boolean not null default true;

create or replace function app.push_counts(a app.audit_log) returns boolean
language sql stable security definer set search_path = app, public as $$
  select a.actor_id is not null
    and a.entity_type in ('transactions', 'distributions', 'loans', 'bills', 'clients', 'products', 'projects', 'milestones',
                          'ideas', 'files', 'comments', 'tasks', 'goals', 'meetings', 'decisions', 'docs', 'owners', 'members',
                          'money_accounts', 'share_rules', 'categories', 'roles', 'companies')
    and not (a.entity_type = 'files' and a.action = 'update')
    and not (a.action = 'update' and exists (select 1 from app.audit_log a2 where a2.entity_type = a.entity_type
             and a2.entity_id = a.entity_id and a2.action = 'create' and a2.at = a.at))
    and not (a.entity_type = 'milestones' and a.action = 'create' and exists (select 1 from app.audit_log a3
             where a3.entity_type = 'projects' and a3.entity_id = (a.after->>'project_id')::uuid
               and a3.action = 'create' and a3.at = a.at))
$$;

create or replace function app.push_item(a app.audit_log) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare
  r jsonb := coalesce(a.after, a.before, '{}'::jsonb);
  st text := a.entity_type;
  sid uuid := a.entity_id;
  ttl text; amt bigint; md text; perm text; sec text; lnk text;
begin
  if a.entity_type in ('files', 'comments') then
    st := r->>'entity_type';
    sid := nullif(r->>'entity_id', '')::uuid;
    ttl := app.entity_title(st, sid);
  else
    ttl := coalesce(a.after->>'title', a.after->>'name', a.after->>'full_name', a.after->>'party_name',
                    a.before->>'title', a.before->>'name', a.before->>'full_name', a.before->>'party_name');
  end if;
  if a.entity_type = 'transactions' and ttl is null then
    select coalesce((select name from app.projects where id = nullif(r->>'project_id', '')::uuid),
                    (select name from app.clients where id = nullif(r->>'client_id', '')::uuid),
                    (select name from app.categories where id = nullif(r->>'category_id', '')::uuid))
      into ttl;
  elsif a.entity_type = 'distributions' and ttl is null then
    ttl := 'Profit split' || coalesce(' #' || (r->>'number'), '');
  end if;

  amt := case a.entity_type
    when 'transactions' then nullif(r->>'base_amount', '')::bigint
    when 'distributions' then nullif(r->>'net', '')::bigint
    when 'bills' then nullif(r->>'amount', '')::bigint
    when 'milestones' then nullif(nullif(r->>'amount', '')::bigint, 0)
  end;

  md := case when a.entity_type = 'owners' then 'finance' when a.entity_type in ('money_accounts', 'share_rules') then 'finance'
             when a.entity_type in ('members', 'categories', 'roles', 'companies') then null else app.module_of(st) end;
  perm := case
    when a.entity_type in ('members', 'roles') then 'people.manage'
    when a.entity_type in ('categories', 'companies') then 'settings.manage'
    when md is not null then md || '.view'
    when a.entity_type in ('files', 'comments') then 'people.manage'
  end;
  sec := case
    when a.entity_type in ('members', 'categories', 'roles', 'companies') then null
    when md = 'finance' then 'money'
    when md = 'ideas' then 'ideas'
    when md = 'projects' or st in ('tasks', 'meetings') then 'work'
    when md = 'plan' then 'plans'
  end;

  lnk := case
    when a.action = 'delete' and a.entity_type not in ('files', 'comments') then '/notifications?tab=activity'
    when st = 'milestones' then coalesce('/projects/' || (select project_id::text from app.milestones where id = sid), '/projects')
    when st = 'bills' then '/money/bills'
    when st = 'owners' then '/money/owners/' || sid
    when st in ('members', 'roles') then '/settings/people'
    when st = 'money_accounts' then '/settings/accounts'
    when st = 'share_rules' then '/settings/owners'
    when st = 'categories' then '/settings/categories'
    when st = 'companies' then '/settings/company'
    else app.entity_link(st, sid)
  end;

  return jsonb_build_object(
    'entity_type', a.entity_type, 'entity_id', a.entity_id, 'action', a.action,
    'actor_name', app.member_name(a.actor_id),
    'kind', case when a.entity_type in ('transactions', 'files') then r->>'kind' end,
    'status', coalesce(a.after->>'status', a.before->>'status'),
    'from_status', case when a.action = 'update' and a.entity_type in ('tasks', 'ideas', 'projects')
                         and a.before->>'status' is distinct from a.after->>'status' then a.before->>'status' end,
    'title', ttl,
    'text', case when a.entity_type = 'comments' then left(r->>'body', 300) end,
    'voice', a.entity_type = 'comments' and (r->>'voice_file_id') is not null,
    'amount', amt,
    'link', coalesce(lnk, '/notifications?tab=activity'),
    'tag', coalesce(st, a.entity_type) || ':' || coalesce(sid::text, a.id::text),
    'section', sec,
    'perm', perm);
end $$;

create or replace function app.push_on_audit() returns trigger
language plpgsql security definer set search_path = app, public as $$
declare cfg app.push_config;
begin
  if new.actor_id is null then return null; end if;
  if current_setting('app.push_audit', true) = new.company_id::text then return null; end if;
  select * into cfg from app.push_config where id;
  if cfg.function_url is null or cfg.hook_secret is null then return null; end if;
  if not exists (select 1 from app.push_subscriptions s join app.members m on m.id = s.member_id
                 left join app.push_prefs pp on pp.member_id = m.id
                 where s.company_id = new.company_id and (s.member_id <> new.actor_id or coalesce(pp.own, true)) and m.status = 'active') then
    return null;
  end if;
  if not app.push_counts(new) then return null; end if;
  perform set_config('app.push_audit', new.company_id::text, true);
  perform net.http_post(
    url := cfg.function_url,
    body := jsonb_build_object('audit_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.hook_secret),
    timeout_milliseconds := 30000);
  return null;
exception when others then
  raise warning 'push: could not queue a notification (%)', sqlerrm;
  return null;
end $$;

create or replace function public.push_deliveries(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare a app.audit_log; n app.notifications; co app.companies; res jsonb;
begin
  if (p->>'audit_id') is not null then
    select * into a from app.audit_log where id = (p->>'audit_id')::bigint;
    if a.id is null or a.actor_id is null then return jsonb_build_object('recipients', '[]'::jsonb); end if;
    select * into co from app.companies where id = a.company_id;
    with items as materialized (
      select x.id, app.push_item(x) as item
      from app.audit_log x
      where x.company_id = a.company_id and x.at = a.at and x.actor_id = a.actor_id and app.push_counts(x)
    ), people as (
      select m.id, coalesce(r.permissions, '{}') as perms,
             coalesce(pp.sections, '{work,money,ideas,plans}'::text[]) as sections
      from app.members m
      left join app.roles r on r.id = m.role_id
      left join app.push_prefs pp on pp.member_id = m.id
      where m.company_id = a.company_id and m.status = 'active' and (m.id <> a.actor_id or coalesce(pp.own, true))
        and coalesce(pp.everything, true)
        and exists (select 1 from app.push_subscriptions s where s.member_id = m.id)
        and not exists (select 1 from app.notifications nn where nn.member_id = m.id and nn.company_id = a.company_id
                          and nn.created_at = a.at and nn.actor_id is not distinct from a.actor_id)
    )
    select coalesce(jsonb_agg(z), '[]'::jsonb) into res from (
      select pe.id as member_id,
        pe.id = a.actor_id as own,
        (array_agg(i.item - 'perm' - 'section' order by (i.item->>'action') = 'update', i.id))[1] as item,
        count(*) - 1 as more,
        (select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
           from app.push_subscriptions s where s.member_id = pe.id) as subscriptions
      from people pe
      join items i on ((i.item->>'section') is null or (i.item->>'section') = any(pe.sections))
                  and app.perms_allow(pe.perms, i.item->>'perm')
      group by pe.id
    ) z;
    return jsonb_build_object('currency', co.base_currency, 'number_format', co.number_format, 'recipients', res);
  end if;

  if (p->>'notification_id') is not null then
    select * into n from app.notifications where id = (p->>'notification_id')::uuid;
    if n.id is null then return jsonb_build_object('recipients', '[]'::jsonb); end if;
    select coalesce(jsonb_agg(z), '[]'::jsonb) into res from (
      select x.member_id,
        jsonb_build_object('id', x.id, 'kind', x.kind, 'title', x.title, 'body', x.body,
                           'link', coalesce(x.link, '/notifications'), 'actor_name', app.member_name(x.actor_id),
                           'tag', 'me:' || coalesce(x.link, x.id::text)) as notification,
        (select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
           from app.push_subscriptions s where s.member_id = x.member_id) as subscriptions
      from app.notifications x
      join app.members m on m.id = x.member_id and m.status = 'active'
      where x.company_id = n.company_id and x.created_at = n.created_at
        and x.actor_id is not distinct from n.actor_id and x.read_at is null
        and exists (select 1 from app.push_subscriptions s where s.member_id = x.member_id)
      order by x.created_at, x.id
    ) z;
    return jsonb_build_object('recipients', res);
  end if;

  return jsonb_build_object('recipients', '[]'::jsonb);
end $$;

create or replace function public.push_prefs(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare me uuid; pp app.push_prefs;
begin
  perform app.cid();
  me := app.me_id();
  select * into pp from app.push_prefs where member_id = me;
  return jsonb_build_object(
    'member_id', me,
    'everything', coalesce(pp.everything, true),
    'own', coalesce(pp.own, true),
    'sections', to_jsonb(coalesce(pp.sections, '{work,money,ideas,plans}'::text[])),
    'ready', exists (select 1 from app.push_config where id and vapid_public is not null
                       and function_url is not null and hook_secret is not null)
             and exists (select 1 from pg_extension where extname = 'pg_net'),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'user_agent', s.user_agent,
                                          'created_at', s.created_at, 'last_ok_at', s.last_ok_at, 'failures', s.failures)
                       order by s.created_at desc)
      from app.push_subscriptions s where s.member_id = me), '[]'::jsonb));
end $$;

create or replace function public.save_push_prefs(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.cid(); me uuid := app.me_id(); secs text[];
begin
  if p ? 'sections' then
    if jsonb_typeof(p->'sections') <> 'array' then raise exception 'Sections must be a list'; end if;
    secs := array(select distinct s from jsonb_array_elements_text(p->'sections') s order by s);
    if exists (select 1 from unnest(secs) s where s not in ('work', 'money', 'ideas', 'plans')) then
      raise exception 'Unknown section for notifications';
    end if;
  end if;
  insert into app.push_prefs (member_id, company_id, everything, own, sections)
  values (me, c, coalesce((p->>'everything')::boolean, true), coalesce((p->>'own')::boolean, true), coalesce(secs, '{work,money,ideas,plans}'))
  on conflict (member_id) do update set
    company_id = excluded.company_id,
    everything = coalesce((p->>'everything')::boolean, app.push_prefs.everything),
    own = coalesce((p->>'own')::boolean, app.push_prefs.own),
    sections = coalesce(secs, app.push_prefs.sections),
    updated_at = now();
  return public.push_prefs('{}');
end $$;
