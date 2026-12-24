-- Owners often share one sign-in, so the sign-in alone doesn't say who did something. The app sends the
-- owner picked in the form (or menu) with each request, and every change remembers it.
alter table app.audit_log add column owner_id uuid references app.owners(id) on delete set null;

-- The owner behind this request: the one that was picked, else the one this sign-in belongs to.
-- An owner with a sign-in of their own can't be picked by somebody else.
create or replace function app.acting_owner(c uuid, actor uuid) returns uuid
language plpgsql stable security definer set search_path = app, public as $$
declare picked text; o uuid;
begin
  if actor is null then return null; end if;
  picked := nullif(current_setting('request.headers', true), '')::jsonb->>'x-acting-owner';
  if picked ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    select id into o from app.owners
    where id = picked::uuid and company_id = c and status = 'active' and (member_id is null or member_id = actor);
  end if;
  return coalesce(o, (select id from app.owners where member_id = actor and company_id = c));
end $$;

create or replace function app.audit_owner() returns trigger
language plpgsql security definer set search_path = app, public as $$
begin
  new.owner_id := app.acting_owner(new.company_id, new.actor_id);
  return new;
end $$;
create trigger audit_owner before insert on app.audit_log for each row execute function app.audit_owner();

create or replace function app.actor_name(a app.audit_log) returns text
language sql stable security definer set search_path = app, public as $$
  select coalesce((select name from app.owners where id = a.owner_id), app.member_name(a.actor_id))
$$;

revoke execute on function app.acting_owner(uuid, uuid), app.audit_owner(), app.actor_name(app.audit_log) from public;

-- History and activity show that name.
do $$
declare
  f text; def text;
begin
  foreach f in array array['public.list_audit(jsonb)', 'public.get_transaction(jsonb)', 'public.activity(jsonb)'] loop
    def := pg_get_functiondef(f::regprocedure);
    if position('app.member_name(a.actor_id)' in def) = 0 then raise exception '% has changed', f; end if;
    def := replace(def, 'app.member_name(a.actor_id)', 'app.actor_name(a)');
    def := replace(def, '(select color from app.members where id = a.actor_id)',
      'coalesce((select color from app.owners where id = a.owner_id), (select color from app.members where id = a.actor_id))');
    execute def;
  end loop;
end $$;
