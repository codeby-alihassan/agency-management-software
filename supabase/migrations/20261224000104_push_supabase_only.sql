-- Phone notifications: who gets them, their devices, and the triggers that call the push function.
do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net not available, so phone notifications stay off (%)', sqlerrm;
end $$;

create table app.push_config (
  id boolean primary key default true check (id),
  vapid_public text,
  vapid_private_jwk jsonb,
  hook_secret text,
  function_url text,
  subject text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id) on delete cascade,
  member_id uuid not null references app.members(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  failures int not null default 0
);
create index push_subscriptions_member on app.push_subscriptions (member_id);
create index push_subscriptions_company on app.push_subscriptions (company_id);

create table app.push_prefs (
  member_id uuid primary key references app.members(id) on delete cascade,
  company_id uuid not null references app.companies(id) on delete cascade,
  everything boolean not null default true,
  sections text[] not null default '{work,money,ideas,plans}',
  updated_at timestamptz not null default now()
);

alter table app.push_config enable row level security;
alter table app.push_subscriptions enable row level security;
alter table app.push_prefs enable row level security;
revoke all on app.push_config, app.push_subscriptions, app.push_prefs from public, anon, authenticated;

create or replace function app.perms_allow(perms text[], perm text) returns boolean
language sql immutable set search_path = app, public as $$
  select perm is null or coalesce(
    '*' = any(perms) or perm = any(perms) or (split_part(perm, '.', 1) || '.*') = any(perms), false)
$$;

create or replace function app.push_counts(a app.audit_log) returns boolean
language sql stable security definer set search_path = app, public as $$
  select a.actor_id is not null
    and a.entity_type in ('transactions', 'distributions', 'loans', 'bills', 'clients', 'products', 'projects', 'milestones',
                          'ideas', 'files', 'comments', 'tasks', 'goals', 'meetings', 'decisions', 'docs', 'owners', 'members')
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

  md := case when a.entity_type = 'owners' then 'finance' when a.entity_type = 'members' then null else app.module_of(st) end;
  perm := case
    when a.entity_type = 'members' then 'people.manage'
    when md is not null then md || '.view'
    when a.entity_type in ('files', 'comments') then 'people.manage'
  end;
  sec := case
    when a.entity_type = 'members' then null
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
    when st = 'members' then '/settings/people'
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
                 where s.company_id = new.company_id and s.member_id <> new.actor_id and m.status = 'active') then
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

create or replace function app.push_on_notification() returns trigger
language plpgsql security definer set search_path = app, public as $$
declare cfg app.push_config;
begin
  if current_setting('app.push_notification', true) = new.company_id::text then return null; end if;
  select * into cfg from app.push_config where id;
  if cfg.function_url is null or cfg.hook_secret is null then return null; end if;
  if not exists (select 1 from app.push_subscriptions s where s.member_id = new.member_id) then return null; end if;
  perform set_config('app.push_notification', new.company_id::text, true);
  perform net.http_post(
    url := cfg.function_url,
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.hook_secret),
    timeout_milliseconds := 30000);
  return null;
exception when others then
  raise warning 'push: could not queue a notification (%)', sqlerrm;
  return null;
end $$;

create trigger audit_push after insert on app.audit_log
  for each row execute function app.push_on_audit();
create trigger notifications_push after insert on app.notifications
  for each row execute function app.push_on_notification();

create or replace function public.push_public_key(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
begin
  perform app.cid();
  return jsonb_build_object('key', (select vapid_public from app.push_config where id));
end $$;

create or replace function public.push_subscribe(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  c uuid := app.cid(); me uuid := app.me_id();
  ep text := trim(coalesce(p->>'endpoint', ''));
  k text := trim(coalesce(p->>'p256dh', ''));
  au text := trim(coalesce(p->>'auth', ''));
  host text; sid uuid;
begin
  if ep !~ '^https://' or length(ep) > 2048 then
    raise exception 'This browser gave an address notifications can''t be sent to';
  end if;
  host := lower(substring(ep from '^https://([^/:?#]+)'));
  if host is null or host !~ '(^|\.)(googleapis\.com|mozilla\.com|mozaws\.net|apple\.com|windows\.com|microsoft\.com)$' then
    raise exception 'Notifications from this browser aren''t supported yet';
  end if;
  if k !~ '^[A-Za-z0-9_+/=-]{80,100}$' or au !~ '^[A-Za-z0-9_+/=-]{16,32}$' then
    raise exception 'This browser gave notification keys the app doesn''t understand';
  end if;
  insert into app.push_subscriptions (company_id, member_id, endpoint, p256dh, auth, user_agent)
  values (c, me, ep, k, au, left(nullif(trim(p->>'user_agent'), ''), 200))
  on conflict (endpoint) do update set
    created_at = case when app.push_subscriptions.member_id = excluded.member_id
                      then app.push_subscriptions.created_at else now() end,
    company_id = excluded.company_id,
    member_id = excluded.member_id,
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    user_agent = coalesce(excluded.user_agent, app.push_subscriptions.user_agent),
    failures = 0
  returning id into sid;
  delete from app.push_subscriptions where id in (
    select id from app.push_subscriptions where member_id = me order by created_at desc, id offset 20);
  return jsonb_build_object('ok', true, 'id', sid);
end $$;

create or replace function public.push_unsubscribe(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare me uuid; n int;
begin
  perform app.cid();
  me := app.me_id();
  delete from app.push_subscriptions
  where member_id = me and (endpoint = p->>'endpoint' or id = nullif(p->>'id', '')::uuid);
  get diagnostics n = row_count;
  return jsonb_build_object('removed', n);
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
  insert into app.push_prefs (member_id, company_id, everything, sections)
  values (me, c, coalesce((p->>'everything')::boolean, true), coalesce(secs, '{work,money,ideas,plans}'))
  on conflict (member_id) do update set
    company_id = excluded.company_id,
    everything = coalesce((p->>'everything')::boolean, app.push_prefs.everything),
    sections = coalesce(secs, app.push_prefs.sections),
    updated_at = now();
  return public.push_prefs('{}');
end $$;

revoke execute on function public.push_public_key(jsonb), public.push_subscribe(jsonb), public.push_unsubscribe(jsonb),
  public.push_prefs(jsonb), public.save_push_prefs(jsonb) from public, anon;
grant execute on function public.push_public_key(jsonb), public.push_subscribe(jsonb), public.push_unsubscribe(jsonb),
  public.push_prefs(jsonb), public.save_push_prefs(jsonb) to authenticated;

create or replace function public.push_config_get(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce((select to_jsonb(c) - 'id' from app.push_config c where c.id), '{}'::jsonb)
$$;

create or replace function public.push_config_init(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
begin
  insert into app.push_config (id) values (true) on conflict (id) do nothing;
  update app.push_config set vapid_public = p->>'vapid_public', vapid_private_jwk = p->'vapid_private_jwk'
  where id and (vapid_public is null or vapid_private_jwk is null)
    and coalesce(p->>'vapid_public', '') <> '' and jsonb_typeof(p->'vapid_private_jwk') = 'object';
  update app.push_config set hook_secret = p->>'hook_secret'
  where id and hook_secret is null and length(coalesce(p->>'hook_secret', '')) >= 32;
  update app.push_config set function_url = p->>'function_url'
  where id and coalesce(p->>'function_url', '') ~ '^https?://' and function_url is distinct from p->>'function_url';
  update app.push_config set subject = p->>'subject'
  where id and coalesce(p->>'subject', '') ~ '^(https:|mailto:)'
    and (subject is null or (subject like 'mailto:%' and p->>'subject' like 'https:%'));
  update app.push_config set updated_at = now() where id;
  return public.push_config_get('{}');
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
      where m.company_id = a.company_id and m.status = 'active' and m.id <> a.actor_id
        and coalesce(pp.everything, true)
        and exists (select 1 from app.push_subscriptions s where s.member_id = m.id)
        and not exists (select 1 from app.notifications nn where nn.member_id = m.id and nn.company_id = a.company_id
                          and nn.created_at = a.at and nn.actor_id is not distinct from a.actor_id)
    )
    select coalesce(jsonb_agg(z), '[]'::jsonb) into res from (
      select pe.id as member_id,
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

create or replace function public.push_targets(p jsonb) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)
                            order by s.created_at), '[]'::jsonb)
  from app.push_subscriptions s
  where s.member_id = (p->>'member_id')::uuid
    and (coalesce(p->>'endpoint', '') = '' or s.endpoint = p->>'endpoint')
$$;

create or replace function public.push_report(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare ok uuid[]; gone uuid[]; failed uuid[];
begin
  ok := array(select jsonb_array_elements_text(coalesce(p->'ok', '[]'::jsonb))::uuid);
  gone := array(select jsonb_array_elements_text(coalesce(p->'gone', '[]'::jsonb))::uuid);
  failed := array(select jsonb_array_elements_text(coalesce(p->'failed', '[]'::jsonb))::uuid);
  update app.push_subscriptions set last_ok_at = now(), failures = 0 where id = any(ok);
  delete from app.push_subscriptions where id = any(gone);
  update app.push_subscriptions set failures = failures + 1 where id = any(failed) and not (id = any(ok));
  delete from app.push_subscriptions where id = any(failed) and failures >= 15;
  return jsonb_build_object('ok', cardinality(ok), 'gone', cardinality(gone), 'failed', cardinality(failed));
end $$;

revoke execute on function public.push_config_get(jsonb), public.push_config_init(jsonb), public.push_deliveries(jsonb),
  public.push_targets(jsonb), public.push_report(jsonb) from public, anon, authenticated;
grant execute on function public.push_config_get(jsonb), public.push_config_init(jsonb), public.push_deliveries(jsonb),
  public.push_targets(jsonb), public.push_report(jsonb) to service_role;

revoke execute on function app.perms_allow(text[], text), app.push_counts(app.audit_log), app.push_item(app.audit_log),
  app.push_on_audit(), app.push_on_notification() from public, anon, authenticated;
