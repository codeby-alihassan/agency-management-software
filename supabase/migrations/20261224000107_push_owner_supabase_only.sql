-- Phone notifications name the owner who was picked. "You" is only for changes without one.
do $$
declare def text;
begin
  def := pg_get_functiondef('app.push_item(app.audit_log)'::regprocedure);
  if position('app.member_name(a.actor_id)' in def) = 0 then raise exception 'push_item has changed'; end if;
  execute replace(def, 'app.member_name(a.actor_id)', 'app.actor_name(a)');

  def := pg_get_functiondef('public.push_deliveries(jsonb)'::regprocedure);
  if position('pe.id = a.actor_id as own' in def) = 0 then raise exception 'push_deliveries has changed'; end if;
  execute replace(def, 'pe.id = a.actor_id as own', '(pe.id = a.actor_id and a.owner_id is null) as own');
end $$;
