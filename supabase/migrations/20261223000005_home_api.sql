-- Company OS: dashboard, calendar, search, notifications, activity, trash, export.

create or replace function public.calendar(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare
  c uuid := app.cid();
  f date := coalesce(nullif(p->>'from', '')::date, date_trunc('month', current_date)::date);
  t date := coalesce(nullif(p->>'to', '')::date, (date_trunc('month', current_date) + interval '1 month - 1 day')::date);
  fin boolean := app.has_perm('finance.view');
  pv boolean := app.has_perm('plan.view');
  prj boolean := app.has_perm('projects.view');
begin
  return coalesce((select jsonb_agg(e order by e->>'date', e->>'time' nulls first) from (
    select jsonb_build_object('type', 'meeting', 'id', m.id, 'title', m.title, 'date', (m.starts_at at time zone co.timezone)::date,
             'time', to_char(m.starts_at at time zone co.timezone, 'HH24:MI'), 'link', '/plan/meetings/' || m.id) e
      from app.meetings m join app.companies co on co.id = m.company_id
      where pv and m.company_id = c and m.deleted_at is null and (m.starts_at at time zone co.timezone)::date between f and t
    union all
    select jsonb_build_object('type', 'task', 'id', tk.id, 'title', tk.title, 'date', tk.due_date, 'done', tk.status = 'done',
             'priority', tk.priority, 'assignee_name', app.member_name(tk.assignee_id), 'link', '/plan/tasks?task=' || tk.id)
      from app.tasks tk where pv and tk.company_id = c and tk.deleted_at is null and tk.due_date between f and t
    union all
    select jsonb_build_object('type', 'deadline', 'id', pr.id, 'title', pr.name || ' deadline', 'date', pr.deadline, 'link', '/projects/' || pr.id)
      from app.projects pr where prj and pr.company_id = c and pr.deleted_at is null and pr.deadline between f and t
        and pr.status not in ('closed', 'lost', 'delivered')
    union all
    select jsonb_build_object('type', 'milestone', 'id', ms.id, 'title', ms.title || ' (' || pr.name || ')', 'date', ms.due_date,
             'amount', case when fin then ms.amount end, 'link', '/projects/' || pr.id)
      from app.milestones ms join app.projects pr on pr.id = ms.project_id
      where prj and ms.company_id = c and ms.deleted_at is null and pr.deleted_at is null and ms.due_date between f and t
    union all
    select jsonb_build_object('type', 'bill', 'id', b.id, 'title', b.title, 'date', b.due_date, 'amount', b.amount, 'link', '/money/bills')
      from app.bills b where fin and b.company_id = c and b.deleted_at is null and b.status = 'open' and b.due_date between f and t
    union all
    select jsonb_build_object('type', 'loan', 'id', lo.id, 'title', 'Loan due: ' || lo.party_name, 'date', lo.due_date, 'link', '/money/loans/' || lo.id)
      from app.loans lo where fin and lo.company_id = c and lo.status = 'open' and lo.due_date between f and t
    union all
    select jsonb_build_object('type', 'goal', 'id', g.id, 'title', 'Goal ends: ' || g.title, 'date', g.end_date, 'link', '/plan/goals')
      from app.goals g where pv and g.company_id = c and g.deleted_at is null and g.status = 'active' and g.end_date between f and t
  ) x), '[]');
end $$;

create or replace function public.dashboard(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare
  c uuid := app.cid();
  me uuid := app.me_id();
  fin boolean := app.has_perm('finance.view');
  f date := coalesce(nullif(p->>'from', '')::date, date_trunc('month', current_date)::date);
  t date := coalesce(nullif(p->>'to', '')::date, current_date);
  res jsonb := '{}';
  pool jsonb;
  att jsonb := '[]';
  unheard int;
  cnt int;
begin
  if fin then
    res := res || jsonb_build_object('money', public.money_overview(jsonb_build_object('from', f, 'to', t)),
      'series', (public.report(jsonb_build_object('from', (date_trunc('month', current_date) - interval '11 months')::date, 'to', current_date)))->'months');
    pool := res->'money'->'pool';
    if (pool->>'net')::bigint > 0 then
      att := att || jsonb_build_array(jsonb_build_object('kind', 'distribute', 'amount', (pool->>'net')::bigint,
        'count', (pool->>'count')::int, 'link', '/money/distributions/new'));
    end if;
    if (res->'money'->'receivables'->>'overdue')::bigint > 0 then
      att := att || jsonb_build_array(jsonb_build_object('kind', 'overdue_payments', 'amount', (res->'money'->'receivables'->>'overdue')::bigint,
        'link', '/projects?filter=pending'));
    end if;
    cnt := (res->'money'->'bills'->>'overdue')::int + (res->'money'->'bills'->>'due_soon')::int;
    if cnt > 0 then
      att := att || jsonb_build_array(jsonb_build_object('kind', 'bills', 'count', cnt,
        'amount', (res->'money'->'bills'->>'due_amount')::bigint, 'overdue', (res->'money'->'bills'->>'overdue')::int, 'link', '/money/bills'));
    end if;
  end if;
  select count(*) into cnt from app.distributions d where d.company_id = c and d.status = 'pending' and not (me = any(d.approvals))
    and me = any(app.owner_members(c));
  if cnt > 0 then att := att || jsonb_build_array(jsonb_build_object('kind', 'approvals', 'count', cnt, 'link', '/money/distributions')); end if;

  if app.has_perm('ideas.view') then
    select count(*) into unheard from app.files f2 join app.ideas i on i.id = f2.entity_id
    where f2.entity_type = 'ideas' and f2.kind = 'voice' and f2.deleted_at is null and i.deleted_at is null and f2.company_id = c
      and f2.created_by is distinct from me
      and not exists (select 1 from app.file_listens fl where fl.file_id = f2.id and fl.member_id = me);
    if unheard > 0 then
      att := att || jsonb_build_array(jsonb_build_object('kind', 'unheard', 'count', unheard, 'link', '/ideas?unheard=1'));
    end if;
    res := res || jsonb_build_object('ideas', jsonb_build_object(
      'recent', coalesce((select jsonb_agg(app.idea_json(i.id) order by i.created_at desc) from
                  (select id, created_at from app.ideas where company_id = c and deleted_at is null order by created_at desc limit 4) i), '[]'),
      'new_this_week', (select count(*) from app.ideas where company_id = c and deleted_at is null and created_at > now() - interval '7 days'),
      'total', (select count(*) from app.ideas where company_id = c and deleted_at is null and status not in ('rejected', 'launched')),
      'by_status', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from app.ideas
                  where company_id = c and deleted_at is null group by status) s), '{}'),
      'unheard', unheard));
  end if;

  if app.has_perm('plan.view') then
    select count(*) into cnt from app.tasks where company_id = c and deleted_at is null and assignee_id = me and status <> 'done' and due_date <= current_date;
    if cnt > 0 then att := att || jsonb_build_array(jsonb_build_object('kind', 'tasks_due', 'count', cnt, 'link', '/plan')); end if;
    res := res || jsonb_build_object(
      'my_tasks', coalesce((select jsonb_agg(app.task_json(x.id)) from (select id from app.tasks where company_id = c and deleted_at is null
                  and assignee_id = me and status <> 'done' order by due_date nulls last, priority limit 6) x), '[]'),
      'goals', coalesce((select jsonb_agg(app.goal_json(g.id)) from (select id from app.goals where company_id = c and deleted_at is null
                  and status = 'active' order by end_date limit 4) g), '[]'));
  end if;

  if app.has_perm('projects.view') then
    res := res || jsonb_build_object('projects', jsonb_build_object(
      'active', coalesce((select jsonb_agg(app.project_json(x.id, fin)) from (select id from app.projects where company_id = c and deleted_at is null
                  and status in ('active', 'planned', 'on_hold', 'maintenance') order by deadline nulls last limit 6) x), '[]'),
      'counts', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from app.projects
                  where company_id = c and deleted_at is null group by status) s), '{}')));
  end if;

  res := res || jsonb_build_object(
    'attention', att,
    'upcoming', public.calendar(jsonb_build_object('from', current_date, 'to', current_date + 7)),
    'activity', public.activity(jsonb_build_object('limit', 8)));
  return res;
end $$;

-- Recent changes, readable by everyone, but money rows only for finance viewers.
create or replace function public.activity(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.cid(); fin boolean := app.has_perm('finance.view'); ppl boolean := app.has_perm('people.manage');
begin
  return coalesce((select jsonb_agg(x order by x.at desc) from (
    select a.id, a.entity_type, a.entity_id, a.action, a.at, a.actor_id,
      app.member_name(a.actor_id) as actor_name,
      (select color from app.members where id = a.actor_id) as actor_color,
      coalesce(a.after->>'title', a.after->>'name', a.after->>'full_name', a.after->>'party_name',
               a.before->>'title', a.before->>'name', a.before->>'full_name') as title,
      case when a.entity_type = 'transactions' then coalesce(a.after->>'kind', a.before->>'kind') end as kind,
      case when a.entity_type in ('transactions', 'distributions') then coalesce(a.after->>'base_amount', a.after->>'net')::bigint end as amount,
      coalesce(a.after->>'status', a.before->>'status') as status,
      case when a.action = 'update' and a.entity_type in ('tasks', 'ideas', 'projects') and a.before->>'status' is distinct from a.after->>'status'
           then a.before->>'status' end as from_status,
      app.entity_link(a.entity_type, a.entity_id) as link
    from app.audit_log a
    where a.company_id = c
      and a.entity_type in ('transactions', 'distributions', 'loans', 'bills', 'clients', 'products', 'projects', 'milestones',
                            'ideas', 'files', 'comments', 'tasks', 'goals', 'meetings', 'decisions', 'docs', 'owners', 'members')
      and (fin or a.entity_type not in ('transactions', 'distributions', 'loans', 'bills'))
      and (ppl or a.entity_type <> 'members')
      and not (a.entity_type = 'files' and a.action = 'update')
      and ((p->>'before') is null or a.id < (p->>'before')::bigint)
    order by a.id desc
    limit least(coalesce((p->>'limit')::int, 30), 100)) x), '[]');
end $$;

create or replace function public.search(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.cid(); q text := nullif(trim(p->>'q'), ''); res jsonb := '[]';
begin
  if q is null or length(q) < 2 then return '[]'; end if;
  if app.has_perm('finance.view') then
    res := res || coalesce((select jsonb_agg(jsonb_build_object('type', 'transaction', 'id', t.id,
        'title', coalesce(t.title, app.kind_label(t.kind)), 'subtitle', app.kind_label(t.kind) || ' · ' || to_char(t.txn_date, 'DD Mon YYYY'),
        'amount', t.base_amount, 'kind', t.kind, 'link', '/money/history?txn=' || t.id))
      from (select * from app.transactions t where t.company_id = c and t.status = 'posted' and
             (t.title ilike '%' || q || '%' or t.notes ilike '%' || q || '%' or t.reference ilike '%' || q || '%' or t.number::text = q)
             order by t.txn_date desc limit 6) t), '[]');
    res := res || coalesce((select jsonb_agg(jsonb_build_object('type', 'loan', 'id', lo.id, 'title', lo.party_name,
        'subtitle', case lo.direction when 'borrowed' then 'Borrowed money' else 'Credit given' end, 'link', '/money/loans/' || lo.id))
      from (select * from app.loans where company_id = c and party_name ilike '%' || q || '%' limit 4) lo), '[]');
  end if;
  if app.has_perm('projects.view') then
    res := res || coalesce((select jsonb_agg(jsonb_build_object('type', 'project', 'id', pr.id, 'title', pr.name,
        'subtitle', initcap(replace(pr.status, '_', ' ')), 'link', '/projects/' || pr.id))
      from (select * from app.projects where company_id = c and deleted_at is null and (name ilike '%' || q || '%' or description ilike '%' || q || '%') limit 6) pr), '[]');
    res := res || coalesce((select jsonb_agg(jsonb_build_object('type', 'client', 'id', cl.id, 'title', cl.name,
        'subtitle', coalesce(cl.company_name, cl.country, 'Client'), 'link', '/projects/clients/' || cl.id))
      from (select * from app.clients where company_id = c and deleted_at is null and (name ilike '%' || q || '%' or company_name ilike '%' || q || '%'
            or email ilike '%' || q || '%' or phone ilike '%' || q || '%') limit 5) cl), '[]');
  end if;
  if app.has_perm('ideas.view') then
    res := res || coalesce((select jsonb_agg(jsonb_build_object('type', 'idea', 'id', i.id, 'title', i.title,
        'subtitle', coalesce(left(i.summary, 80), 'Idea'), 'link', '/ideas/' || i.id))
      from (select * from app.ideas i where i.company_id = c and i.deleted_at is null and (i.title ilike '%' || q || '%' or i.summary ilike '%' || q || '%'
            or i.body ilike '%' || q || '%' or exists (select 1 from app.files f where f.entity_type = 'ideas' and f.entity_id = i.id
            and f.deleted_at is null and (f.transcript ilike '%' || q || '%' or f.summary ilike '%' || q || '%')))
            order by i.updated_at desc limit 6) i), '[]');
  end if;
  if app.has_perm('plan.view') then
    res := res || coalesce((select jsonb_agg(jsonb_build_object('type', 'task', 'id', t.id, 'title', t.title,
        'subtitle', case t.status when 'done' then 'Done' else coalesce('Due ' || to_char(t.due_date, 'DD Mon'), 'Task') end,
        'link', '/plan/tasks?task=' || t.id))
      from (select * from app.tasks where company_id = c and deleted_at is null and (title ilike '%' || q || '%' or notes ilike '%' || q || '%')
            order by status = 'done', updated_at desc limit 6) t), '[]');
    res := res || coalesce((select jsonb_agg(jsonb_build_object('type', 'doc', 'id', d.id, 'title', d.title,
        'subtitle', initcap(replace(d.kind, '_', ' ')), 'link', '/plan/docs/' || d.id))
      from (select * from app.docs where company_id = c and deleted_at is null and (title ilike '%' || q || '%' or body ilike '%' || q || '%') limit 5) d), '[]');
    res := res || coalesce((select jsonb_agg(jsonb_build_object('type', 'meeting', 'id', m.id, 'title', m.title,
        'subtitle', to_char(m.starts_at, 'DD Mon YYYY'), 'link', '/plan/meetings/' || m.id))
      from (select * from app.meetings where company_id = c and deleted_at is null and (title ilike '%' || q || '%' or notes ilike '%' || q || '%'
            or agenda ilike '%' || q || '%') limit 4) m), '[]');
    res := res || coalesce((select jsonb_agg(jsonb_build_object('type', 'decision', 'id', d.id, 'title', d.title,
        'subtitle', 'Decision · ' || to_char(d.decided_on, 'DD Mon YYYY'), 'link', '/plan/decisions'))
      from (select * from app.decisions where company_id = c and deleted_at is null and (title ilike '%' || q || '%' or details ilike '%' || q || '%') limit 4) d), '[]');
  end if;
  return res;
end $$;

create or replace function public.notifications(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select jsonb_build_object(
    'unread', (select count(*) from app.notifications where member_id = app.me_id() and read_at is null),
    'items', coalesce((select jsonb_agg(to_jsonb(n) || jsonb_build_object('actor_name', app.member_name(n.actor_id),
                'actor_color', (select color from app.members where id = n.actor_id)) order by n.created_at desc)
              from (select * from app.notifications where member_id = app.me_id() order by created_at desc
                    limit least(coalesce((p->>'limit')::int, 40), 100)) n), '[]'))
$$;

create or replace function public.read_notifications(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare me uuid := app.me_id(); c uuid := app.cid();
begin
  if jsonb_typeof(p->'ids') = 'array' then
    update app.notifications set read_at = now() where member_id = me and read_at is null
      and id in (select x::uuid from jsonb_array_elements_text(p->'ids') x);
  else
    update app.notifications set read_at = now() where member_id = me and read_at is null;
  end if;
  perform app.touch(c, 'notifications', me);
  return public.notifications('{}');
end $$;

-- ───────────────────────────── delete, restore, trash

create or replace function public.delete_record(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  c uuid := app.cid(); et text := p->>'type'; eid uuid := (p->>'id')::uuid; mod text := app.module_of(et);
  owner uuid; n int;
begin
  if et in ('comments', 'files') then
    execute format('select created_by from app.%I where id = $1 and company_id = $2', et) into owner using eid, c;
    if owner is distinct from app.me_id() and not app.has_perm('people.manage') then
      raise exception 'You can only delete your own %', case et when 'comments' then 'comments' else 'files' end;
    end if;
  elsif et in ('clients', 'products', 'projects', 'milestones', 'ideas', 'tasks', 'goals', 'meetings', 'decisions', 'docs', 'bills') then
    if et = 'bills' then perform app.require('finance.edit'); else perform app.require(mod || '.edit'); end if;
    if et = 'clients' and exists (select 1 from app.transactions where client_id = eid and status = 'posted') then
      raise exception 'This client has payments recorded. Mark the client inactive instead.';
    end if;
    if et = 'projects' and exists (select 1 from app.transactions where project_id = eid and status = 'posted') then
      raise exception 'This project has money entries. Close the project instead, or void its entries first.';
    end if;
    if et = 'milestones' and exists (select 1 from app.transactions where milestone_id = eid and status = 'posted') then
      raise exception 'Payments were recorded against this milestone';
    end if;
  else
    raise exception 'This kind of record can''t be deleted';
  end if;
  execute format('update app.%I set deleted_at = now() where id = $1 and company_id = $2 and deleted_at is null', et) using eid, c;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0);
end $$;

create or replace function public.restore_record(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.cid(); et text := p->>'type'; eid uuid := (p->>'id')::uuid;
begin
  if et not in ('clients', 'products', 'projects', 'milestones', 'ideas', 'tasks', 'goals', 'meetings', 'decisions', 'docs', 'bills', 'comments', 'files') then
    raise exception 'This kind of record can''t be restored';
  end if;
  if et = 'bills' then perform app.require('finance.edit');
  elsif et not in ('comments', 'files') then perform app.require(app.module_of(et) || '.edit'); end if;
  execute format('update app.%I set deleted_at = null where id = $1 and company_id = $2', et) using eid, c;
  return jsonb_build_object('ok', true, 'link', app.entity_link(et, eid));
end $$;

create or replace function public.list_trash(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.cid();
begin
  return (select coalesce(jsonb_agg(x order by x->>'deleted_at' desc), '[]') from (
    select jsonb_build_object('type', 'clients', 'id', id, 'title', name, 'deleted_at', deleted_at) x from app.clients where company_id = c and deleted_at > now() - interval '30 days' and app.has_perm('projects.edit')
    union all select jsonb_build_object('type', 'products', 'id', id, 'title', name, 'deleted_at', deleted_at) from app.products where company_id = c and deleted_at > now() - interval '30 days' and app.has_perm('projects.edit')
    union all select jsonb_build_object('type', 'projects', 'id', id, 'title', name, 'deleted_at', deleted_at) from app.projects where company_id = c and deleted_at > now() - interval '30 days' and app.has_perm('projects.edit')
    union all select jsonb_build_object('type', 'ideas', 'id', id, 'title', title, 'deleted_at', deleted_at) from app.ideas where company_id = c and deleted_at > now() - interval '30 days' and app.has_perm('ideas.edit')
    union all select jsonb_build_object('type', 'tasks', 'id', id, 'title', title, 'deleted_at', deleted_at) from app.tasks where company_id = c and deleted_at > now() - interval '30 days' and app.has_perm('plan.edit')
    union all select jsonb_build_object('type', 'goals', 'id', id, 'title', title, 'deleted_at', deleted_at) from app.goals where company_id = c and deleted_at > now() - interval '30 days' and app.has_perm('plan.edit')
    union all select jsonb_build_object('type', 'meetings', 'id', id, 'title', title, 'deleted_at', deleted_at) from app.meetings where company_id = c and deleted_at > now() - interval '30 days' and app.has_perm('plan.edit')
    union all select jsonb_build_object('type', 'decisions', 'id', id, 'title', title, 'deleted_at', deleted_at) from app.decisions where company_id = c and deleted_at > now() - interval '30 days' and app.has_perm('plan.edit')
    union all select jsonb_build_object('type', 'docs', 'id', id, 'title', title, 'deleted_at', deleted_at) from app.docs where company_id = c and deleted_at > now() - interval '30 days' and app.has_perm('plan.edit')
    union all select jsonb_build_object('type', 'bills', 'id', id, 'title', title, 'deleted_at', deleted_at) from app.bills where company_id = c and deleted_at > now() - interval '30 days' and app.has_perm('finance.edit')
  ) s);
end $$;

-- Full export of the company's data (admins and owners).
create or replace function public.export_all(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('settings.manage'); res jsonb := '{}'; t text; rows jsonb;
begin
  foreach t in array array['companies', 'roles', 'members', 'owners', 'share_rules', 'money_accounts', 'categories', 'clients',
    'products', 'projects', 'milestones', 'loans', 'bills', 'distributions', 'transactions', 'ideas', 'files', 'comments',
    'goals', 'meetings', 'tasks', 'decisions', 'docs'] loop
    if t = 'companies' then
      execute 'select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from app.companies x where x.id = $1' into rows using c;
    else
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from app.%I x where x.company_id = $1', t) into rows using c;
    end if;
    res := res || jsonb_build_object(t, rows);
  end loop;
  res := res || jsonb_build_object(
    'share_rule_lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]') from app.share_rule_lines l join app.share_rules r on r.id = l.rule_id where r.company_id = c),
    'distribution_shares', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from app.distribution_shares s join app.distributions d on d.id = s.distribution_id where d.company_id = c),
    'project_shares', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from app.project_shares s join app.projects pr on pr.id = s.project_id where pr.company_id = c),
    'exported_at', now(), 'format', 'company-os/1');
  return res;
end $$;
