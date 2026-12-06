-- Folio Ambassadeurs : extension additive, sans modification des tables existantes.

create table if not exists public.ambassadors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  code text not null unique,
  status text not null default 'pending' check (status in ('pending', 'active', 'disabled')),
  mobile_money text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ambassador_referrals (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(id) on delete cascade,
  referred_user_id uuid not null unique references public.profiles(id) on delete cascade,
  portfolio_id uuid references public.portfolios(id) on delete set null,
  first_seen_at timestamptz not null default now(),
  converted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ambassador_commissions (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(id) on delete cascade,
  payment_id uuid not null unique references public.payments(id) on delete cascade,
  portfolio_id uuid references public.portfolios(id) on delete set null,
  sale_amount integer not null,
  rate_bps integer not null check (rate_bps >= 0 and rate_bps <= 10000),
  commission_amount integer not null check (commission_amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'available', 'paid', 'refunded')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.ambassador_withdrawals (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(id) on delete cascade,
  amount integer not null check (amount > 0),
  mobile_money text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'paid')),
  admin_note text,
  requested_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.ambassador_settings (
  key text primary key,
  value jsonb not null
);

insert into public.ambassador_settings(key, value) values
  ('commission_rate_bps', '3000'),
  ('active_ambassadors_limit', '10')
on conflict (key) do nothing;

create index if not exists ambassador_referrals_ambassador_idx on public.ambassador_referrals(ambassador_id);
create index if not exists ambassador_commissions_ambassador_idx on public.ambassador_commissions(ambassador_id);
create index if not exists ambassador_commissions_status_idx on public.ambassador_commissions(status);
create index if not exists ambassador_withdrawals_ambassador_idx on public.ambassador_withdrawals(ambassador_id);

alter table public.ambassadors enable row level security;
alter table public.ambassador_referrals enable row level security;
alter table public.ambassador_commissions enable row level security;
alter table public.ambassador_withdrawals enable row level security;
alter table public.ambassador_settings enable row level security;

drop policy if exists "ambassadeur lit son dossier" on public.ambassadors;
create policy "ambassadeur lit son dossier" on public.ambassadors for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "ambassadeur lit ses attributions" on public.ambassador_referrals;
create policy "ambassadeur lit ses attributions" on public.ambassador_referrals for select to authenticated
  using (exists (
    select 1 from public.ambassadors a
    where a.id = ambassador_id and (a.user_id = auth.uid() or public.is_admin())
  ));

drop policy if exists "ambassadeur lit ses commissions" on public.ambassador_commissions;
create policy "ambassadeur lit ses commissions" on public.ambassador_commissions for select to authenticated
  using (exists (
    select 1 from public.ambassadors a
    where a.id = ambassador_id and (a.user_id = auth.uid() or public.is_admin())
  ));

drop policy if exists "ambassadeur lit ses retraits" on public.ambassador_withdrawals;
create policy "ambassadeur lit ses retraits" on public.ambassador_withdrawals for select to authenticated
  using (exists (
    select 1 from public.ambassadors a
    where a.id = ambassador_id and (a.user_id = auth.uid() or public.is_admin())
  ));

drop policy if exists "admin lit les parametres" on public.ambassador_settings;
create policy "admin lit les parametres" on public.ambassador_settings for select to authenticated
  using (public.is_admin());

grant select on public.ambassadors, public.ambassador_referrals,
  public.ambassador_commissions, public.ambassador_withdrawals to authenticated;
grant select on public.ambassador_settings to authenticated;
grant all on public.ambassadors, public.ambassador_referrals,
  public.ambassador_commissions, public.ambassador_withdrawals,
  public.ambassador_settings to service_role;

create or replace function public.record_ambassador_sale(
  p_payment_id uuid,
  p_portfolio_id uuid,
  p_user_id uuid,
  p_referral_code text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_ambassador_id uuid;
  v_rate_bps integer;
  v_sale_amount integer;
  v_commission integer;
begin
  if p_referral_code is null or btrim(p_referral_code) = '' then
    return;
  end if;

  select a.id into v_ambassador_id
  from public.ambassadors a
  where a.code = upper(btrim(p_referral_code))
    and a.status = 'active';

  if v_ambassador_id is null then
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
    ambassador_id, referred_user_id, portfolio_id, converted_at
  ) values (
    v_ambassador_id, p_user_id, p_portfolio_id, now()
  )
  on conflict (referred_user_id) do update
  set portfolio_id = excluded.portfolio_id,
      converted_at = coalesce(public.ambassador_referrals.converted_at, excluded.converted_at);

  v_commission := round(2000.0 * v_rate_bps / 10000.0);

  insert into public.ambassador_commissions(
    ambassador_id, payment_id, portfolio_id, sale_amount,
    rate_bps, commission_amount, status
  ) values (
    v_ambassador_id, p_payment_id, p_portfolio_id, v_sale_amount,
    v_rate_bps, v_commission, 'available'
  )
  on conflict (payment_id) do nothing;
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
begin
  for v_row in
    select id, commission_amount
    from public.ambassador_commissions
    where ambassador_id = p_ambassador_id
      and status = 'available'
      and commission_amount > 0
    order by created_at
    for update
  loop
    exit when v_remaining <= 0;
    update public.ambassador_commissions
    set status = 'paid',
        paid_at = now(),
        updated_at = now()
    where id = v_row.id;
    v_remaining := v_remaining - v_row.commission_amount;
  end loop;
end $$;

revoke execute on function public.consume_ambassador_commissions(uuid, integer) from public, anon;
grant execute on function public.consume_ambassador_commissions(uuid, integer) to service_role;
