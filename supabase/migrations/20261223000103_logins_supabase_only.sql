-- Company OS: sign-in by username (or email) and password, with no email sent.
-- The `logins` edge function creates and resets logins; these functions are the
-- database checks it relies on. Local (on-device) mode skips this file.

-- Is this a brand-new install? Only then does the default admin login work.
-- Called by the edge function with the service key, never by the app.
create or replace function public.login_setup_open() returns boolean
language sql stable security definer set search_path = app, public as $$
  select not exists (select 1 from app.companies)
$$;

-- The auth account for a login email, if there is one. Service key only.
create or replace function public.login_user_id(p jsonb) returns uuid
language sql stable security definer set search_path = auth, public as $$
  select id from auth.users where lower(email) = lower(trim(p->>'email')) limit 1
$$;

revoke execute on function public.login_setup_open() from public, anon, authenticated;
revoke execute on function public.login_user_id(jsonb) from public, anon, authenticated;
grant execute on function public.login_setup_open() to service_role;
grant execute on function public.login_user_id(jsonb) to service_role;

-- Before giving someone a password: may the caller manage people, and is this
-- login one of their company's members? Called as the signed-in caller.
create or replace function public.login_target(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('people.manage'); m app.members;
begin
  select * into m from app.members where company_id = c and lower(email) = lower(trim(p->>'email'));
  if m.id is null then
    raise exception 'Add this person in People first';
  end if;
  return jsonb_build_object('member_id', m.id, 'email', m.email);
end $$;

revoke execute on function public.login_target(jsonb) from public, anon;
grant execute on function public.login_target(jsonb) to authenticated;
