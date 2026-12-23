-- Company OS: Supabase-only security, storage and realtime.
-- Local (on-device) mode skips this file.

-- Nothing in schema app is reachable through the REST API. All reads and writes
-- go through the public.* functions, which check permissions themselves.
revoke all on schema app from public, anon, authenticated;
revoke all on all tables in schema app from public, anon, authenticated;
revoke all on all sequences in schema app from public, anon, authenticated;
revoke all on all functions in schema app from public, anon, authenticated;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'app' loop
    execute format('alter table app.%I enable row level security', t);
  end loop;
end $$;

-- Only signed-in users may call the API, never anonymous visitors.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- A null-safe company lookup for policies.
create or replace function app.my_company() returns uuid
language sql stable security definer set search_path = app, public as $$
  select company_id from app.members where user_id = auth.uid() and status = 'active' limit 1
$$;
grant usage on schema app to authenticated;
grant execute on function app.my_company() to authenticated;

-- Realtime: clients listen to app.changes (entity + id only, no data) and refetch.
grant select on app.changes to authenticated;
create policy changes_read on app.changes for select to authenticated
  using (company_id = app.my_company());
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table app.changes;
  end if;
exception when duplicate_object then null;
end $$;

-- Keep the change feed small.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('company-os-trim-changes', '17 3 * * *',
    $q$delete from app.changes where at < now() - interval '3 days'$q$);
exception when others then
  raise notice 'pg_cron not available; app.changes will be trimmed by the app';
end $$;

-- Storage: one private bucket. Paths always start with the company id.
insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 52428800)
on conflict (id) do update set public = false;

create policy files_read on storage.objects for select to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = app.my_company()::text);
create policy files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = app.my_company()::text);
create policy files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = app.my_company()::text
         and owner = auth.uid());
