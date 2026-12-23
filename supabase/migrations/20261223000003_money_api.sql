-- Company OS: money. Transactions, double-entry posting, distributions,
-- owner statements, loans, bills and reports.

-- ───────────────────────────── ledger helpers

create or replace function app.la(c uuid, k text, kd text) returns uuid
language plpgsql security definer set search_path = app, public as $$
declare aid uuid;
begin
  select id into aid from app.ledger_accounts where company_id = c and key = k;
  if aid is null then
    insert into app.ledger_accounts (company_id, key, kind) values (c, k, kd)
    on conflict (company_id, key) do nothing returning id into aid;
    if aid is null then
      select id into aid from app.ledger_accounts where company_id = c and key = k;
    end if;
  end if;
  return aid;
end $$;

create or replace function app.jl(e uuid, a uuid, amt bigint) returns void
language sql security definer set search_path = app, public as $$
  insert into app.journal_lines (entry_id, account_id, amount) select e, a, amt where amt <> 0;
$$;

-- Ledger balance for an exact key (debit positive).
create or replace function app.bal(c uuid, k text) returns bigint
language sql stable security definer set search_path = app, public as $$
  select coalesce(sum(l.amount), 0)::bigint from app.journal_lines l
  join app.ledger_accounts a on a.id = l.account_id
  where a.company_id = c and a.key = k
$$;

-- Ledger balance for all keys starting with a prefix (debit positive).
create or replace function app.balp(c uuid, prefix text) returns bigint
language sql stable security definer set search_path = app, public as $$
  select coalesce(sum(l.amount), 0)::bigint from app.journal_lines l
  join app.ledger_accounts a on a.id = l.account_id
  where a.company_id = c and a.key like prefix || '%'
$$;

-- Same, ignoring the journal entry of one transaction (used when editing).
create or replace function app.bal_excl(c uuid, k text, skip uuid) returns bigint
language sql stable security definer set search_path = app, public as $$
  select coalesce(sum(l.amount), 0)::bigint from app.journal_lines l
  join app.ledger_accounts a on a.id = l.account_id
  join app.journal_entries e on e.id = l.entry_id
  where a.company_id = c and a.key = k and (skip is null or e.txn_id is distinct from skip)
$$;

-- Builds the balanced journal entry for one transaction (replacing any previous one).
create or replace function app.post_txn(tid uuid) returns void
language plpgsql security definer set search_path = app, public as $$
declare
  t app.transactions;
  e uuid;
  a bigint;
  c uuid;
  m uuid;
begin
  select * into t from app.transactions where id = tid;
  delete from app.journal_entries where txn_id = tid;
  if t.id is null or t.status <> 'posted' then return; end if;
  c := t.company_id;
  a := t.base_amount;
  insert into app.journal_entries (company_id, txn_id, entry_date, memo)
  values (c, tid, t.txn_date, t.kind) returning id into e;
  if t.account_id is not null then
    m := app.la(c, 'money:' || t.account_id, 'asset');
  end if;
  case t.kind
    when 'income' then
      perform app.jl(e, m, a);
      perform app.jl(e, app.la(c, 'income:' || coalesce(t.category_id::text, 'none'), 'income'), -a);
    when 'expense' then
      perform app.jl(e, app.la(c, 'expense:' || coalesce(t.category_id::text, 'none'), 'expense'), a);
      perform app.jl(e, m, -a);
    when 'loan_in' then
      perform app.jl(e, m, a);
      perform app.jl(e, app.la(c, 'loan_payable:' || t.loan_id, 'liability'), -a);
    when 'loan_repay' then
      perform app.jl(e, app.la(c, 'loan_payable:' || t.loan_id, 'liability'), a);
      perform app.jl(e, m, -a);
    when 'credit_out' then
      perform app.jl(e, app.la(c, 'credit_receivable:' || t.loan_id, 'asset'), a);
      perform app.jl(e, m, -a);
    when 'credit_back' then
      perform app.jl(e, m, a);
      perform app.jl(e, app.la(c, 'credit_receivable:' || t.loan_id, 'asset'), -a);
    when 'owner_invest' then
      perform app.jl(e, m, a);
      perform app.jl(e, app.la(c, 'owner_capital:' || t.owner_id, 'equity'), -a);
    when 'capital_return' then
      perform app.jl(e, app.la(c, 'owner_capital:' || t.owner_id, 'equity'), a);
      perform app.jl(e, m, -a);
    when 'owner_advance' then
      perform app.jl(e, app.la(c, 'owner_advance:' || t.owner_id, 'equity'), a);
      perform app.jl(e, m, -a);
    when 'payout' then
      perform app.jl(e, app.la(c, 'owner_payable:' || t.owner_id, 'liability'), a);
      perform app.jl(e, m, -a);
    when 'transfer' then
      perform app.jl(e, app.la(c, 'money:' || t.to_account_id, 'asset'), a);
      perform app.jl(e, m, -a);
    when 'reserve_add' then
      perform app.jl(e, app.la(c, 'retained', 'equity'), a);
      perform app.jl(e, app.la(c, 'reserve', 'equity'), -a);
    when 'reserve_release' then
      perform app.jl(e, app.la(c, 'reserve', 'equity'), a);
      perform app.jl(e, app.la(c, 'retained', 'equity'), -a);
    when 'opening' then
      perform app.jl(e, m, a);
      perform app.jl(e, app.la(c, 'opening', 'equity'), -a);
  end case;
end $$;

-- ───────────────────────────── transactions

create or replace function app.kind_label(k text) returns text
language sql immutable as $$
  select case k
    when 'income' then 'Sale / income' when 'expense' then 'Expense'
    when 'loan_in' then 'Borrowed money' when 'loan_repay' then 'Loan repayment'
    when 'credit_out' then 'Credit given' when 'credit_back' then 'Credit returned'
    when 'owner_invest' then 'Owner investment' when 'owner_advance' then 'Owner advance'
    when 'capital_return' then 'Capital returned' when 'payout' then 'Owner payout'
    when 'transfer' then 'Transfer' when 'reserve_add' then 'Added to reserve'
    when 'reserve_release' then 'Released from reserve' when 'opening' then 'Opening balance'
    else k end
$$;

-- Validates and writes one transaction (insert when p has no id), then posts it.
create or replace function app.write_txn(c uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = app, public as $$
declare
  old app.transactions;
  r jsonb;
  t app.transactions;
  base text;
  tid uuid := nullif(p->>'id', '')::uuid;
  k text;
  lo app.loans;
  bal bigint;
  pr app.projects;
begin
  p := app.clean(p);
  select base_currency into base from app.companies where id = c;
  if tid is not null then
    select * into old from app.transactions where id = tid and company_id = c for update;
    if old.id is null then raise exception 'This entry no longer exists'; end if;
    if old.status = 'void' then raise exception 'Voided entries can''t be edited'; end if;
    if old.settled_in is not null then
      raise exception 'This entry is part of a profit distribution and is locked. Void that distribution first, or add a correcting entry.';
    end if;
    if p ? 'version' and old.version <> (p->>'version')::int then
      raise exception 'Someone else changed this entry just now. Reload it and try again.' using errcode = '40001';
    end if;
    r := to_jsonb(old) || (p - 'id' - 'company_id' - 'status' - 'settled_in' - 'created_by' - 'created_at' - 'number' - 'version');
  else
    r := p - 'status' - 'settled_in' - 'number';
  end if;

  k := r->>'kind';
  if k is null or k not in ('income', 'expense', 'loan_in', 'loan_repay', 'credit_out', 'credit_back',
      'owner_invest', 'owner_advance', 'capital_return', 'payout', 'transfer', 'reserve_add', 'reserve_release', 'opening') then
    raise exception 'Choose what kind of entry this is';
  end if;
  if coalesce((r->>'amount')::numeric, 0) <= 0 then raise exception 'Enter an amount greater than zero'; end if;
  if (r->>'amount')::numeric <> trunc((r->>'amount')::numeric) then raise exception 'Amount must be in whole paisa'; end if;

  r := r || jsonb_build_object(
    'txn_date', coalesce(nullif(r->>'txn_date', ''), current_date::text),
    'currency', upper(coalesce(nullif(r->>'currency', ''), base)),
    'fx_rate', coalesce(nullif(r->>'fx_rate', '')::numeric, 1));
  if r->>'currency' = base then
    r := r || jsonb_build_object('fx_rate', 1, 'base_amount', (r->>'amount')::bigint);
  else
    if (r->>'fx_rate')::numeric <= 0 or (r->>'fx_rate')::numeric = 1 then
      raise exception 'Enter the exchange rate to % for this % amount', base, r->>'currency';
    end if;
    r := r || jsonb_build_object('base_amount', round((r->>'amount')::numeric * (r->>'fx_rate')::numeric)::bigint);
  end if;

  -- keep only the links that make sense for this kind
  if k not in ('income', 'expense') then
    r := r || jsonb_build_object('category_id', null, 'product_id', null, 'milestone_id', null);
    if k not in ('transfer') then r := r || jsonb_build_object('project_id', null, 'client_id', null); end if;
  end if;
  if k <> 'income' then r := r || jsonb_build_object('milestone_id', null); end if;
  if k <> 'expense' then r := r || jsonb_build_object('bill_id', null); end if;
  if k not in ('loan_in', 'loan_repay', 'credit_out', 'credit_back') then r := r || jsonb_build_object('loan_id', null); end if;
  if k not in ('owner_invest', 'owner_advance', 'capital_return', 'payout') then r := r || jsonb_build_object('owner_id', null); end if;
  if k <> 'payout' then r := r || jsonb_build_object('distribution_ref', null); end if;
  if k <> 'transfer' then r := r || jsonb_build_object('to_account_id', null); end if;
  if k = 'transfer' then r := r || jsonb_build_object('project_id', null, 'client_id', null); end if;
  if k in ('reserve_add', 'reserve_release') then r := r || jsonb_build_object('account_id', null); end if;

  if k not in ('reserve_add', 'reserve_release') then
    if (r->>'account_id') is null then raise exception 'Choose the account the money moved through'; end if;
    if not exists (select 1 from app.money_accounts where id = (r->>'account_id')::uuid and company_id = c) then
      raise exception 'Choose a valid account';
    end if;
  end if;
  if k = 'transfer' then
    if (r->>'to_account_id') is null then raise exception 'Choose the account the money went to'; end if;
    if r->>'to_account_id' = r->>'account_id' then raise exception 'Choose two different accounts'; end if;
    if not exists (select 1 from app.money_accounts where id = (r->>'to_account_id')::uuid and company_id = c) then
      raise exception 'Choose a valid account';
    end if;
  end if;

  if k in ('income', 'expense') then
    if (r->>'category_id') is null then
      r := r || jsonb_build_object('category_id', (select id from app.categories where company_id = c and kind = k
        order by (name in ('Other income', 'Other expense')) desc, sort limit 1));
    elsif not exists (select 1 from app.categories where id = (r->>'category_id')::uuid and company_id = c and kind = k) then
      raise exception 'Choose a % category', case k when 'income' then 'sales' else 'expense' end;
    end if;
    if (r->>'milestone_id') is not null then
      select p2.* into pr from app.projects p2 join app.milestones ms on ms.project_id = p2.id
      where ms.id = (r->>'milestone_id')::uuid and ms.company_id = c;
      if pr.id is null then raise exception 'Choose a valid payment milestone'; end if;
      r := r || jsonb_build_object('project_id', pr.id);
    end if;
    if (r->>'project_id') is not null then
      select * into pr from app.projects where id = (r->>'project_id')::uuid and company_id = c;
      if pr.id is null then raise exception 'Choose a valid project'; end if;
      if (r->>'client_id') is null and pr.client_id is not null then
        r := r || jsonb_build_object('client_id', pr.client_id);
      end if;
    end if;
  end if;

  if k in ('loan_in', 'loan_repay', 'credit_out', 'credit_back') then
    if (r->>'loan_id') is null then raise exception 'Choose the loan or credit this belongs to'; end if;
    select * into lo from app.loans where id = (r->>'loan_id')::uuid and company_id = c;
    if lo.id is null then raise exception 'Choose a valid loan'; end if;
    if k in ('loan_in', 'loan_repay') and lo.direction <> 'borrowed' then raise exception 'This is money you lent, not borrowed'; end if;
    if k in ('credit_out', 'credit_back') and lo.direction <> 'lent' then raise exception 'This is money you borrowed, not lent'; end if;
    if k = 'loan_repay' then
      bal := -app.bal_excl(c, 'loan_payable:' || lo.id, tid);
      if (r->>'base_amount')::bigint > bal then
        raise exception 'Repayment is more than the % still owed', bal;
      end if;
    end if;
    if k = 'credit_back' then
      bal := app.bal_excl(c, 'credit_receivable:' || lo.id, tid);
      if (r->>'base_amount')::bigint > bal then
        raise exception 'This is more than the % still owed to you', bal;
      end if;
    end if;
  end if;

  if k in ('owner_invest', 'owner_advance', 'capital_return', 'payout') then
    if (r->>'owner_id') is null then raise exception 'Choose the owner'; end if;
    if not exists (select 1 from app.owners where id = (r->>'owner_id')::uuid and company_id = c) then
      raise exception 'Choose a valid owner';
    end if;
    if k = 'payout' then
      bal := -app.bal_excl(c, 'owner_payable:' || (r->>'owner_id'), tid);
      if (r->>'base_amount')::bigint > bal then
        raise exception 'This owner is only owed % right now. Record extra money as an owner advance.', bal;
      end if;
    end if;
    if k = 'capital_return' then
      bal := -app.bal_excl(c, 'owner_capital:' || (r->>'owner_id'), tid);
      if (r->>'base_amount')::bigint > bal then
        raise exception 'This is more than the % this owner invested', bal;
      end if;
    end if;
  end if;

  if k = 'reserve_release' then
    bal := -app.bal_excl(c, 'reserve', tid);
    if (r->>'base_amount')::bigint > bal then raise exception 'The reserve only has % in it', bal; end if;
  end if;

  t := jsonb_populate_record(null::app.transactions, r);
  if tid is null then
    insert into app.transactions (company_id, number, kind, txn_date, amount, currency, fx_rate, base_amount,
      account_id, to_account_id, category_id, project_id, client_id, product_id, milestone_id, owner_id, loan_id,
      bill_id, distribution_ref, title, notes, reference, tags, created_by, updated_by)
    values (c, app.next_no(c, 'txn'), t.kind, t.txn_date, t.amount, t.currency, t.fx_rate, t.base_amount,
      t.account_id, t.to_account_id, t.category_id, t.project_id, t.client_id, t.product_id, t.milestone_id, t.owner_id,
      t.loan_id, t.bill_id, t.distribution_ref, nullif(trim(t.title), ''), t.notes, t.reference, coalesce(t.tags, '{}'),
      app.me_id(), app.me_id())
    returning id into tid;
  else
    update app.transactions set
      kind = t.kind, txn_date = t.txn_date, amount = t.amount, currency = t.currency, fx_rate = t.fx_rate,
      base_amount = t.base_amount, account_id = t.account_id, to_account_id = t.to_account_id,
      category_id = t.category_id, project_id = t.project_id, client_id = t.client_id, product_id = t.product_id,
      milestone_id = t.milestone_id, owner_id = t.owner_id, loan_id = t.loan_id, bill_id = t.bill_id,
      distribution_ref = t.distribution_ref, title = nullif(trim(t.title), ''), notes = t.notes,
      reference = t.reference, tags = coalesce(t.tags, '{}'), updated_by = app.me_id()
    where id = tid;
  end if;
  perform app.post_txn(tid);
  return tid;
end $$;

-- internal insert used by setup and bills (no permission check: callers check)
create or replace function app.insert_txn(c uuid, p jsonb) returns uuid
language sql security definer set search_path = app, public as $$
  select app.write_txn(c, p - 'id')
$$;

create or replace function app.txn_json(tid uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select to_jsonb(t) || jsonb_build_object(
    'kind_label', app.kind_label(t.kind),
    'account_name', a.name, 'to_account_name', a2.name,
    'category_name', k.name, 'category_color', k.color,
    'project_name', pr.name, 'client_name', cl.name, 'product_name', pd.name, 'milestone_title', ms.title,
    'owner_name', o.name, 'owner_color', o.color, 'loan_party', lo.party_name,
    'created_by_name', app.member_name(t.created_by), 'updated_by_name', app.member_name(t.updated_by),
    'settled_number', d.number,
    'attachments', (select count(*) from app.files f where f.entity_type = 'transactions' and f.entity_id = t.id and f.deleted_at is null))
  from app.transactions t
  left join app.money_accounts a on a.id = t.account_id
  left join app.money_accounts a2 on a2.id = t.to_account_id
  left join app.categories k on k.id = t.category_id
  left join app.projects pr on pr.id = t.project_id
  left join app.clients cl on cl.id = t.client_id
  left join app.products pd on pd.id = t.product_id
  left join app.milestones ms on ms.id = t.milestone_id
  left join app.owners o on o.id = t.owner_id
  left join app.loans lo on lo.id = t.loan_id
  left join app.distributions d on d.id = t.settled_in
  where t.id = tid
$$;

create or replace function public.save_transaction(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid; tid uuid;
begin
  if p->>'kind' = 'payout' or (nullif(p->>'id', '') is not null and
     (select kind from app.transactions where id = (p->>'id')::uuid) = 'payout') then
    c := app.require('finance.distribute');
  else
    c := app.require('finance.edit');
  end if;
  tid := app.write_txn(c, p);
  return app.txn_json(tid);
end $$;

create or replace function public.void_transaction(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('finance.edit'); t app.transactions;
begin
  select * into t from app.transactions where id = (p->>'id')::uuid and company_id = c for update;
  if t.id is null then raise exception 'This entry no longer exists'; end if;
  if t.status = 'void' then return app.txn_json(t.id); end if;
  if t.settled_in is not null then
    raise exception 'This entry is part of a profit distribution. Void that distribution first.';
  end if;
  if coalesce(trim(p->>'reason'), '') = '' then raise exception 'Give a reason for voiding'; end if;
  if t.kind in ('loan_in', 'credit_out') then
    -- voiding the original loan must not leave repayments larger than the loan
    if (t.kind = 'loan_in' and -app.bal_excl(c, 'loan_payable:' || t.loan_id, t.id) < 0)
       or (t.kind = 'credit_out' and app.bal_excl(c, 'credit_receivable:' || t.loan_id, t.id) < 0) then
      raise exception 'Void the repayments of this loan first';
    end if;
  end if;
  update app.transactions set status = 'void', void_reason = trim(p->>'reason'), updated_by = app.me_id() where id = t.id;
  perform app.post_txn(t.id);
  if t.bill_id is not null then
    update app.bills set last_txn_id = null where id = t.bill_id and last_txn_id = t.id;
  end if;
  return app.txn_json(t.id);
end $$;

create or replace function public.list_transactions(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare
  c uuid := app.require('finance.view');
  q text := nullif(trim(p->>'q'), '');
  kinds text[];
  lim int := least(coalesce((p->>'limit')::int, 50), 500);
  off int := coalesce((p->>'offset')::int, 0);
  res jsonb;
begin
  if jsonb_typeof(p->'kinds') = 'array' then
    select array_agg(x) into kinds from jsonb_array_elements_text(p->'kinds') x;
  end if;
  with f as (
    select t.* from app.transactions t
    where t.company_id = c
      and (coalesce(p->>'status', 'posted') = 'all' or t.status = coalesce(p->>'status', 'posted'))
      and (kinds is null or t.kind = any(kinds))
      and ((p->>'account_id') is null or t.account_id = (p->>'account_id')::uuid or t.to_account_id = (p->>'account_id')::uuid)
      and ((p->>'project_id') is null or t.project_id = (p->>'project_id')::uuid)
      and ((p->>'client_id') is null or t.client_id = (p->>'client_id')::uuid)
      and ((p->>'owner_id') is null or t.owner_id = (p->>'owner_id')::uuid)
      and ((p->>'category_id') is null or t.category_id = (p->>'category_id')::uuid)
      and ((p->>'loan_id') is null or t.loan_id = (p->>'loan_id')::uuid)
      and ((p->>'product_id') is null or t.product_id = (p->>'product_id')::uuid)
      and ((p->>'from') is null or t.txn_date >= (p->>'from')::date)
      and ((p->>'to') is null or t.txn_date <= (p->>'to')::date)
      and ((p->>'settled') is null or (p->>'settled' = 'yes') = (t.settled_in is not null))
      and (q is null or t.title ilike '%' || q || '%' or t.notes ilike '%' || q || '%' or t.reference ilike '%' || q || '%'
           or t.number::text = q or exists (select 1 from app.clients cl where cl.id = t.client_id and cl.name ilike '%' || q || '%')
           or exists (select 1 from app.projects pr where pr.id = t.project_id and pr.name ilike '%' || q || '%'))
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'sum_in', (select coalesce(sum(base_amount), 0) from f where status = 'posted' and kind in ('income', 'loan_in', 'credit_back', 'owner_invest', 'opening')),
    'sum_out', (select coalesce(sum(base_amount), 0) from f where status = 'posted' and kind in ('expense', 'loan_repay', 'credit_out', 'owner_advance', 'capital_return', 'payout')),
    'items', coalesce((select jsonb_agg(app.txn_json(x.id) order by x.txn_date desc, x.created_at desc)
              from (select id, txn_date, created_at from f order by txn_date desc, created_at desc limit lim offset off) x), '[]'))
  into res;
  return res;
end $$;

create or replace function public.get_transaction(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('finance.view'); tid uuid := (p->>'id')::uuid;
begin
  if not exists (select 1 from app.transactions where id = tid and company_id = c) then
    raise exception 'This entry no longer exists';
  end if;
  return app.txn_json(tid) || jsonb_build_object(
    'history', coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'at', a.at, 'actor_name', app.member_name(a.actor_id),
        'before', a.before, 'after', a.after) order by a.at desc)
      from app.audit_log a where a.entity_type = 'transactions' and a.entity_id = tid), '[]'),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('key', la.key, 'kind', la.kind, 'amount', l.amount) order by l.amount desc)
      from app.journal_lines l join app.journal_entries e on e.id = l.entry_id join app.ledger_accounts la on la.id = l.account_id
      where e.txn_id = tid), '[]'));
end $$;

-- ───────────────────────────── positions and overview

create or replace function app.position(c uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select jsonb_build_object(
    'cash', app.balp(c, 'money:'),
    'reserve', -app.bal(c, 'reserve'),
    'owed_to_owners', -app.balp(c, 'owner_payable:'),
    'undistributed', -(app.balp(c, 'income:') + app.balp(c, 'expense:') + app.bal(c, 'retained')),
    'borrowed', -app.balp(c, 'loan_payable:'),
    'capital', -app.balp(c, 'owner_capital:'),
    'opening', -app.bal(c, 'opening'),
    'credit_given', app.balp(c, 'credit_receivable:'),
    'advances', app.balp(c, 'owner_advance:'))
$$;

create or replace function app.pool_sign(k text) returns int
language sql immutable as $$
  select case k when 'income' then 1 when 'reserve_release' then 1 when 'expense' then -1 when 'reserve_add' then -1 else 0 end
$$;

create or replace function app.pool(c uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select jsonb_build_object(
    'income', coalesce(sum(base_amount) filter (where kind = 'income'), 0),
    'expenses', coalesce(sum(base_amount) filter (where kind = 'expense'), 0),
    'adjustments', coalesce(sum(base_amount * app.pool_sign(kind)) filter (where kind in ('reserve_add', 'reserve_release')), 0),
    'net', coalesce(sum(base_amount * app.pool_sign(kind)), 0),
    'count', count(*),
    'oldest', min(txn_date))
  from app.transactions
  where company_id = c and status = 'posted' and settled_in is null
    and kind in ('income', 'expense', 'reserve_add', 'reserve_release')
$$;

create or replace function app.owner_balances(c uuid, f date, t date) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id, 'name', o.name, 'color', o.color, 'status', o.status, 'member_id', o.member_id,
    'profit_pct', l.profit_pct, 'ownership_pct', l.ownership_pct,
    'payable', -app.bal(c, 'owner_payable:' || o.id),
    'advance', app.bal(c, 'owner_advance:' || o.id),
    'capital', -app.bal(c, 'owner_capital:' || o.id),
    'loan_to_company', coalesce((select -sum(app.bal(c, 'loan_payable:' || lo.id)) from app.loans lo where lo.owner_id = o.id), 0),
    'earned', coalesce((select sum(s.share) from app.distribution_shares s join app.distributions d on d.id = s.distribution_id
                        where s.owner_id = o.id and d.status = 'confirmed'
                          and coalesce(d.confirmed_at::date, d.created_at::date) between f and t), 0),
    'paid', coalesce((select sum(x.base_amount) from app.transactions x where x.owner_id = o.id and x.kind = 'payout'
                        and x.status = 'posted' and x.txn_date between f and t), 0),
    'earned_all', coalesce((select sum(s.share) from app.distribution_shares s join app.distributions d on d.id = s.distribution_id
                        where s.owner_id = o.id and d.status = 'confirmed'), 0)
  ) order by o.status, o.created_at), '[]')
  from app.owners o
  left join app.share_rule_lines l on l.owner_id = o.id and l.rule_id = app.current_rule(c)
  where o.company_id = c
$$;

create or replace function app.account_balances(c uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('balance', app.bal(c, 'money:' || a.id),
      'last_date', (select max(t.txn_date) from app.transactions t where t.status = 'posted' and (t.account_id = a.id or t.to_account_id = a.id)))
    order by a.is_archived, a.sort, a.created_at), '[]')
  from app.money_accounts a where a.company_id = c
$$;

create or replace function app.period_totals(c uuid, f date, t date) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select jsonb_build_object(
    'income', coalesce(sum(base_amount) filter (where kind = 'income'), 0),
    'expenses', coalesce(sum(base_amount) filter (where kind = 'expense'), 0),
    'profit', coalesce(sum(base_amount) filter (where kind = 'income'), 0) - coalesce(sum(base_amount) filter (where kind = 'expense'), 0),
    'sales_count', count(*) filter (where kind = 'income'))
  from app.transactions
  where company_id = c and status = 'posted' and txn_date between f and t and kind in ('income', 'expense')
$$;

create or replace function app.receivables(c uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  with pr as (
    select p.id, p.name, p.contract_value, p.deadline, p.client_id,
      coalesce((select sum(t.base_amount) from app.transactions t where t.project_id = p.id and t.kind = 'income' and t.status = 'posted'), 0) as received
    from app.projects p
    where p.company_id = c and p.deleted_at is null and p.status in ('planned', 'active', 'on_hold', 'delivered', 'maintenance')
      and coalesce(p.contract_value, 0) > 0
  ), ms as (
    select m.id, m.title, m.amount, m.due_date, m.project_id, pj.name as project_name,
      coalesce((select sum(t.base_amount) from app.transactions t where t.milestone_id = m.id and t.kind = 'income' and t.status = 'posted'), 0) as received
    from app.milestones m join app.projects pj on pj.id = m.project_id
    where m.company_id = c and m.deleted_at is null and pj.deleted_at is null and pj.status not in ('lost', 'closed', 'lead', 'proposal', 'negotiation')
  )
  select jsonb_build_object(
    'pending', coalesce((select sum(greatest(contract_value - received, 0)) from pr), 0),
    'projects', coalesce((select count(*) from pr where contract_value > received), 0),
    'overdue', coalesce((select sum(amount - received) from ms where due_date < current_date and amount > received), 0),
    'due', coalesce((select jsonb_agg(x order by x.due_date) from (
        select ms.id, ms.title, ms.project_id, ms.project_name, ms.due_date, ms.amount - ms.received as amount,
               ms.due_date < current_date as overdue
        from ms where ms.amount > ms.received and ms.due_date is not null
        order by ms.due_date limit 6) x), '[]'))
$$;

create or replace function public.money_overview(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare
  c uuid := app.require('finance.view');
  f date := coalesce(nullif(p->>'from', '')::date, date_trunc('month', current_date)::date);
  t date := coalesce(nullif(p->>'to', '')::date, current_date);
  len int := t - f;
begin
  return jsonb_build_object(
    'from', f, 'to', t,
    'period', app.period_totals(c, f, t),
    'previous', app.period_totals(c, f - len - 1, f - 1),
    'position', app.position(c),
    'pool', app.pool(c),
    'accounts', app.account_balances(c),
    'owners', app.owner_balances(c, f, t),
    'receivables', app.receivables(c),
    'loans', jsonb_build_object(
      'borrowed', -app.balp(c, 'loan_payable:'),
      'lent', app.balp(c, 'credit_receivable:'),
      'open', (select count(*) from app.loans where company_id = c and status = 'open')),
    'bills', (select jsonb_build_object(
        'overdue', count(*) filter (where due_date < current_date),
        'due_soon', count(*) filter (where due_date between current_date and current_date + remind_days),
        'due_amount', coalesce(sum(amount) filter (where due_date <= current_date + remind_days), 0))
      from app.bills where company_id = c and status = 'open' and deleted_at is null),
    'pending_distributions', (select count(*) from app.distributions where company_id = c and status = 'pending'));
end $$;

-- ───────────────────────────── distributions

create or replace function app.dist_owner_pcts(c uuid, proj uuid) returns table (owner_id uuid, pct numeric)
language sql stable security definer set search_path = app, public as $$
  select s.owner_id, s.profit_pct from app.project_shares s
  where proj is not null and s.project_id = proj
  union all
  select l.owner_id, l.profit_pct from app.share_rule_lines l
  join app.owners o on o.id = l.owner_id
  where l.rule_id = app.current_rule(c) and o.status = 'active'
    and not exists (select 1 from app.project_shares s where proj is not null and s.project_id = proj)
$$;

create or replace function public.distribution_preview(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare
  c uuid := app.require('finance.view');
  sc text := coalesce(nullif(p->>'scope', ''), 'all');
  proj uuid := nullif(p->>'project_id', '')::uuid;
  f date := nullif(p->>'from', '')::date;
  t date := nullif(p->>'to', '')::date;
  items jsonb;
begin
  select coalesce(jsonb_agg(app.txn_json(x.id) || jsonb_build_object('signed', x.base_amount * app.pool_sign(x.kind))
           order by x.txn_date, x.created_at), '[]')
  into items
  from app.transactions x
  where x.company_id = c and x.status = 'posted' and x.settled_in is null
    and x.kind in ('income', 'expense', 'reserve_add', 'reserve_release')
    and (sc <> 'project' or x.project_id = proj)
    and (sc <> 'period' or (x.txn_date >= coalesce(f, '1900-01-01') and x.txn_date <= coalesce(t, '2999-12-31')));
  return jsonb_build_object(
    'scope', sc, 'project_id', proj, 'from', f, 'to', t,
    'items', items,
    'default_reserve_pct', (select default_reserve_pct from app.companies where id = c),
    'requires_approval', (select require_distribution_approval from app.companies where id = c),
    'project_override', proj is not null and exists (select 1 from app.project_shares where project_id = proj),
    'owners', coalesce((select jsonb_agg(jsonb_build_object(
        'owner_id', o.id, 'name', o.name, 'color', o.color, 'pct', x.pct,
        'advance', app.bal(c, 'owner_advance:' || o.id)) order by o.created_at)
      from app.dist_owner_pcts(c, proj) x join app.owners o on o.id = x.owner_id), '[]'));
end $$;

create or replace function app.post_distribution(did uuid) returns void
language plpgsql security definer set search_path = app, public as $$
declare d app.distributions; e uuid; s record;
begin
  select * into d from app.distributions where id = did;
  delete from app.journal_entries where distribution_id = did;
  if d.status <> 'confirmed' then return; end if;
  insert into app.journal_entries (company_id, distribution_id, entry_date, memo)
  values (d.company_id, did, coalesce(d.confirmed_at::date, current_date), 'distribution #' || d.number)
  returning id into e;
  perform app.jl(e, app.la(d.company_id, 'retained', 'equity'), d.net);
  perform app.jl(e, app.la(d.company_id, 'reserve', 'equity'), -d.reserve_amount);
  for s in select * from app.distribution_shares where distribution_id = did loop
    perform app.jl(e, app.la(d.company_id, 'owner_payable:' || s.owner_id, 'liability'), -s.payable);
    perform app.jl(e, app.la(d.company_id, 'owner_advance:' || s.owner_id, 'equity'), -s.advance_deducted);
  end loop;
end $$;

create or replace function app.owner_members(c uuid) returns uuid[]
language sql stable security definer set search_path = app, public as $$
  select coalesce(array_agg(m.id), '{}') from app.owners o join app.members m on m.id = o.member_id
  where o.company_id = c and o.status = 'active' and m.status = 'active'
$$;

create or replace function app.dist_json(did uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select to_jsonb(d) || jsonb_build_object(
    'project_name', pr.name,
    'created_by_name', app.member_name(d.created_by),
    'approver_names', (select coalesce(jsonb_agg(app.member_name(a)), '[]') from unnest(d.approvals) a),
    'needed_approvals', (select coalesce(jsonb_agg(jsonb_build_object('member_id', m, 'name', app.member_name(m),
                            'approved', m = any(d.approvals))), '[]') from unnest(app.owner_members(d.company_id)) m),
    'shares', (select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('name', o.name, 'color', o.color,
        'paid', coalesce((select sum(t.base_amount) from app.transactions t where t.distribution_ref = d.id
                           and t.owner_id = s.owner_id and t.kind = 'payout' and t.status = 'posted'), 0))
        order by o.created_at), '[]')
      from app.distribution_shares s join app.owners o on o.id = s.owner_id where s.distribution_id = d.id),
    'item_count', (select count(*) from app.transactions t where t.settled_in = d.id))
  from app.distributions d left join app.projects pr on pr.id = d.project_id
  where d.id = did
$$;

create or replace function public.create_distribution(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  c uuid := app.require('finance.distribute');
  ids uuid[];
  n_found int;
  inc bigint; ex bigint; adj bigint; net bigint;
  res bigint := coalesce((p->>'reserve_amount')::bigint, 0);
  s jsonb;
  total_shares bigint := 0;
  did uuid;
  co app.companies;
  approvers uuid[];
  needs boolean;
  adv bigint;
begin
  select * into co from app.companies where id = c;
  select array_agg(x::uuid) into ids from jsonb_array_elements_text(coalesce(p->'item_ids', '[]')) x;
  if ids is null or array_length(ids, 1) = 0 then raise exception 'There is nothing to distribute'; end if;

  perform 1 from app.transactions where id = any(ids) for update;
  select count(*),
    coalesce(sum(base_amount) filter (where kind = 'income'), 0),
    coalesce(sum(base_amount) filter (where kind = 'expense'), 0),
    coalesce(sum(base_amount * app.pool_sign(kind)) filter (where kind in ('reserve_add', 'reserve_release')), 0)
  into n_found, inc, ex, adj
  from app.transactions
  where id = any(ids) and company_id = c and status = 'posted' and settled_in is null
    and kind in ('income', 'expense', 'reserve_add', 'reserve_release');
  if n_found <> array_length(ids, 1) then
    raise exception 'Some entries changed or were already distributed. Start the distribution again.';
  end if;
  net := inc - ex + adj;
  if net <= 0 then
    raise exception 'There is no profit to distribute (net is %). Carry it forward, cover it from the reserve, or record owner investment.', net;
  end if;
  if res < 0 or res > net then raise exception 'Reserve must be between 0 and the net profit'; end if;

  for s in select * from jsonb_array_elements(coalesce(p->'shares', '[]')) loop
    if coalesce((s->>'share')::bigint, 0) < 0 then raise exception 'Shares can''t be negative'; end if;
    if coalesce((s->>'advance_deducted')::bigint, 0) < 0 or coalesce((s->>'advance_deducted')::bigint, 0) > coalesce((s->>'share')::bigint, 0) then
      raise exception 'Advance deducted must be between 0 and the owner''s share';
    end if;
    adv := app.bal(c, 'owner_advance:' || (s->>'owner_id'));
    if coalesce((s->>'advance_deducted')::bigint, 0) > adv then
      raise exception 'You can deduct at most % of advances for this owner', adv;
    end if;
    if not exists (select 1 from app.owners where id = (s->>'owner_id')::uuid and company_id = c) then
      raise exception 'Unknown owner in shares';
    end if;
    total_shares := total_shares + coalesce((s->>'share')::bigint, 0);
  end loop;
  if total_shares + res <> net then
    raise exception 'Shares (%) plus reserve (%) must equal the net profit (%)', total_shares, res, net;
  end if;

  approvers := app.owner_members(c);
  needs := co.require_distribution_approval and cardinality(approvers) > 1;

  insert into app.distributions (company_id, number, title, scope, project_id, period_from, period_to,
    income, expenses, adjustments, net, reserve_amount, distributable, status, approvals, notes, confirmed_at, created_by)
  values (c, app.next_no(c, 'distribution'), nullif(trim(p->>'title'), ''), coalesce(nullif(p->>'scope', ''), 'custom'),
    nullif(p->>'project_id', '')::uuid, nullif(p->>'from', '')::date, nullif(p->>'to', '')::date,
    inc, ex, adj, net, res, net - res,
    case when needs then 'pending' else 'confirmed' end,
    case when app.me_id() = any(approvers) then array[app.me_id()] else '{}' end,
    nullif(p->>'notes', ''), case when needs then null else now() end, app.me_id())
  returning id into did;

  insert into app.distribution_shares (distribution_id, owner_id, pct, share, advance_deducted, payable)
  select did, (x->>'owner_id')::uuid, coalesce((x->>'pct')::numeric, 0), (x->>'share')::bigint,
         coalesce((x->>'advance_deducted')::bigint, 0), (x->>'share')::bigint - coalesce((x->>'advance_deducted')::bigint, 0)
  from jsonb_array_elements(p->'shares') x;

  update app.transactions set settled_in = did where id = any(ids);

  if needs then
    perform app.notify(c, m, 'approval', 'Profit distribution needs your approval',
      'Distribution of ' || (net - res) || ' is waiting for you', '/money/distributions/' || did)
    from unnest(approvers) m where m <> app.me_id();
  else
    perform app.post_distribution(did);
    perform app.notify_all(c, 'distribution', 'Profit distributed', 'A new distribution was confirmed', '/money/distributions/' || did, 'finance.view');
  end if;
  return app.dist_json(did);
end $$;

create or replace function public.approve_distribution(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('finance.view'); d app.distributions; me uuid := app.me_id(); req uuid[];
begin
  select * into d from app.distributions where id = (p->>'id')::uuid and company_id = c for update;
  if d.id is null then raise exception 'Distribution not found'; end if;
  if d.status <> 'pending' then raise exception 'This distribution is not waiting for approval'; end if;
  req := app.owner_members(c);
  if not (me = any(req)) then raise exception 'Only owners can approve distributions'; end if;
  if not (me = any(d.approvals)) then
    update app.distributions set approvals = approvals || me where id = d.id returning * into d;
  end if;
  if (select bool_and(m = any(d.approvals)) from unnest(req) m) then
    update app.distributions set status = 'confirmed', confirmed_at = now() where id = d.id;
    perform app.post_distribution(d.id);
    perform app.notify_all(c, 'distribution', 'Profit distribution approved', 'All owners approved it', '/money/distributions/' || d.id, 'finance.view');
  end if;
  return app.dist_json(d.id);
end $$;

create or replace function public.void_distribution(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('finance.distribute'); d app.distributions;
begin
  select * into d from app.distributions where id = (p->>'id')::uuid and company_id = c for update;
  if d.id is null then raise exception 'Distribution not found'; end if;
  if d.status = 'void' then return app.dist_json(d.id); end if;
  if coalesce(trim(p->>'reason'), '') = '' then raise exception 'Give a reason'; end if;
  if exists (select 1 from app.transactions t where t.distribution_ref = d.id and t.kind = 'payout' and t.status = 'posted') then
    raise exception 'Void the payouts made for this distribution first';
  end if;
  update app.distributions set status = 'void', voided_at = now(), void_reason = trim(p->>'reason') where id = d.id;
  update app.transactions set settled_in = null where settled_in = d.id;
  perform app.post_distribution(d.id);
  return app.dist_json(d.id);
end $$;

create or replace function public.list_distributions(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(app.dist_json(d.id) order by d.created_at desc), '[]')
  from app.distributions d
  where d.company_id = app.require('finance.view')
    and ((p->>'status') is null or d.status = p->>'status')
    and ((p->>'project_id') is null or d.project_id = (p->>'project_id')::uuid)
$$;

create or replace function public.get_distribution(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('finance.view'); did uuid := (p->>'id')::uuid;
begin
  if not exists (select 1 from app.distributions where id = did and company_id = c) then raise exception 'Distribution not found'; end if;
  return app.dist_json(did) || jsonb_build_object(
    'items', coalesce((select jsonb_agg(app.txn_json(t.id) || jsonb_build_object('signed', t.base_amount * app.pool_sign(t.kind))
              order by t.txn_date) from app.transactions t where t.settled_in = did), '[]'),
    'payouts', coalesce((select jsonb_agg(app.txn_json(t.id) order by t.txn_date) from app.transactions t
              where t.distribution_ref = did and t.kind = 'payout'), '[]'));
end $$;

-- ───────────────────────────── owner statement

create or replace function public.owner_statement(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('finance.view'); own uuid := (p->>'owner_id')::uuid; o app.owners;
begin
  select * into o from app.owners where id = own and company_id = c;
  if o.id is null then raise exception 'Owner not found'; end if;
  return jsonb_build_object(
    'owner', to_jsonb(o),
    'shares', (select jsonb_build_object('ownership_pct', l.ownership_pct, 'profit_pct', l.profit_pct)
               from app.share_rule_lines l where l.owner_id = own and l.rule_id = app.current_rule(c)),
    'payable', -app.bal(c, 'owner_payable:' || own),
    'advance', app.bal(c, 'owner_advance:' || own),
    'capital', -app.bal(c, 'owner_capital:' || own),
    'loan_to_company', coalesce((select -sum(app.bal(c, 'loan_payable:' || lo.id)) from app.loans lo where lo.owner_id = own), 0),
    'earned_all', coalesce((select sum(s.share) from app.distribution_shares s join app.distributions d on d.id = s.distribution_id
                            where s.owner_id = own and d.status = 'confirmed'), 0),
    'paid_all', coalesce((select sum(base_amount) from app.transactions where owner_id = own and kind = 'payout' and status = 'posted'), 0),
    'lines', coalesce((select jsonb_agg(x order by x.date desc, x.at desc) from (
      select t.txn_date as date, t.created_at as at, t.kind as type, coalesce(t.title, app.kind_label(t.kind)) as title,
             t.base_amount as amount, t.id as txn_id, null::uuid as distribution_id, null::int as number,
             case t.kind when 'owner_invest' then 'in' when 'capital_return' then 'out' when 'owner_advance' then 'out' when 'payout' then 'out' end as dir
      from app.transactions t where t.owner_id = own and t.status = 'posted'
      union all
      select t.txn_date, t.created_at, t.kind, coalesce(t.title, app.kind_label(t.kind)), t.base_amount, t.id, null, null,
             case t.kind when 'loan_in' then 'in' else 'out' end
      from app.transactions t join app.loans lo on lo.id = t.loan_id
      where lo.owner_id = own and t.status = 'posted' and t.kind in ('loan_in', 'loan_repay')
      union all
      select coalesce(d.confirmed_at::date, d.created_at::date), d.created_at, 'share',
             'Share of distribution #' || d.number || coalesce(' · ' || d.title, ''), s.share, null, d.id, d.number, 'in'
      from app.distribution_shares s join app.distributions d on d.id = s.distribution_id
      where s.owner_id = own and d.status = 'confirmed'
      union all
      select coalesce(d.confirmed_at::date, d.created_at::date), d.created_at, 'advance_settled',
             'Advance settled from distribution #' || d.number, s.advance_deducted, null, d.id, d.number, 'settle'
      from app.distribution_shares s join app.distributions d on d.id = s.distribution_id
      where s.owner_id = own and d.status = 'confirmed' and s.advance_deducted > 0
    ) x), '[]'));
end $$;

-- ───────────────────────────── loans and credit

create or replace function app.loan_json(lid uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select to_jsonb(lo) || jsonb_build_object(
    'owner_name', o.name,
    'principal', coalesce((select sum(base_amount) from app.transactions t where t.loan_id = lo.id and t.status = 'posted'
                           and t.kind in ('loan_in', 'credit_out')), 0),
    'repaid', coalesce((select sum(base_amount) from app.transactions t where t.loan_id = lo.id and t.status = 'posted'
                        and t.kind in ('loan_repay', 'credit_back')), 0),
    'outstanding', case lo.direction when 'borrowed' then -app.bal(lo.company_id, 'loan_payable:' || lo.id)
                                     else app.bal(lo.company_id, 'credit_receivable:' || lo.id) end,
    'last_date', (select max(txn_date) from app.transactions t where t.loan_id = lo.id and t.status = 'posted'),
    'overdue', lo.status = 'open' and lo.due_date < current_date)
  from app.loans lo left join app.owners o on o.id = lo.owner_id where lo.id = lid
$$;

create or replace function public.save_loan(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('finance.edit'); lid uuid;
begin
  p := app.clean(p);
  if (p->>'id') is not null then p := p - 'direction'; end if;
  if (p->>'owner_id') is not null and not exists (select 1 from app.owners where id = (p->>'owner_id')::uuid and company_id = c) then
    raise exception 'Choose a valid owner';
  end if;
  lid := app.save_row('loans', p, array['direction', 'party_name', 'owner_id', 'phone', 'start_date', 'due_date', 'notes', 'status']);
  return app.loan_json(lid);
end $$;

create or replace function public.list_loans(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(app.loan_json(lo.id) order by lo.status, lo.due_date nulls last, lo.created_at desc), '[]')
  from app.loans lo where lo.company_id = app.require('finance.view')
    and ((p->>'direction') is null or lo.direction = p->>'direction')
    and ((p->>'status') is null or lo.status = p->>'status')
$$;

create or replace function public.get_loan(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare c uuid := app.require('finance.view'); lid uuid := (p->>'id')::uuid;
begin
  if not exists (select 1 from app.loans where id = lid and company_id = c) then raise exception 'Not found'; end if;
  return app.loan_json(lid) || jsonb_build_object('transactions',
    coalesce((select jsonb_agg(app.txn_json(t.id) order by t.txn_date desc) from app.transactions t where t.loan_id = lid), '[]'));
end $$;

-- ───────────────────────────── bills and reminders

create or replace function app.next_due(d date, rep text) returns date
language sql immutable as $$
  select case rep
    when 'weekly' then d + 7
    when 'monthly' then (d + interval '1 month')::date
    when 'quarterly' then (d + interval '3 months')::date
    when 'yearly' then (d + interval '1 year')::date
    else d end
$$;

create or replace function app.bill_json(bid uuid) returns jsonb
language sql stable security definer set search_path = app, public as $$
  select to_jsonb(b) || jsonb_build_object(
    'category_name', k.name, 'category_color', k.color, 'account_name', a.name, 'project_name', pr.name,
    'state', case when b.status = 'done' then 'done' when b.due_date < current_date then 'overdue'
                  when b.due_date <= current_date + b.remind_days then 'due_soon' else 'later' end)
  from app.bills b
  left join app.categories k on k.id = b.category_id
  left join app.money_accounts a on a.id = b.account_id
  left join app.projects pr on pr.id = b.project_id
  where b.id = bid
$$;

create or replace function public.save_bill(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('finance.edit'); bid uuid;
begin
  bid := app.save_row('bills', p, array['title', 'amount', 'category_id', 'account_id', 'project_id', 'due_date',
                                         'repeat', 'remind_days', 'status', 'notes']);
  return app.bill_json(bid);
end $$;

create or replace function public.list_bills(p jsonb default '{}') returns jsonb
language sql stable security definer set search_path = app, public as $$
  select coalesce(jsonb_agg(app.bill_json(b.id) order by b.status, b.due_date), '[]')
  from app.bills b where b.company_id = app.require('finance.view') and b.deleted_at is null
    and ((p->>'status') is null or b.status = p->>'status')
$$;

-- Records a bill as an expense (you confirm the amount), then moves a repeating bill to its next date.
create or replace function public.record_bill(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('finance.edit'); b app.bills; tid uuid;
begin
  select * into b from app.bills where id = (p->>'id')::uuid and company_id = c and deleted_at is null for update;
  if b.id is null then raise exception 'Bill not found'; end if;
  if b.status = 'done' then raise exception 'This bill is already recorded'; end if;
  tid := app.write_txn(c, jsonb_build_object(
    'kind', 'expense',
    'txn_date', coalesce(nullif(p->>'txn_date', ''), current_date::text),
    'amount', coalesce(nullif(p->>'amount', '')::bigint, b.amount),
    'account_id', coalesce(nullif(p->>'account_id', ''), b.account_id::text),
    'category_id', b.category_id, 'project_id', b.project_id, 'bill_id', b.id,
    'title', b.title, 'notes', nullif(p->>'notes', '')));
  if b.repeat = 'none' then
    update app.bills set status = 'done', last_txn_id = tid where id = b.id;
  else
    update app.bills set due_date = app.next_due(b.due_date, b.repeat), last_txn_id = tid where id = b.id;
  end if;
  return jsonb_build_object('bill', app.bill_json(b.id), 'transaction', app.txn_json(tid));
end $$;

create or replace function public.skip_bill(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare c uuid := app.require('finance.edit'); b app.bills;
begin
  select * into b from app.bills where id = (p->>'id')::uuid and company_id = c for update;
  if b.id is null then raise exception 'Bill not found'; end if;
  if b.repeat = 'none' then
    update app.bills set status = 'done' where id = b.id;
  else
    update app.bills set due_date = app.next_due(b.due_date, b.repeat) where id = b.id;
  end if;
  return app.bill_json(b.id);
end $$;

-- ───────────────────────────── reports

create or replace function public.report(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = app, public as $$
declare
  c uuid := app.require('finance.view');
  f date := coalesce(nullif(p->>'from', '')::date, (date_trunc('month', current_date) - interval '11 months')::date);
  t date := coalesce(nullif(p->>'to', '')::date, current_date);
begin
  return jsonb_build_object(
    'from', f, 'to', t,
    'totals', app.period_totals(c, f, t),
    'months', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
        'income', coalesce((select sum(base_amount) from app.transactions x where x.company_id = c and x.status = 'posted'
                   and x.kind = 'income' and date_trunc('month', x.txn_date) = m), 0),
        'expenses', coalesce((select sum(base_amount) from app.transactions x where x.company_id = c and x.status = 'posted'
                   and x.kind = 'expense' and date_trunc('month', x.txn_date) = m), 0)) order by m), '[]')
      from generate_series(date_trunc('month', f), date_trunc('month', t), interval '1 month') m),
    'expense_by_category', (select coalesce(jsonb_agg(x order by x.amount desc), '[]') from (
        select k.id, coalesce(k.name, 'Uncategorised') as name, k.color, sum(t2.base_amount) as amount, count(*) as count
        from app.transactions t2 left join app.categories k on k.id = t2.category_id
        where t2.company_id = c and t2.status = 'posted' and t2.kind = 'expense' and t2.txn_date between f and t
        group by k.id, k.name, k.color) x),
    'income_by_category', (select coalesce(jsonb_agg(x order by x.amount desc), '[]') from (
        select k.id, coalesce(k.name, 'Uncategorised') as name, k.color, sum(t2.base_amount) as amount, count(*) as count
        from app.transactions t2 left join app.categories k on k.id = t2.category_id
        where t2.company_id = c and t2.status = 'posted' and t2.kind = 'income' and t2.txn_date between f and t
        group by k.id, k.name, k.color) x),
    'by_project', (select coalesce(jsonb_agg(x order by x.income desc), '[]') from (
        select pr.id, pr.name, pr.color,
          coalesce(sum(t2.base_amount) filter (where t2.kind = 'income'), 0) as income,
          coalesce(sum(t2.base_amount) filter (where t2.kind = 'expense'), 0) as expenses
        from app.transactions t2 join app.projects pr on pr.id = t2.project_id
        where t2.company_id = c and t2.status = 'posted' and t2.kind in ('income', 'expense') and t2.txn_date between f and t
        group by pr.id, pr.name, pr.color) x),
    'by_client', (select coalesce(jsonb_agg(x order by x.income desc), '[]') from (
        select cl.id, cl.name, sum(t2.base_amount) as income, count(*) as count
        from app.transactions t2 join app.clients cl on cl.id = t2.client_id
        where t2.company_id = c and t2.status = 'posted' and t2.kind = 'income' and t2.txn_date between f and t
        group by cl.id, cl.name) x),
    'by_product', (select coalesce(jsonb_agg(x order by x.income desc), '[]') from (
        select pd.id, pd.name, sum(t2.base_amount) as income, count(*) as count
        from app.transactions t2 join app.products pd on pd.id = t2.product_id
        where t2.company_id = c and t2.status = 'posted' and t2.kind = 'income' and t2.txn_date between f and t
        group by pd.id, pd.name) x),
    'by_account', app.account_balances(c),
    'position', app.position(c),
    'trial_balance', (select coalesce(jsonb_agg(jsonb_build_object('key', a.key, 'kind', a.kind, 'balance', b.s) order by a.kind, a.key), '[]')
        from app.ledger_accounts a join lateral (select coalesce(sum(l.amount), 0) as s from app.journal_lines l where l.account_id = a.id) b on true
        where a.company_id = c and b.s <> 0),
    'trial_total', (select coalesce(sum(l.amount), 0) from app.journal_lines l join app.ledger_accounts a on a.id = l.account_id where a.company_id = c));
end $$;
