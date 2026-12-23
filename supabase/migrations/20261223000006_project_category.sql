-- What kind of work a project is (website, mobile app, POS...), separate from the deal type
-- (custom build, our product, SaaS, maintenance), so reports can compare both.
alter table app.projects add column if not exists category text check (category is null or length(category) <= 60);

create or replace function public.save_project(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('projects.edit'); pid uuid; isnew boolean := nullif(p->>'id', '') is null; m jsonb; old_status text;
begin
  p := app.clean(p);
  -- columns with defaults: an empty value means "keep the default", not null
  if p ? 'type' and nullif(p->>'type', '') is null then p := p - 'type'; end if;
  if p ? 'status' and nullif(p->>'status', '') is null then p := p - 'status'; end if;
  if (p ? 'contract_value') and not app.has_perm('finance.view') then p := p - 'contract_value'; end if;
  if (p->>'client_id') is not null and not exists (select 1 from app.clients where id = (p->>'client_id')::uuid and company_id = c) then
    raise exception 'Choose a valid client';
  end if;
  if not isnew then select status into old_status from app.projects where id = (p->>'id')::uuid; end if;
  if p->>'status' = 'delivered' and coalesce(old_status, '') <> 'delivered' and (p->>'delivered_on') is null then
    p := p || jsonb_build_object('delivered_on', current_date);
  end if;
  pid := app.save_row('projects', p, array['name', 'client_id', 'product_id', 'type', 'category', 'status', 'contract_value', 'currency',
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
