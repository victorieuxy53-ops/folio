-- FOLIO : trois codes promotionnels gratuits, utilisables une fois chacun.
-- Migration additive : aucune suppression de table ou de donnée existante.

create table if not exists public.promo_codes (
  code text primary key,
  active boolean not null default true,
  max_uses integer not null default 1 check (max_uses >= 1),
  uses integer not null default 0 check (uses >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  code text not null references public.promo_codes(code) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete cascade,
  portfolio_id uuid not null references public.portfolios(id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  unique(code),
  unique(user_id, portfolio_id)
);

alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;

revoke all on public.promo_codes, public.promo_redemptions from anon;
grant select on public.promo_codes to authenticated;
grant select on public.promo_redemptions to authenticated;
grant all on public.promo_codes, public.promo_redemptions to service_role;

insert into public.promo_codes(code, active, max_uses, uses) values
  ('FOLIO-7K9M2Q', true, 1, 0),
  ('FOLIO-H4R8T3X', true, 1, 0),
  ('FOLIO-C6W1N5P', true, 1, 0)
on conflict (code) do nothing;

create or replace function public.redeem_promo_code(
  p_code text,
  p_user_id uuid,
  p_portfolio_id uuid
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_uses integer;
  v_existing uuid;
begin
  select id into v_existing
  from public.promo_redemptions
  where code = v_code and user_id = p_user_id and portfolio_id = p_portfolio_id;

  if v_existing is not null then
    return true;
  end if;

  select uses into v_uses
  from public.promo_codes
  where code = v_code and active = true
  for update;

  if v_uses is null or v_uses >= 1 then
    return false;
  end if;

  insert into public.promo_redemptions(code, user_id, portfolio_id)
  values (v_code, p_user_id, p_portfolio_id);

  update public.promo_codes
  set uses = uses + 1
  where code = v_code;

  return true;
end $$;

revoke execute on function public.redeem_promo_code(text, uuid, uuid) from public, anon;
grant execute on function public.redeem_promo_code(text, uuid, uuid) to service_role;
