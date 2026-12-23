-- Company OS: fixes from Supabase's security check after the first deploy.

-- Pin the search path of the small helper functions too, so no role can
-- shadow the tables or functions they use.
alter function app.bump_version() set search_path = app, public;
alter function app.check_entry_balanced() set search_path = app, public;
alter function app.clean(jsonb) set search_path = app, public;
alter function app.next_due(date, text) set search_path = app, public;
alter function app.kind_label(text) set search_path = app, public;
alter function app.pool_sign(text) set search_path = app, public;
alter function app.module_of(text) set search_path = app, public;
alter function app.entity_link(text, uuid) set search_path = app, public;

-- The journal balance check runs at commit, after the API function has returned,
-- so it runs as the signed-in user, who can't read app tables. Run it as the owner.
alter function app.check_entry_balanced() security definer;

-- Supabase's own RLS event-trigger function lives in public, so the earlier
-- "grant execute on all functions in schema public" reached it. Signed-in users
-- never need to call it.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from authenticated;
  end if;
end $$;
