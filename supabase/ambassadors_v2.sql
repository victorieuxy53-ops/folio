-- Migration additive Folio Ambassadeurs V2.
-- Compatible avec ambassadors.sql : aucune reconstruction des données existantes.

alter table public.ambassadors
  add column if not exists affiliate_link text,
  add column if not exists notification_email boolean not null default true,
  add column if not exists rejection_reason text,
  add column if not exists activated_at timestamptz,
  add column if not exists suspended_at timestamptz;

alter table public.ambassador_referrals
  add column if not exists signup_at timestamptz,
  add column if not exists source text;

alter table public.ambassador_commissions
  add column if not exists paid_amount integer not null default 0;

alter table public.ambassador_commissions drop constraint if exists ambassador_commissions_paid_amount_check;
alter table public.ambassador_commissions add constraint ambassador_commissions_paid_amount_check
  check (paid_amount >= 0 and paid_amount <= commission_amount);

alter table public.ambassadors drop constraint if exists ambassadors_status_check;
alter table public.ambassadors add constraint ambassadors_status_check
  check (status in ('pending', 'active', 'disabled', 'rejected'));

create table if not exists public.ambassador_clicks (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(id) on delete cascade,
  session_id text not null,
  source text,
  created_at timestamptz not null default now(),
  unique (ambassador_id, session_id)
);

create table if not exists public.ambassador_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  ambassador_id uuid references public.ambassadors(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists ambassador_clicks_ambassador_idx
  on public.ambassador_clicks(ambassador_id, created_at desc);
create index if not exists ambassador_notifications_user_idx
  on public.ambassador_notifications(user_id, created_at desc);

alter table public.ambassador_clicks enable row level security;
alter table public.ambassador_notifications enable row level security;

drop policy if exists "ambassadeur lit ses clics" on public.ambassador_clicks;
create policy "ambassadeur lit ses clics" on public.ambassador_clicks for select to authenticated
  using (exists (
    select 1 from public.ambassadors a
    where a.id = ambassador_id and (a.user_id = auth.uid() or public.is_admin())
 ));

drop policy if exists "utilisateur lit ses notifications" on public.ambassador_notifications;
create policy "utilisateur lit ses notifications" on public.ambassador_notifications for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "utilisateur marque ses notifications lues" on public.ambassador_notifications;
create policy "utilisateur marque ses notifications lues" on public.ambassador_notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.ambassador_clicks, public.ambassador_notifications from anon;
grant select on public.ambassador_clicks to authenticated;
grant select, update on public.ambassador_notifications to authenticated;
grant all on public.ambassador_clicks, public.ambassador_notifications to service_role;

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
  if p_user_id is null then
    return;
  end if;

  if p_referral_code is not null and btrim(p_referral_code) <> '' then
    select a.id, a.user_id into v_ambassador_id, v_ambassador_user_id
    from public.ambassadors a
    where a.code = upper(btrim(p_referral_code))
      and a.status = 'active';
  end if;

  if v_ambassador_id is null then
    select r.ambassador_id, a.user_id into v_ambassador_id, v_ambassador_user_id
    from public.ambassador_referrals r
    join public.ambassadors a on a.id = r.ambassador_id
    where r.referred_user_id = p_user_id
      and a.status = 'active';
  end if;

  if v_ambassador_id is null or v_ambassador_user_id = p_user_id then
    return;
  end if;

  select greatest(0, least(10000, coalesce(replace(value::text, '"', '')::integer, 3000)))
  into v_rate_bps
  from public.ambassador_settings
  where key = 'commission_rate_bps';
  v_rate_bps := coalesce(v_rate_bps, 3000);

  select amount into v_sale_amount
  from public.payments
  where id = p_payment_id;
  if v_sale_amount is null or v_sale_amount <= 0 then
    return;
  end if;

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
  )
  on conflict (payment_id) do nothing;

  if found then
    insert into public.ambassador_notifications(
      user_id, ambassador_id, type, title, message
    )
    select a.user_id, a.id, 'new_sale', 'Nouvelle vente attribuée',
           'Une vente de ' || v_sale_amount::text || ' FCFA vient d’être confirmée. Votre commission est de ' || v_commission::text || ' FCFA.'
    from public.ambassadors a
    where a.id = v_ambassador_id;
  end if;
end $$;

revoke execute on function public.record_ambassador_sale(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.record_ambassador_sale(uuid, uuid, uuid, text) to service_role;

create or replace function public.consume_ambassador_commissions(
  p_ambassador_id uuid,
  p_amount integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_remaining integer := greatest(p_amount, 0);
  v_row record;
  v_paid integer;
begin
  for v_row in
    select id, commission_amount, paid_amount
    from public.ambassador_commissions
    where ambassador_id = p_ambassador_id
      and status = 'available'
      and paid_amount < commission_amount
      and commission_amount > 0
    order by created_at
    for update
  loop
    exit when v_remaining <= 0;
    v_paid := least(v_remaining, v_row.commission_amount - v_row.paid_amount);

    update public.ambassador_commissions
    set paid_amount = paid_amount + v_paid,
        status = case when paid_amount + v_paid >= commission_amount then 'paid' else 'available' end,
        paid_at = case when paid_amount + v_paid >= commission_amount then coalesce(paid_at, now()) else paid_at end,
        updated_at = now()
    where id = v_row.id;

    v_remaining := v_remaining - v_paid;
  end loop;
end $$;

revoke execute on function public.consume_ambassador_commissions(uuid, integer) from public, anon;
grant execute on function public.consume_ambassador_commissions(uuid, integer) to service_role;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
  v_ambassador_id uuid;
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100));

  insert into public.events (user_id, type) values (new.id, 'signup');

  v_code := upper(btrim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')));
  if v_code <> '' then
    select id into v_ambassador_id
    from public.ambassadors
    where code = v_code and status = 'active' and user_id <> new.id;

    if v_ambassador_id is not null then
      insert into public.ambassador_referrals(
        ambassador_id, referred_user_id, signup_at, source
      ) values (
        v_ambassador_id, new.id, now(), 'signup'
      )
      on conflict (referred_user_id) do nothing;
    end if;
  end if;

  return new;
end $$;
