begin;

do $$
begin
  if to_regclass('public.ambassadors') is null
     or to_regclass('public.ambassador_referrals') is null
     or to_regclass('public.ambassador_clicks') is null
     or to_regclass('public.ambassador_commissions') is null
     or to_regclass('public.ambassador_settings') is null
     or to_regclass('public.ambassador_notifications') is null
     or to_regclass('public.profiles') is null
     or to_regclass('public.events') is null
     or to_regclass('public.payments') is null
     or to_regclass('auth.users') is null
     or to_regprocedure('public.handle_new_user()') is null
     or not exists (
       select 1 from pg_trigger
       where tgrelid = to_regclass('auth.users')::oid
         and tgname = 'on_auth_user_created'
         and not tgisinternal
         and tgfoid = to_regprocedure('public.handle_new_user()')::oid
     ) then
    raise exception 'Migration annulée : exécutez d’abord schema.sql, ambassadors.sql et ambassadors_v2.sql.';
  end if;

  if exists (
    select 1
    from (values
      ('ambassadors', 'id'), ('ambassadors', 'user_id'), ('ambassadors', 'code'), ('ambassadors', 'status'),
      ('ambassador_referrals', 'ambassador_id'), ('ambassador_referrals', 'referred_user_id'),
      ('ambassador_referrals', 'portfolio_id'), ('ambassador_referrals', 'signup_at'), ('ambassador_referrals', 'source'),
      ('ambassador_clicks', 'id'), ('ambassador_clicks', 'ambassador_id'),
      ('ambassador_clicks', 'session_id'), ('ambassador_clicks', 'source'), ('ambassador_clicks', 'created_at'),
      ('ambassador_commissions', 'ambassador_id'), ('ambassador_commissions', 'payment_id'),
      ('ambassador_commissions', 'portfolio_id'), ('ambassador_commissions', 'sale_amount'),
      ('ambassador_commissions', 'rate_bps'), ('ambassador_commissions', 'commission_amount'), ('ambassador_commissions', 'status'),
      ('ambassador_settings', 'key'), ('ambassador_settings', 'value'),
      ('ambassador_notifications', 'user_id'), ('ambassador_notifications', 'ambassador_id'),
      ('ambassador_notifications', 'type'), ('ambassador_notifications', 'title'), ('ambassador_notifications', 'message'),
      ('profiles', 'id'), ('profiles', 'email'), ('profiles', 'full_name'),
      ('events', 'user_id'), ('events', 'type'),
      ('payments', 'id'), ('payments', 'user_id'), ('payments', 'portfolio_id'), ('payments', 'amount')
    ) as required(table_name, column_name)
    where not exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public'
        and c.table_name = required.table_name
        and c.column_name = required.column_name
    )
  ) then
    raise exception 'Migration annulée : colonnes manquantes. Exécutez ambassadors_v2.sql et vérifiez le schéma avant de continuer.';
  end if;

  if not exists (
       select 1 from information_schema.table_constraints
       where table_schema = 'public' and table_name = 'ambassador_referrals'
         and constraint_name = 'ambassador_referrals_referred_user_id_key'
         and constraint_type = 'UNIQUE'
     )
     or not exists (
       select 1 from information_schema.table_constraints
       where table_schema = 'public' and table_name = 'ambassador_commissions'
         and constraint_name = 'ambassador_commissions_payment_id_key'
         and constraint_type = 'UNIQUE'
     )
     or not exists (
       select 1 from information_schema.table_constraints
       where table_schema = 'public' and table_name = 'ambassador_clicks'
         and constraint_name = 'ambassador_clicks_ambassador_id_session_id_key'
         and constraint_type = 'UNIQUE'
     ) then
    raise exception 'Migration annulée : les contraintes uniques d’attribution, de clics ou de paiement sont absentes.';
  end if;
end;
$$;

create table if not exists public.ambassador_click_attributions (
  session_id text primary key,
  ambassador_id uuid not null references public.ambassadors(id) on delete restrict,
  source text,
  first_clicked_at timestamptz not null default now()
);

create index if not exists ambassador_click_attributions_ambassador_idx
  on public.ambassador_click_attributions(ambassador_id, first_clicked_at desc);

alter table public.ambassador_click_attributions enable row level security;
revoke all on public.ambassador_click_attributions from public, anon, authenticated;
grant all on public.ambassador_click_attributions to service_role;

insert into public.ambassador_click_attributions(session_id, ambassador_id, source, first_clicked_at)
select distinct on (session_id) session_id, ambassador_id, source, created_at
from public.ambassador_clicks
where btrim(session_id) <> ''
order by session_id, created_at, id
on conflict (session_id) do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_session_id text;
  v_ambassador_id uuid;
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100));

  insert into public.events (user_id, type) values (new.id, 'signup');

  v_session_id := btrim(coalesce(new.raw_user_meta_data ->> 'referral_session_id', ''));
  if v_session_id <> '' then
    select attribution.ambassador_id into v_ambassador_id
    from public.ambassador_click_attributions attribution
    join public.ambassadors ambassador on ambassador.id = attribution.ambassador_id
    where attribution.session_id = v_session_id
      and ambassador.status = 'active'
      and ambassador.user_id <> new.id;

    if v_ambassador_id is not null then
      insert into public.ambassador_referrals(
        ambassador_id, referred_user_id, signup_at, source
      ) values (
        v_ambassador_id, new.id, now(), 'signup'
      ) on conflict (referred_user_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.record_ambassador_sale(
  p_payment_id uuid,
  p_portfolio_id uuid,
  p_user_id uuid,
  p_referral_code text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ambassador_id uuid;
  v_ambassador_user_id uuid;
  v_rate_bps integer;
  v_sale_amount integer;
  v_commission integer;
begin
  if p_payment_id is null or p_portfolio_id is null or p_user_id is null then
    return;
  end if;

  select a.id, a.user_id into v_ambassador_id, v_ambassador_user_id
  from public.ambassador_referrals r
  join public.ambassadors a on a.id = r.ambassador_id
  where r.referred_user_id = p_user_id and a.status = 'active';

  if v_ambassador_id is null or v_ambassador_user_id = p_user_id then
    return;
  end if;

  select amount into v_sale_amount
  from public.payments
  where id = p_payment_id
    and portfolio_id = p_portfolio_id
    and user_id = p_user_id;
  if v_sale_amount is null or v_sale_amount <= 0 then
    return;
  end if;

  select greatest(0, least(10000, coalesce(replace(value::text, '"', '')::integer, 3000)))
  into v_rate_bps
  from public.ambassador_settings
  where key = 'commission_rate_bps';
  v_rate_bps := coalesce(v_rate_bps, 3000);

  insert into public.ambassador_referrals(
    ambassador_id, referred_user_id, portfolio_id, signup_at, converted_at
  ) values (
    v_ambassador_id, p_user_id, p_portfolio_id, now(), now()
  )
  on conflict (referred_user_id) do update
  set portfolio_id = excluded.portfolio_id,
      signup_at = coalesce(public.ambassador_referrals.signup_at, excluded.signup_at),
      converted_at = coalesce(public.ambassador_referrals.converted_at, excluded.converted_at);

  v_commission := round(v_sale_amount::numeric * v_rate_bps / 10000.0);

  insert into public.ambassador_commissions(
    ambassador_id, payment_id, portfolio_id, sale_amount,
    rate_bps, commission_amount, status
  ) values (
    v_ambassador_id, p_payment_id, p_portfolio_id, v_sale_amount,
    v_rate_bps, v_commission, 'available'
  ) on conflict (payment_id) do nothing;

  if found then
    insert into public.ambassador_notifications(
      user_id, ambassador_id, type, title, message
    )
    select a.user_id, a.id, 'new_sale', 'Nouvelle vente attribuée',
           'Une vente de ' || v_sale_amount::text || ' FCFA vient d’être confirmée. Votre commission est de ' || v_commission::text || ' FCFA.'
    from public.ambassadors a
    where a.id = v_ambassador_id;
  end if;
end;
$$;

revoke execute on function public.record_ambassador_sale(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_ambassador_sale(uuid, uuid, uuid, text) to service_role;

commit;