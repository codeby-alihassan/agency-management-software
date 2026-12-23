-- "Today" means today where the company is. Postgres runs in UTC, so between midnight and 5 AM
-- in Pakistan current_date was still yesterday: today's tasks didn't show, and entries got
-- yesterday's date. Every request resolves the company through app.cid() first, so that's
-- where the session's time zone is set. It's a session setting (not SET LOCAL) because
-- this function's own SET clause would undo a local one when it returns.
create or replace function app.cid() returns uuid
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid; tz text;
begin
  select m.company_id, co.timezone into c, tz
  from app.members m join app.companies co on co.id = m.company_id
  where m.user_id = auth.uid() and m.status = 'active' limit 1;
  if c is null then
    raise exception 'You are signed out or not a member of this company' using errcode = '28000';
  end if;
  if tz is not null and current_setting('timezone') is distinct from tz then
    perform set_config('timezone', tz, false);
  end if;
  return c;
end $$;
