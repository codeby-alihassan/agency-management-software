-- The activity feed showed a new record twice ("added" and then "updated"), because some saves
-- insert a row and then adjust it in the same transaction. Rows of one transaction share the same
-- timestamp, so an update at the exact moment of the record's creation is left out.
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
      -- one save can write a row and then adjust it (its number, totals); show that as one change
      and not (a.action = 'update' and exists (select 1 from app.audit_log a2 where a2.entity_type = a.entity_type
               and a2.entity_id = a.entity_id and a2.action = 'create' and a2.at = a.at))
      -- payment steps written together with a new project belong to that project's "added" line
      and not (a.entity_type = 'milestones' and a.action = 'create' and exists (select 1 from app.audit_log a3
               where a3.entity_type = 'projects' and a3.entity_id = (a.after->>'project_id')::uuid and a3.action = 'create' and a3.at = a.at))
      and ((p->>'before') is null or a.id < (p->>'before')::bigint)
    order by a.id desc
    limit least(coalesce((p->>'limit')::int, 30), 100)) x), '[]');
end $$;
