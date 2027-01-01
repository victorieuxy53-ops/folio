begin;

do $$
begin
  if to_regclass('public.ambassadors') is null
     or to_regclass('public.ambassador_commissions') is null
     or to_regclass('public.ambassador_withdrawals') is null
     or to_regclass('public.ambassador_notifications') is null
     or to_regprocedure('public.consume_ambassador_commissions(uuid,integer)') is null then
    raise exception 'Migration annulée : exécutez d’abord ambassadors.sql et ambassadors_v2.sql.';
  end if;

  if exists (
    select 1
    from (values
      ('ambassadors', 'id'), ('ambassadors', 'user_id'), ('ambassadors', 'status'), ('ambassadors', 'mobile_money'),
      ('ambassador_commissions', 'ambassador_id'), ('ambassador_commissions', 'commission_amount'),
      ('ambassador_commissions', 'paid_amount'), ('ambassador_commissions', 'status'),
      ('ambassador_withdrawals', 'id'), ('ambassador_withdrawals', 'ambassador_id'),
      ('ambassador_withdrawals', 'amount'), ('ambassador_withdrawals', 'mobile_money'),
      ('ambassador_withdrawals', 'status'), ('ambassador_withdrawals', 'admin_note'), ('ambassador_withdrawals', 'processed_at'),
      ('ambassador_notifications', 'user_id'), ('ambassador_notifications', 'ambassador_id'),
      ('ambassador_notifications', 'type'), ('ambassador_notifications', 'title'), ('ambassador_notifications', 'message')
    ) as required(table_name, column_name)
    where not exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public'
        and c.table_name = required.table_name
        and c.column_name = required.column_name
    )
  ) then
    raise exception 'Migration annulée : colonnes financières manquantes. Exécutez ambassadors_v2.sql avant de continuer.';
  end if;

  if position(
       'paid_amount' in pg_get_functiondef(
         to_regprocedure('public.consume_ambassador_commissions(uuid,integer)')::oid
       )
     ) = 0 then
    raise exception 'Migration annulée : consume_ambassador_commissions doit être la version V2 utilisant paid_amount.';
  end if;
end;
$$;

create table if not exists public.ambassador_api_rate_limits (
  client_key text primary key check (client_key ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

alter table public.ambassador_api_rate_limits enable row level security;
revoke all on public.ambassador_api_rate_limits from public, anon, authenticated;
grant all on public.ambassador_api_rate_limits to service_role;

create or replace function public.consume_ambassador_click_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_window_started_at timestamptz;
  v_request_count integer;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$'
     or p_limit is null or p_window_seconds is null
     or p_limit < 1 or p_limit > 10000
     or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Paramètres de limitation invalides';
  end if;

  v_window_started_at := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  insert into public.ambassador_api_rate_limits as current_limit(
    client_key, window_started_at, request_count
  ) values (
    p_key, v_window_started_at, 1
  )
  on conflict (client_key) do update
  set window_started_at = case
        when current_limit.window_started_at < excluded.window_started_at then excluded.window_started_at
        else current_limit.window_started_at
      end,
      request_count = case
        when current_limit.window_started_at < excluded.window_started_at then 1
        else current_limit.request_count + 1
      end
  returning request_count into v_request_count;

  return v_request_count <= p_limit;
end;
$$;

revoke all on function public.consume_ambassador_click_rate_limit(text,integer,integer) from public, anon, authenticated;
grant execute on function public.consume_ambassador_click_rate_limit(text,integer,integer) to service_role;

create or replace function public.request_ambassador_withdrawal(
  p_user_id uuid,
  p_amount integer,
  p_mobile_money text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ambassador public.ambassadors%rowtype;
  v_available bigint;
  v_reserved bigint;
  v_withdrawal_id uuid;
begin
  if p_user_id is null or p_amount is null or p_amount < 100
     or p_mobile_money is null or p_mobile_money !~ '^[0-9 +()-]{8,20}$' then
    raise exception 'Demande de retrait invalide';
  end if;

  select * into v_ambassador
  from public.ambassadors
  where user_id = p_user_id
  for update;

  if not found or v_ambassador.status <> 'active' then
    raise exception 'Compte ambassadeur inactif';
  end if;

  perform c.id
  from public.ambassador_commissions c
  where c.ambassador_id = v_ambassador.id and c.status = 'available'
  for update;

  select coalesce(sum(commission_amount - paid_amount), 0) into v_available
  from public.ambassador_commissions
  where ambassador_id = v_ambassador.id and status = 'available';

  select coalesce(sum(amount), 0) into v_reserved
  from public.ambassador_withdrawals
  where ambassador_id = v_ambassador.id and status in ('pending', 'approved');

  if p_amount > greatest(v_available - v_reserved, 0) then
    raise exception 'Solde disponible insuffisant';
  end if;

  insert into public.ambassador_withdrawals(ambassador_id, amount, mobile_money)
  values (v_ambassador.id, p_amount, p_mobile_money)
  returning id into v_withdrawal_id;

  update public.ambassadors set mobile_money = p_mobile_money where id = v_ambassador.id;
  return v_withdrawal_id;
end;
$$;

revoke all on function public.request_ambassador_withdrawal(uuid,integer,text) from public, anon, authenticated;
grant execute on function public.request_ambassador_withdrawal(uuid,integer,text) to service_role;

create or replace function public.process_ambassador_withdrawal(
  p_withdrawal_id uuid,
  p_status text,
  p_admin_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_withdrawal public.ambassador_withdrawals%rowtype;
  v_ambassador_user_id uuid;
  v_available bigint;
  v_reserved bigint;
begin
  if p_withdrawal_id is null or p_status is null
     or p_status not in ('approved', 'rejected', 'paid') then
    raise exception 'Statut de retrait invalide';
  end if;

  select ambassador_id into v_withdrawal.ambassador_id
  from public.ambassador_withdrawals
  where id = p_withdrawal_id;
  if not found then
    raise exception 'Retrait introuvable';
  end if;

  select user_id into v_ambassador_user_id
  from public.ambassadors
  where id = v_withdrawal.ambassador_id
  for update;
  if not found then
    raise exception 'Ambassadeur introuvable';
  end if;

  select * into v_withdrawal
  from public.ambassador_withdrawals
  where id = p_withdrawal_id
  for update;

  if v_withdrawal.status = p_status then
    return v_withdrawal.id;
  end if;

  if p_status = 'approved' and v_withdrawal.status <> 'pending' then
    raise exception 'Seule une demande en attente peut être approuvée';
  end if;
  if p_status = 'rejected' and v_withdrawal.status not in ('pending', 'approved') then
    raise exception 'Ce retrait ne peut plus être refusé';
  end if;
  if p_status = 'paid' and v_withdrawal.status <> 'approved' then
    raise exception 'Seule une demande approuvée peut être payée';
  end if;

  if p_status in ('approved', 'paid') then
    perform c.id
    from public.ambassador_commissions c
    where c.ambassador_id = v_withdrawal.ambassador_id and c.status = 'available'
    for update;

    select coalesce(sum(commission_amount - paid_amount), 0) into v_available
    from public.ambassador_commissions
    where ambassador_id = v_withdrawal.ambassador_id and status = 'available';

    select coalesce(sum(amount), 0) into v_reserved
    from public.ambassador_withdrawals
    where ambassador_id = v_withdrawal.ambassador_id
      and status in ('pending', 'approved')
      and id <> v_withdrawal.id;

    if v_withdrawal.amount > greatest(v_available - v_reserved, 0) then
      raise exception 'Solde disponible insuffisant';
    end if;
  end if;

  update public.ambassador_withdrawals
  set status = p_status,
      admin_note = coalesce(left(p_admin_note, 500), admin_note),
      processed_at = now()
  where id = v_withdrawal.id;

  if p_status = 'paid' then
    perform public.consume_ambassador_commissions(v_withdrawal.ambassador_id, v_withdrawal.amount);
    insert into public.ambassador_notifications(user_id, ambassador_id, type, title, message)
    values (v_ambassador_user_id, v_withdrawal.ambassador_id, 'withdrawal_paid', 'Retrait payé',
      'Votre retrait de ' || v_withdrawal.amount::text || ' FCFA a été payé.');
  elsif p_status = 'rejected' then
    insert into public.ambassador_notifications(user_id, ambassador_id, type, title, message)
    values (v_ambassador_user_id, v_withdrawal.ambassador_id, 'withdrawal_rejected', 'Retrait refusé',
      'Votre demande de retrait de ' || v_withdrawal.amount::text || ' FCFA a été refusée.');
  end if;

  return v_withdrawal.id;
end;
$$;

revoke all on function public.process_ambassador_withdrawal(uuid,text,text) from public, anon, authenticated;
grant execute on function public.process_ambassador_withdrawal(uuid,text,text) to service_role;

commit;