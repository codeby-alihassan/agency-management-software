-- Company OS: clients, products, projects, ideas, files, comments, tasks,
-- goals, meetings, decisions and docs.

-- Which permission module guards each record type.
create or replace function app.module_of(entity text) returns text
language sql immutable as $$
  select case entity
    when 'clients' then 'projects' when 'products' then 'projects' when 'projects' then 'projects' when 'milestones' then 'projects'
    when 'ideas' then 'ideas'
    when 'tasks' then 'plan' when 'goals' then 'plan' when 'meetings' then 'plan' when 'decisions' then 'plan' when 'docs' then 'plan'
    when 'transactions' then 'finance' when 'loans' then 'finance' when 'bills' then 'finance' when 'distributions' then 'finance'
    else null end
$$;

create or replace function app.entity_exists(c uuid, entity text, eid uuid) returns boolean
language plpgsql stable security definer set search_path = app, public as $$
declare ok boolean;
begin
  if app.module_of(entity) is null then return false; end if;
  execute format('select exists (select 1 from app.%I where id = $1 and company_id = $2)', entity) into ok using eid, c;
  return ok;
end $$;

create or replace function app.entity_title(entity text, eid uuid) returns text
language plpgsql stable security definer set search_path = app, public as $$
declare t text;
begin
  if entity in ('clients', 'products', 'projects') then
    execute format('select name from app.%I where id = $1', entity) into t using eid;
  elsif entity in ('ideas', 'tasks', 'goals', 'meetings', 'decisions', 'docs', 'milestones', 'bills') then
    execute format('select title from app.%I where id = $1', entity) into t using eid;
  elsif entity = 'transactions' then
    select coalesce(title, app.kind_label(kind)) into t from app.transactions where id = eid;
  elsif entity = 'loans' then
    select party_name into t from app.loans where id = eid;
  elsif entity = 'distributions' then
    select 'Distribution #' || number into t from app.distributions where id = eid;
  end if;
  return t;
end $$;

create or replace function app.entity_link(entity text, eid uuid) returns text
language sql immutable as $$
  select case entity
    when 'projects' then '/projects/' || eid when 'clients' then '/projects/clients/' || eid
    when 'products' then '/projects/products' when 'ideas' then '/ideas/' || eid
    when 'tasks' then '/plan/tasks?task=' || eid when 'goals' then '/plan/goals'
    when 'meetings' then '/plan/meetings/' || eid when 'docs' then '/plan/docs/' || eid
    when 'decisions' then '/plan/decisions' when 'transactions' then '/money/history?txn=' || eid
    when 'loans' then '/money/loans/' || eid when 'distributions' then '/money/distributions/' || eid
    else '/' end
$$;

-- ───────────────────────────── clients

create or replace function public.save_client(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('projects.edit'); cid uuid;
begin
  cid := app.save_row('clients', p, array['name', 'company_name', 'email', 'phone', 'country', 'city', 'source', 'notes', 'status']);
  return (select to_jsonb(x) from app.clients x where x.id = cid);
end $$;

create or replace function public.list_clients(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('projects.view'); fin boolean := app.has_perm('finance.view'); q text := nullif(trim(p->>'q'), '');
begin
  return coalesce((select jsonb_agg(to_jsonb(cl) || jsonb_build_object(
      'project_count', (select count(*) from app.projects pr where pr.client_id = cl.id and pr.deleted_at is null),
      'active_projects', (select count(*) from app.projects pr where pr.client_id = cl.id and pr.deleted_at is null
                           and pr.status in ('planned', 'active', 'on_hold', 'maintenance')),
      'received', case when fin then coalesce((select sum(t.base_amount) from app.transactions t where t.client_id = cl.id
                           and t.kind = 'income' and t.status = 'posted'), 0) end,
      'last_payment', case when fin then (select max(t.txn_date) from app.transactions t where t.client_id = cl.id
                           and t.kind = 'income' and t.status = 'posted') end)
    order by cl.status, cl.name)
    from app.clients cl
    where cl.company_id = c and cl.deleted_at is null
      and (q is null or cl.name ilike '%' || q || '%' or cl.company_name ilike '%' || q || '%' or cl.email ilike '%' || q || '%')), '[]');
end $$;

create or replace function public.get_client(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('projects.view'); cid uuid := (p->>'id')::uuid; fin boolean := app.has_perm('finance.view');
begin
  if not exists (select 1 from app.clients where id = cid and company_id = c and deleted_at is null) then raise exception 'Client not found'; end if;
  return (select to_jsonb(cl) from app.clients cl where cl.id = cid) || jsonb_build_object(
    'projects', coalesce((select jsonb_agg(app.project_json(pr.id, fin) order by pr.created_at desc)
                 from app.projects pr where pr.client_id = cid and pr.deleted_at is null), '[]'),
    'payments', case when fin then coalesce((select jsonb_agg(app.txn_json(t.id) order by t.txn_date desc)
                 from app.transactions t where t.client_id = cid and t.status = 'posted' and t.kind = 'income'), '[]') end,
    'received', case when fin then coalesce((select sum(t.base_amount) from app.transactions t where t.client_id = cid
                 and t.kind = 'income' and t.status = 'posted'), 0) end);
end $$;

-- ───────────────────────────── products

create or replace function public.save_product(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('projects.edit'); pid uuid;
begin
  pid := app.save_row('products', p, array['name', 'description', 'pricing_model', 'price', 'currency', 'status', 'color']);
  return (select to_jsonb(x) from app.products x where x.id = pid);
end $$;

create or replace function public.list_products(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('projects.view'); fin boolean := app.has_perm('finance.view');
begin
  return coalesce((select jsonb_agg(to_jsonb(pd) || jsonb_build_object(
      'projects', (select count(*) from app.projects pr where pr.product_id = pd.id and pr.deleted_at is null),
      'sales', case when fin then (select count(*) from app.transactions t where t.product_id = pd.id and t.kind = 'income' and t.status = 'posted') end,
      'revenue', case when fin then coalesce((select sum(t.base_amount) from app.transactions t where t.product_id = pd.id
                 and t.kind = 'income' and t.status = 'posted'), 0) end)
    order by pd.status, pd.name)
    from app.products pd where pd.company_id = c and pd.deleted_at is null), '[]');
end $$;

-- ───────────────────────────── projects and milestones

create or replace function app.project_json(pid uuid, fin boolean) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select (to_jsonb(pr) - case when fin then 'x' else 'contract_value' end) || jsonb_build_object(
    'client_name', cl.name, 'product_name', pd.name,
    'lead_name', app.member_name(pr.lead_member_id),
    'open_tasks', (select count(*) from app.tasks t where t.project_id = pr.id and t.deleted_at is null and t.status <> 'done'),
    'done_tasks', (select count(*) from app.tasks t where t.project_id = pr.id and t.deleted_at is null and t.status = 'done'),
    'received', case when fin then coalesce((select sum(t.base_amount) from app.transactions t where t.project_id = pr.id
                 and t.kind = 'income' and t.status = 'posted'), 0) end,
    'expenses', case when fin then coalesce((select sum(t.base_amount) from app.transactions t where t.project_id = pr.id
                 and t.kind = 'expense' and t.status = 'posted'), 0) end,
    'next_milestone', (select jsonb_build_object('title', m.title, 'due_date', m.due_date) from app.milestones m
                       where m.project_id = pr.id and m.deleted_at is null and m.due_date >= current_date order by m.due_date limit 1))
  from app.projects pr
  left join app.clients cl on cl.id = pr.client_id
  left join app.products pd on pd.id = pr.product_id
  where pr.id = pid
$$;

create or replace function public.save_project(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('projects.edit'); pid uuid; isnew boolean := nullif(p->>'id', '') is null; m jsonb; old_status text;
begin
  p := app.clean(p);
  if (p ? 'contract_value') and not app.has_perm('finance.view') then p := p - 'contract_value'; end if;
  if (p->>'client_id') is not null and not exists (select 1 from app.clients where id = (p->>'client_id')::uuid and company_id = c) then
    raise exception 'Choose a valid client';
  end if;
  if not isnew then select status into old_status from app.projects where id = (p->>'id')::uuid; end if;
  if p->>'status' = 'delivered' and coalesce(old_status, '') <> 'delivered' and (p->>'delivered_on') is null then
    p := p || jsonb_build_object('delivered_on', current_date);
  end if;
  pid := app.save_row('projects', p, array['name', 'client_id', 'product_id', 'type', 'status', 'contract_value', 'currency',
    'probability', 'start_date', 'deadline', 'delivered_on', 'lead_member_id', 'member_ids', 'progress', 'description', 'links', 'color']);
  if isnew then
    update app.projects set number = app.next_no(c, 'project') where id = pid;
    for m in select * from jsonb_array_elements(coalesce(p->'milestones', '[]')) loop
      insert into app.milestones (company_id, project_id, title, amount, due_date, sort, created_by)
      values (c, pid, m->>'title', coalesce((m->>'amount')::bigint, 0), nullif(m->>'due_date', '')::date,
              coalesce((m->>'sort')::int, 0), app.me_id());
    end loop;
  end if;
  return app.project_json(pid, app.has_perm('finance.view'));
end $$;

create or replace function public.list_projects(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('projects.view'); fin boolean := app.has_perm('finance.view'); st text[]; q text := nullif(trim(p->>'q'), '');
begin
  if jsonb_typeof(p->'statuses') = 'array' then
    select array_agg(x) into st from jsonb_array_elements_text(p->'statuses') x;
  end if;
  return coalesce((select jsonb_agg(app.project_json(pr.id, fin) order by pr.deadline nulls last, pr.created_at desc)
    from app.projects pr
    where pr.company_id = c and pr.deleted_at is null
      and (st is null or pr.status = any(st))
      and ((p->>'client_id') is null or pr.client_id = (p->>'client_id')::uuid)
      and (q is null or pr.name ilike '%' || q || '%')), '[]');
end $$;

create or replace function public.get_project(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('projects.view'); pid uuid := (p->>'id')::uuid; fin boolean := app.has_perm('finance.view');
begin
  if not exists (select 1 from app.projects where id = pid and company_id = c and deleted_at is null) then raise exception 'Project not found'; end if;
  return app.project_json(pid, fin) || jsonb_build_object(
    'milestones', coalesce((select jsonb_agg((to_jsonb(m) - case when fin then 'x' else 'amount' end) || jsonb_build_object(
        'received', case when fin then coalesce((select sum(t.base_amount) from app.transactions t where t.milestone_id = m.id
                     and t.kind = 'income' and t.status = 'posted'), 0) end) order by m.sort, m.due_date nulls last)
      from app.milestones m where m.project_id = pid and m.deleted_at is null), '[]'),
    'transactions', case when fin then coalesce((select jsonb_agg(app.txn_json(t.id) order by t.txn_date desc)
      from app.transactions t where t.project_id = pid and t.status = 'posted'), '[]') end,
    'shares', case when fin then coalesce((select jsonb_agg(jsonb_build_object('owner_id', s.owner_id, 'name', o.name, 'profit_pct', s.profit_pct))
      from app.project_shares s join app.owners o on o.id = s.owner_id where s.project_id = pid), '[]') end,
    'tasks', coalesce((select jsonb_agg(app.task_json(t.id) order by t.status = 'done', t.due_date nulls last)
      from app.tasks t where t.project_id = pid and t.deleted_at is null), '[]'),
    'meetings', coalesce((select jsonb_agg(jsonb_build_object('id', mt.id, 'title', mt.title, 'starts_at', mt.starts_at) order by mt.starts_at desc)
      from app.meetings mt where mt.project_id = pid and mt.deleted_at is null), '[]'),
    'ideas', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'title', i.title, 'status', i.status))
      from app.ideas i where i.converted_project_id = pid and i.deleted_at is null), '[]'),
    'undistributed', case when fin then coalesce((select sum(t.base_amount * app.pool_sign(t.kind)) from app.transactions t
      where t.project_id = pid and t.status = 'posted' and t.settled_in is null and t.kind in ('income', 'expense')), 0) end);
end $$;

create or replace function public.save_milestone(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('projects.edit'); mid uuid;
begin
  if nullif(p->>'id', '') is null and not exists (select 1 from app.projects where id = (p->>'project_id')::uuid and company_id = c) then
    raise exception 'Choose a valid project';
  end if;
  if nullif(p->>'id', '') is not null then p := p - 'project_id'; end if;
  mid := app.save_row('milestones', p, array['project_id', 'title', 'amount', 'due_date', 'sort']);
  return (select to_jsonb(m) from app.milestones m where m.id = mid);
end $$;

create or replace function public.set_project_shares(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('finance.distribute'); pid uuid := (p->>'project_id')::uuid; s numeric;
begin
  if not exists (select 1 from app.projects where id = pid and company_id = c) then raise exception 'Project not found'; end if;
  delete from app.project_shares where project_id = pid;
  if jsonb_array_length(coalesce(p->'lines', '[]')) > 0 then
    select sum((l->>'profit_pct')::numeric) into s from jsonb_array_elements(p->'lines') l;
    if abs(s - 100) > 0.001 then raise exception 'Project shares must add up to 100%% (now %)', s; end if;
    insert into app.project_shares (project_id, owner_id, profit_pct)
    select pid, (l->>'owner_id')::uuid, (l->>'profit_pct')::numeric from jsonb_array_elements(p->'lines') l
    where (l->>'owner_id')::uuid in (select id from app.owners where company_id = c);
  end if;
  perform app.touch(c, 'projects', pid);
  return jsonb_build_object('ok', true);
end $$;

-- ───────────────────────────── ideas

create or replace function app.idea_json(iid uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select to_jsonb(i) || jsonb_build_object(
    'author_name', app.member_name(i.author_id),
    'author_color', (select color from app.members where id = i.author_id),
    'category_name', k.name, 'category_color', k.color,
    'voice_count', (select count(*) from app.files f where f.entity_type = 'ideas' and f.entity_id = i.id and f.kind = 'voice' and f.deleted_at is null),
    'unheard', (select count(*) from app.files f where f.entity_type = 'ideas' and f.entity_id = i.id and f.kind = 'voice'
                and f.deleted_at is null and f.created_by is distinct from app.me_id()
                and not exists (select 1 from app.file_listens fl where fl.file_id = f.id and fl.member_id = app.me_id())),
    'voice_ms', (select coalesce(sum(duration_ms), 0) from app.files f where f.entity_type = 'ideas' and f.entity_id = i.id and f.kind = 'voice' and f.deleted_at is null),
    'comment_count', (select count(*) from app.comments cm where cm.entity_type = 'ideas' and cm.entity_id = i.id and cm.deleted_at is null),
    'score', (select coalesce(sum(value), 0) from app.idea_votes v where v.idea_id = i.id),
    'my_vote', (select value from app.idea_votes v where v.idea_id = i.id and v.member_id = app.me_id()),
    'ice', case when i.impact is not null and i.confidence is not null and i.ease is not null
                then round((i.impact * i.confidence * i.ease)::numeric / 10, 1) end,
    'project_name', (select name from app.projects where id = i.converted_project_id))
  from app.ideas i left join app.categories k on k.id = i.category_id
  where i.id = iid
$$;

create or replace function public.save_idea(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('ideas.edit'); iid uuid; isnew boolean := nullif(p->>'id', '') is null;
begin
  iid := app.save_row('ideas', p, array['title', 'summary', 'body', 'type', 'category_id', 'status', 'priority', 'impact',
    'confidence', 'ease', 'potential_revenue', 'effort', 'links', 'tags', 'pinned']);
  if isnew then
    update app.ideas set author_id = app.me_id(), number = app.next_no(c, 'idea') where id = iid;
    if not coalesce((p->>'silent')::boolean, false) then
      perform app.notify_all(c, 'idea', app.member_name(app.me_id()) || ' added an idea', (select title from app.ideas where id = iid),
                             '/ideas/' || iid, 'ideas.view');
    end if;
  end if;
  return app.idea_json(iid);
end $$;

create or replace function public.list_ideas(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('ideas.view'); q text := nullif(trim(p->>'q'), '');
begin
  return coalesce((select jsonb_agg(app.idea_json(i.id) order by i.pinned desc, i.updated_at desc)
    from app.ideas i
    where i.company_id = c and i.deleted_at is null
      and ((p->>'status') is null or i.status = p->>'status')
      and ((p->>'type') is null or i.type = p->>'type')
      and ((p->>'category_id') is null or i.category_id = (p->>'category_id')::uuid)
      and ((p->>'author_id') is null or i.author_id = (p->>'author_id')::uuid)
      and (not coalesce((p->>'unheard')::boolean, false) or exists (
            select 1 from app.files f where f.entity_type = 'ideas' and f.entity_id = i.id and f.kind = 'voice' and f.deleted_at is null
            and f.created_by is distinct from app.me_id()
            and not exists (select 1 from app.file_listens fl where fl.file_id = f.id and fl.member_id = app.me_id())))
      and (q is null or i.title ilike '%' || q || '%' or i.summary ilike '%' || q || '%' or i.body ilike '%' || q || '%'
           or exists (select 1 from app.files f where f.entity_type = 'ideas' and f.entity_id = i.id and f.transcript ilike '%' || q || '%'))), '[]');
end $$;

create or replace function app.file_json(fid uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select to_jsonb(f) || jsonb_build_object(
    'created_by_name', app.member_name(f.created_by),
    'created_by_color', (select color from app.members where id = f.created_by),
    'listened_by', coalesce((select jsonb_agg(jsonb_build_object('member_id', fl.member_id, 'name', app.member_name(fl.member_id),
                       'at', fl.listened_at) order by fl.listened_at) from app.file_listens fl where fl.file_id = f.id), '[]'),
    'heard_by_me', f.created_by = app.me_id() or exists (select 1 from app.file_listens fl where fl.file_id = f.id and fl.member_id = app.me_id()))
  from app.files f where f.id = fid
$$;

create or replace function app.files_json(entity text, eid uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(app.file_json(f.id) order by f.created_at), '[]')
  from app.files f where f.entity_type = entity and f.entity_id = eid and f.deleted_at is null
$$;



create or replace function app.comments_json(entity text, eid uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(to_jsonb(cm) || jsonb_build_object(
      'author_name', app.member_name(cm.created_by),
      'author_color', (select color from app.members where id = cm.created_by),
      'voice', case when cm.voice_file_id is not null then app.file_json(cm.voice_file_id) end)
    order by cm.created_at), '[]')
  from app.comments cm where cm.entity_type = entity and cm.entity_id = eid and cm.deleted_at is null
$$;

create or replace function public.get_idea(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('ideas.view'); iid uuid := (p->>'id')::uuid;
begin
  if not exists (select 1 from app.ideas where id = iid and company_id = c and deleted_at is null) then raise exception 'Idea not found'; end if;
  return app.idea_json(iid) || jsonb_build_object(
    'files', app.files_json('ideas', iid),
    'comments', app.comments_json('ideas', iid),
    'votes', coalesce((select jsonb_agg(jsonb_build_object('member_id', v.member_id, 'name', app.member_name(v.member_id), 'value', v.value))
              from app.idea_votes v where v.idea_id = iid), '[]'),
    'tasks', coalesce((select jsonb_agg(app.task_json(t.id) order by t.status = 'done', t.created_at)
              from app.tasks t where t.idea_id = iid and t.deleted_at is null), '[]'),
    'docs', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'kind', d.kind))
              from app.docs d where d.idea_id = iid and d.deleted_at is null), '[]'));
end $$;

create or replace function public.vote_idea(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('ideas.view'); iid uuid := (p->>'id')::uuid; v int := (p->>'value')::int;
begin
  if not exists (select 1 from app.ideas where id = iid and company_id = c) then raise exception 'Idea not found'; end if;
  if v is null or v = 0 then
    delete from app.idea_votes where idea_id = iid and member_id = app.me_id();
  else
    insert into app.idea_votes (idea_id, member_id, value) values (iid, app.me_id(), sign(v))
    on conflict (idea_id, member_id) do update set value = excluded.value;
  end if;
  perform app.touch(c, 'ideas', iid);
  return app.idea_json(iid);
end $$;

-- Turn an idea into a project, task or document (keeps the link back).
create or replace function public.convert_idea(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('ideas.edit'); i app.ideas; nid uuid; target text := p->>'to';
begin
  select * into i from app.ideas where id = (p->>'id')::uuid and company_id = c and deleted_at is null;
  if i.id is null then raise exception 'Idea not found'; end if;
  if target = 'project' then
    perform app.require('projects.edit');
    insert into app.projects (company_id, number, name, type, status, description, created_by)
    values (c, app.next_no(c, 'project'), i.title,
            case i.type when 'saas' then 'saas' when 'product' then 'product' when 'app' then 'product' else 'internal' end,
            'planned', coalesce(i.summary, '') || case when i.body is not null then E'\n\n' || i.body else '' end, app.me_id())
    returning id into nid;
    update app.ideas set converted_project_id = nid, status = case when status in ('new', 'discussing', 'researching', 'validated') then 'planned' else status end
    where id = i.id;
    return jsonb_build_object('type', 'projects', 'id', nid, 'link', '/projects/' || nid);
  elsif target = 'task' then
    perform app.require('plan.edit');
    insert into app.tasks (company_id, title, notes, idea_id, assignee_id, created_by)
    values (c, coalesce(nullif(p->>'title', ''), 'Follow up: ' || i.title), i.summary, i.id, app.me_id(), app.me_id()) returning id into nid;
    return jsonb_build_object('type', 'tasks', 'id', nid, 'link', '/plan/tasks?task=' || nid);
  elsif target = 'doc' then
    perform app.require('plan.edit');
    insert into app.docs (company_id, title, kind, body, idea_id, created_by, updated_by)
    values (c, i.title, case when i.type = 'strategy' then 'strategy' else 'dev_plan' end,
            '# ' || i.title || E'\n\n' || coalesce(i.summary, '') || E'\n\n' || coalesce(i.body, ''), i.id, app.me_id(), app.me_id())
    returning id into nid;
    return jsonb_build_object('type', 'docs', 'id', nid, 'link', '/plan/docs/' || nid);
  else
    raise exception 'Choose what to turn this idea into';
  end if;
end $$;

-- ───────────────────────────── files and comments

create or replace function app.require_entity_edit(c uuid, entity text, eid uuid) returns void
language plpgsql stable security definer set search_path = app, public as $$
declare mod text := app.module_of(entity);
begin
  if mod is null or not app.entity_exists(c, entity, eid) then raise exception 'That record no longer exists'; end if;
  if mod = 'ideas' then
    if not app.has_perm('ideas.view') then raise exception 'You don''t have permission to do this'; end if;
  elsif not app.has_perm(mod || '.edit') and not (mod = 'plan' and app.has_perm('plan.view')) then
    raise exception 'You don''t have permission to do this';
  end if;
end $$;

create or replace function public.add_file(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.cid(); fid uuid; et text := p->>'entity_type'; eid uuid := (p->>'entity_id')::uuid;
begin
  perform app.require_entity_edit(c, et, eid);
  if coalesce(p->>'path', '') = '' then raise exception 'Upload failed: missing file path'; end if;
  if position(c::text in p->>'path') <> 1 then raise exception 'Invalid file path'; end if;
  insert into app.files (company_id, entity_type, entity_id, kind, path, name, mime, size, duration_ms, waveform,
                         transcript, transcript_status, transcript_lang, created_by)
  values (c, et, eid, coalesce(nullif(p->>'kind', ''), 'document'), p->>'path', nullif(p->>'name', ''), nullif(p->>'mime', ''),
          nullif(p->>'size', '')::bigint, nullif(p->>'duration_ms', '')::int, p->'waveform',
          nullif(p->>'transcript', ''), coalesce(nullif(p->>'transcript_status', ''), 'none'), nullif(p->>'transcript_lang', ''), app.me_id())
  returning id into fid;
  if coalesce(p->>'kind', '') = 'voice' and et = 'ideas' and not coalesce((p->>'silent')::boolean, false) then
    perform app.notify_all(c, 'voice', app.member_name(app.me_id()) || ' recorded a voice note',
      app.entity_title(et, eid), app.entity_link(et, eid), 'ideas.view');
  end if;
  perform app.touch(c, et, eid);
  return app.file_json(fid);
end $$;

create or replace function public.update_file(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.cid(); f app.files;
begin
  select * into f from app.files where id = (p->>'id')::uuid and company_id = c and deleted_at is null;
  if f.id is null then raise exception 'File not found'; end if;
  perform app.require_entity_edit(c, f.entity_type, f.entity_id);
  update app.files set
    name = case when p ? 'name' then p->>'name' else name end,
    transcript = case when p ? 'transcript' then p->>'transcript' else transcript end,
    transcript_status = coalesce(nullif(p->>'transcript_status', ''), case when p ? 'transcript' then 'done' else transcript_status end),
    transcript_lang = case when p ? 'transcript_lang' then p->>'transcript_lang' else transcript_lang end,
    summary = case when p ? 'summary' then p->>'summary' else summary end
  where id = f.id;
  perform app.touch(c, f.entity_type, f.entity_id);
  return app.file_json(f.id);
end $$;

create or replace function public.listen_file(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.cid(); f app.files;
begin
  select * into f from app.files where id = (p->>'id')::uuid and company_id = c;
  if f.id is null then raise exception 'File not found'; end if;
  if f.created_by is distinct from app.me_id() then
    insert into app.file_listens (file_id, member_id) values (f.id, app.me_id()) on conflict do nothing;
    if found then perform app.touch(c, f.entity_type, f.entity_id); end if;
  end if;
  return app.file_json(f.id);
end $$;

create or replace function public.list_files(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.cid(); et text := p->>'entity_type'; eid uuid := (p->>'entity_id')::uuid;
begin
  if not app.entity_exists(c, et, eid) then raise exception 'That record no longer exists'; end if;
  if not app.has_perm(app.module_of(et) || '.view') then raise exception 'You don''t have permission to see these files'; end if;
  return app.files_json(et, eid);
end $$;

create or replace function public.list_comments(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.cid(); et text := p->>'entity_type'; eid uuid := (p->>'entity_id')::uuid;
begin
  if not app.entity_exists(c, et, eid) then raise exception 'That record no longer exists'; end if;
  if not app.has_perm(app.module_of(et) || '.view') then raise exception 'You don''t have permission to see this'; end if;
  return app.comments_json(et, eid);
end $$;

create or replace function public.add_comment(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  c uuid := app.cid(); et text := p->>'entity_type'; eid uuid := (p->>'entity_id')::uuid; cid uuid; m uuid;
  ttl text; who text := app.member_name(app.me_id());
begin
  if not app.entity_exists(c, et, eid) then raise exception 'That record no longer exists'; end if;
  if not app.has_perm(app.module_of(et) || '.view') then raise exception 'You don''t have permission to comment here'; end if;
  insert into app.comments (company_id, entity_type, entity_id, body, voice_file_id, created_by)
  values (c, et, eid, nullif(trim(p->>'body'), ''), nullif(p->>'voice_file_id', '')::uuid, app.me_id()) returning id into cid;
  ttl := app.entity_title(et, eid);
  -- notify the people involved: record author and earlier commenters
  for m in
    select distinct x from (
      select created_by as x from app.comments where entity_type = et and entity_id = eid and deleted_at is null
      union select author_id from app.ideas where id = eid and et = 'ideas'
      union select created_by from app.ideas where id = eid and et = 'ideas'
      union select assignee_id from app.tasks where id = eid and et = 'tasks'
      union select created_by from app.tasks where id = eid and et = 'tasks'
      union select lead_member_id from app.projects where id = eid and et = 'projects'
      union select unnest(attendee_ids) from app.meetings where id = eid and et = 'meetings'
    ) s where x is not null
  loop
    perform app.notify(c, m, 'comment', who || case when (p->>'voice_file_id') is not null then ' replied with a voice note' else ' commented' end,
                       ttl, app.entity_link(et, eid));
  end loop;
  perform app.touch(c, et, eid);
  return app.comments_json(et, eid);
end $$;

-- ───────────────────────────── tasks

create or replace function app.task_json(tid uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select to_jsonb(t) || jsonb_build_object(
    'assignee_name', app.member_name(t.assignee_id),
    'assignee_color', (select color from app.members where id = t.assignee_id),
    'project_name', (select name from app.projects where id = t.project_id),
    'idea_title', (select title from app.ideas where id = t.idea_id),
    'goal_title', (select title from app.goals where id = t.goal_id),
    'meeting_title', (select title from app.meetings where id = t.meeting_id),
    'comment_count', (select count(*) from app.comments cm where cm.entity_type = 'tasks' and cm.entity_id = t.id and cm.deleted_at is null),
    'overdue', t.status <> 'done' and t.due_date < current_date)
  from app.tasks t where t.id = tid
$$;

create or replace function public.save_task(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  c uuid := app.require('plan.edit'); tid uuid; old app.tasks; isnew boolean := nullif(p->>'id', '') is null; t app.tasks;
begin
  p := app.clean(p);
  if not isnew then select * into old from app.tasks where id = (p->>'id')::uuid and company_id = c; end if;
  if p->>'status' = 'done' and (isnew or old.status <> 'done') then
    p := p || jsonb_build_object('completed_at', now());
  elsif p ? 'status' and p->>'status' <> 'done' then
    p := p || jsonb_build_object('completed_at', null);
  end if;
  if isnew and not (p ? 'sort') then
    p := p || jsonb_build_object('sort', extract(epoch from now()));
  end if;
  tid := app.save_row('tasks', p, array['title', 'notes', 'status', 'priority', 'due_date', 'assignee_id', 'project_id', 'idea_id',
    'goal_id', 'meeting_id', 'checklist', 'repeat', 'sort', 'completed_at']);
  select * into t from app.tasks where id = tid;
  if t.assignee_id is not null and (isnew or old.assignee_id is distinct from t.assignee_id) then
    perform app.notify(c, t.assignee_id, 'task', app.member_name(app.me_id()) || ' gave you a task', t.title, '/plan/tasks?task=' || tid);
  end if;
  -- repeating task: when completed, create the next one
  if t.repeat <> 'none' and t.status = 'done' and (isnew or old.status <> 'done') then
    insert into app.tasks (company_id, title, notes, priority, due_date, assignee_id, project_id, goal_id, checklist, repeat, sort, created_by)
    values (c, t.title, t.notes, t.priority,
      case t.repeat when 'daily' then coalesce(t.due_date, current_date) + 1
                    when 'weekly' then coalesce(t.due_date, current_date) + 7
                    else (coalesce(t.due_date, current_date) + interval '1 month')::date end,
      t.assignee_id, t.project_id, t.goal_id,
      (select coalesce(jsonb_agg(x || '{"done": false}'::jsonb), '[]') from jsonb_array_elements(t.checklist) x),
      t.repeat, extract(epoch from now()), app.me_id());
    update app.tasks set repeat = 'none' where id = tid;
  end if;
  return app.task_json(tid);
end $$;

create or replace function public.list_tasks(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('plan.view'); v text := coalesce(p->>'view', 'all'); q text := nullif(trim(p->>'q'), '');
begin
  return coalesce((select jsonb_agg(app.task_json(t.id) order by
      case t.status when 'doing' then 0 when 'todo' then 1 else 2 end,
      case t.priority when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 else 3 end,
      t.due_date nulls last, t.sort)
    from app.tasks t
    where t.company_id = c and t.deleted_at is null
      and ((p->>'assignee_id') is null or t.assignee_id = (p->>'assignee_id')::uuid)
      and (not coalesce((p->>'mine')::boolean, false) or t.assignee_id = app.me_id())
      and ((p->>'project_id') is null or t.project_id = (p->>'project_id')::uuid)
      and ((p->>'status') is null or t.status = p->>'status')
      and (v <> 'today' or (t.status <> 'done' and t.due_date <= current_date) or (t.status = 'done' and t.completed_at::date = current_date))
      and (v <> 'upcoming' or (t.status <> 'done' and t.due_date > current_date))
      and (v <> 'open' or t.status <> 'done')
      and (v <> 'done' or t.status = 'done')
      and (q is null or t.title ilike '%' || q || '%' or t.notes ilike '%' || q || '%')
      and (v <> 'done' or t.completed_at > now() - interval '60 days')), '[]');
end $$;

-- ───────────────────────────── goals

create or replace function app.goal_progress(g app.goals) returns bigint
language sql stable security definer set search_path = app, public as $$
  select case g.metric
    when 'manual' then g.current_manual
    when 'revenue' then (select coalesce(sum(base_amount), 0) from app.transactions t where t.company_id = g.company_id
                          and t.status = 'posted' and t.kind = 'income' and t.txn_date between g.start_date and g.end_date)
    when 'profit' then (select coalesce(sum(case when kind = 'income' then base_amount else -base_amount end), 0) from app.transactions t
                          where t.company_id = g.company_id and t.status = 'posted' and t.kind in ('income', 'expense')
                          and t.txn_date between g.start_date and g.end_date)
    when 'sales_count' then (select count(*) from app.transactions t where t.company_id = g.company_id and t.status = 'posted'
                          and t.kind = 'income' and t.txn_date between g.start_date and g.end_date)
    when 'new_clients' then (select count(*) from app.clients cl where cl.company_id = g.company_id and cl.deleted_at is null
                          and cl.created_at::date between g.start_date and g.end_date)
    when 'projects_delivered' then (select count(*) from app.projects pr where pr.company_id = g.company_id and pr.deleted_at is null
                          and pr.delivered_on between g.start_date and g.end_date)
    end
$$;

create or replace function app.goal_json(gid uuid) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare g app.goals; cur bigint; money boolean; fin boolean := app.has_perm('finance.view');
begin
  select * into g from app.goals where id = gid;
  cur := app.goal_progress(g);
  money := g.metric in ('revenue', 'profit');
  return (to_jsonb(g) - case when money and not fin then 'target' else 'x' end) || jsonb_build_object(
    'current', case when money and not fin then null else cur end,
    'pct', least(round(100.0 * greatest(cur, 0) / g.target), 999),
    'owner_name', app.member_name(g.owner_member_id),
    'days_left', g.end_date - current_date,
    'elapsed_pct', case when g.end_date = g.start_date then 100
                        else least(100, greatest(0, round(100.0 * (current_date - g.start_date) / (g.end_date - g.start_date)))) end,
    'open_tasks', (select count(*) from app.tasks t where t.goal_id = g.id and t.status <> 'done' and t.deleted_at is null));
end $$;

create or replace function public.save_goal(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('plan.edit'); gid uuid;
begin
  gid := app.save_row('goals', p, array['title', 'description', 'metric', 'target', 'current_manual', 'unit', 'start_date',
                                         'end_date', 'owner_member_id', 'status']);
  return app.goal_json(gid);
end $$;

create or replace function public.list_goals(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(app.goal_json(g.id) order by g.status = 'active' desc, g.end_date), '[]')
  from app.goals g where g.company_id = app.require('plan.view') and g.deleted_at is null
    and ((p->>'status') is null or g.status = p->>'status')
$$;

-- ───────────────────────────── meetings and decisions

create or replace function app.meeting_json(mid uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select to_jsonb(m) || jsonb_build_object(
    'attendees', coalesce((select jsonb_agg(jsonb_build_object('id', mm.id, 'name', mm.full_name, 'color', mm.color))
                  from app.members mm where mm.id = any(m.attendee_ids)), '[]'),
    'project_name', (select name from app.projects where id = m.project_id),
    'decision_count', (select count(*) from app.decisions d where d.meeting_id = m.id and d.deleted_at is null),
    'task_count', (select count(*) from app.tasks t where t.meeting_id = m.id and t.deleted_at is null),
    'voice_count', (select count(*) from app.files f where f.entity_type = 'meetings' and f.entity_id = m.id and f.kind = 'voice' and f.deleted_at is null))
  from app.meetings m where m.id = mid
$$;

create or replace function public.save_meeting(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('plan.edit'); mid uuid; isnew boolean := nullif(p->>'id', '') is null; a uuid;
begin
  mid := app.save_row('meetings', p, array['title', 'starts_at', 'ends_at', 'location', 'agenda', 'notes', 'attendee_ids', 'project_id']);
  if isnew then
    for a in select unnest(attendee_ids) from app.meetings where id = mid loop
      perform app.notify(c, a, 'meeting', 'New meeting: ' || (select title from app.meetings where id = mid),
        to_char((select starts_at from app.meetings where id = mid), 'Dy DD Mon, HH24:MI'), '/plan/meetings/' || mid);
    end loop;
  end if;
  return app.meeting_json(mid);
end $$;

create or replace function public.list_meetings(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(app.meeting_json(m.id) order by
      case when coalesce(p->>'when', 'all') = 'past' then -extract(epoch from m.starts_at) else extract(epoch from m.starts_at) end), '[]')
  from app.meetings m where m.company_id = app.require('plan.view') and m.deleted_at is null
    and (coalesce(p->>'when', 'all') = 'all'
         or (p->>'when' = 'upcoming' and m.starts_at >= date_trunc('day', now()))
         or (p->>'when' = 'past' and m.starts_at < date_trunc('day', now())))
$$;

create or replace function public.get_meeting(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('plan.view'); mid uuid := (p->>'id')::uuid;
begin
  if not exists (select 1 from app.meetings where id = mid and company_id = c and deleted_at is null) then raise exception 'Meeting not found'; end if;
  return app.meeting_json(mid) || jsonb_build_object(
    'decisions', coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at) from app.decisions d where d.meeting_id = mid and d.deleted_at is null), '[]'),
    'tasks', coalesce((select jsonb_agg(app.task_json(t.id) order by t.created_at) from app.tasks t where t.meeting_id = mid and t.deleted_at is null), '[]'),
    'files', app.files_json('meetings', mid),
    'comments', app.comments_json('meetings', mid));
end $$;

create or replace function public.save_decision(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('plan.edit'); did uuid;
begin
  did := app.save_row('decisions', p, array['meeting_id', 'title', 'details', 'decided_on']);
  if nullif(p->>'id', '') is null then
    perform app.notify_all(c, 'decision', 'Decision recorded', (select title from app.decisions where id = did), '/plan/decisions', 'plan.view');
  end if;
  return (select to_jsonb(d) || jsonb_build_object('created_by_name', app.member_name(d.created_by)) from app.decisions d where d.id = did);
end $$;

create or replace function public.list_decisions(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(to_jsonb(d) || jsonb_build_object('created_by_name', app.member_name(d.created_by),
      'meeting_title', (select title from app.meetings where id = d.meeting_id)) order by d.decided_on desc, d.created_at desc), '[]')
  from app.decisions d where d.company_id = app.require('plan.view') and d.deleted_at is null
    and ((p->>'q') is null or d.title ilike '%' || (p->>'q') || '%' or d.details ilike '%' || (p->>'q') || '%')
$$;

-- ───────────────────────────── docs

create or replace function public.save_doc(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('plan.edit'); did uuid;
begin
  did := app.save_row('docs', p || jsonb_build_object('updated_by', app.me_id()),
    array['title', 'kind', 'status', 'body', 'idea_id', 'project_id', 'updated_by']);
  return (select to_jsonb(d) || jsonb_build_object('updated_by_name', app.member_name(d.updated_by)) from app.docs d where d.id = did);
end $$;

create or replace function public.list_docs(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg((to_jsonb(d) - 'body') || jsonb_build_object(
      'excerpt', left(regexp_replace(coalesce(d.body, ''), '[#*_>`\-\[\]]', '', 'g'), 180),
      'updated_by_name', app.member_name(d.updated_by)) order by d.status = 'archived', d.updated_at desc), '[]')
  from app.docs d where d.company_id = app.require('plan.view') and d.deleted_at is null
    and ((p->>'kind') is null or d.kind = p->>'kind')
$$;

create or replace function public.get_doc(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('plan.view'); did uuid := (p->>'id')::uuid;
begin
  if not exists (select 1 from app.docs where id = did and company_id = c and deleted_at is null) then raise exception 'Document not found'; end if;
  return (select to_jsonb(d) || jsonb_build_object(
      'updated_by_name', app.member_name(d.updated_by), 'created_by_name', app.member_name(d.created_by),
      'idea_title', (select title from app.ideas where id = d.idea_id),
      'project_name', (select name from app.projects where id = d.project_id))
    from app.docs d where d.id = did) || jsonb_build_object('comments', app.comments_json('docs', did));
end $$;
