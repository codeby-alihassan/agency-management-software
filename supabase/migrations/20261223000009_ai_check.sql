-- Company OS: lets the server-side AI functions (supabase/functions/*) check the
-- caller before they spend paid API credits. Anyone who can see ideas or plans
-- can ask for a voice note to be written out or shortened.

create or replace function public.ai_check(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.cid();
begin
  if not (app.has_perm('ideas.view') or app.has_perm('plan.view')) then
    raise exception 'You don''t have permission to do this' using errcode = '42501';
  end if;
  return jsonb_build_object('company_id', c);
end $$;
