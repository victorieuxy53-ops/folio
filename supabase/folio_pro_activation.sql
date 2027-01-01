begin;

-- This migration is additive and aborts if the PRO objects already exist.
do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.portfolios') is null then
    raise exception 'Migration annulée : profils ou portfolios STANDARD absents.';
  end if;

  if to_regclass('public.pro_portfolios') is not null
     or to_regclass('public.pro_activation_requests') is not null then
    raise exception 'Migration annulée : objet FOLIO PRO déjà existant.';
  end if;
end;
$$;

-- Do not continue if a user role can update profiles globally or update role directly.
do $$
begin
  if has_table_privilege('anon', 'public.profiles', 'UPDATE')
     or has_table_privilege('authenticated', 'public.profiles', 'UPDATE') then
    raise exception 'Migration annulée : UPDATE global sur profiles pour anon ou authenticated.';
  end if;

  if has_column_privilege('anon', 'public.profiles', 'role', 'UPDATE')
     or has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE') then
    raise exception 'Migration annulée : role est modifiable directement par anon ou authenticated.';
  end if;
end;
$$;

alter table public.profiles
  add column if not exists plan text;

update public.profiles
set plan = 'standard'
where plan is null;

alter table public.profiles
  alter column plan set default 'standard',
  alter column plan set not null;

do $$
begin
  if exists (
    select 1
    from public.profiles
    where plan not in ('standard', 'pro')
  ) then
    raise exception 'Migration annulée : valeur plan invalide.';
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_plan_check'
  ) then
    alter table public.profiles
      add constraint profiles_plan_check
      check (plan in ('standard', 'pro'));
  end if;
end;
$$;

-- Verify plan and role privileges again after plan is added.
do $$
begin
  if has_table_privilege('anon', 'public.profiles', 'UPDATE')
     or has_table_privilege('authenticated', 'public.profiles', 'UPDATE') then
    raise exception 'Migration annulée : UPDATE global sur profiles après ajout de plan.';
  end if;

  if has_column_privilege('anon', 'public.profiles', 'plan', 'UPDATE')
     or has_column_privilege('authenticated', 'public.profiles', 'plan', 'UPDATE')
     or has_column_privilege('anon', 'public.profiles', 'role', 'UPDATE')
     or has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE') then
    raise exception 'Migration annulée : plan ou role reste modifiable par anon ou authenticated.';
  end if;
end;
$$;

revoke update (plan, role)
  on table public.profiles
  from public, anon, authenticated;

create table public.pro_portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  slug text not null unique
    check (
      slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      and char_length(slug) between 3 and 32
    ),
  content jsonb not null default '{}'
    check (octet_length(content::text) < 500000),
  url text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index pro_portfolios_user_id_idx
  on public.pro_portfolios(user_id);

alter table public.pro_portfolios enable row level security;

create table public.pro_activation_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique
    references public.profiles(id) on delete cascade,
  checkout_id text not null unique,
  checkout_url text,
  transaction_id text unique,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'cancelled')),
  amount integer not null
    check (amount = 5000),
  currency text not null
    check (currency = 'XOF'),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.pro_activation_requests enable row level security;

create function public.handle_pro_portfolio_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger on_pro_portfolio_update
before update on public.pro_portfolios
for each row execute function public.handle_pro_portfolio_update();

create policy "pro owner read"
on public.pro_portfolios
for select to authenticated
using (
  user_id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro')
);

create policy "pro owner create"
on public.pro_portfolios
for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro')
);

create policy "pro owner update"
on public.pro_portfolios
for update to authenticated
using (
  user_id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro')
)
with check (
  user_id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro')
);

create policy "pro owner delete"
on public.pro_portfolios
for delete to authenticated
using (
  user_id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro')
);

create function public.activate_profile_pro(
  p_user_id uuid,
  p_checkout_id text,
  p_transaction_id text,
  p_amount integer,
  p_currency text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  activation public.pro_activation_requests%rowtype;
begin
  if p_amount <> 5000 or p_currency <> 'XOF' then
    raise exception 'Paiement PRO invalide';
  end if;

  if p_transaction_id is null or btrim(p_transaction_id) = '' then
    raise exception 'Transaction PRO invalide';
  end if;

  select *
  into activation
  from public.pro_activation_requests
  where user_id = p_user_id
    and checkout_id = p_checkout_id
  for update;

  if activation.id is null then
    raise exception 'Activation PRO introuvable';
  end if;

  if activation.amount <> 5000 or activation.currency <> 'XOF' then
    raise exception 'Demande PRO invalide';
  end if;

  if activation.status = 'paid' then
    if activation.transaction_id is distinct from p_transaction_id then
      raise exception 'Transaction PRO différente';
    end if;

    update public.profiles
    set plan = 'pro'
    where id = p_user_id;

    if not found then
      raise exception 'Profil utilisateur introuvable';
    end if;

    return true;
  end if;

  if activation.status <> 'pending' then
    raise exception 'Activation PRO déjà clôturée';
  end if;

  update public.pro_activation_requests
  set status = 'paid',
      transaction_id = p_transaction_id,
      paid_at = now()
  where id = activation.id;

  update public.profiles
  set plan = 'pro'
  where id = p_user_id;

  if not found then
    raise exception 'Profil utilisateur introuvable';
  end if;

  return true;
end;
$$;

revoke all on table public.pro_portfolios
  from public, anon, authenticated;

revoke all on table public.pro_activation_requests
  from public, anon, authenticated;

revoke all on function public.handle_pro_portfolio_update()
  from public, anon, authenticated;

revoke all on function public.activate_profile_pro(uuid,text,text,integer,text)
  from public, anon, authenticated;

grant select
  on table public.pro_portfolios
  to authenticated;

grant insert (user_id, slug, content)
  on table public.pro_portfolios
  to authenticated;

grant update (slug, content)
  on table public.pro_portfolios
  to authenticated;

grant delete
  on table public.pro_portfolios
  to authenticated;

grant all
  on table public.pro_portfolios
  to service_role;

grant all
  on table public.pro_activation_requests
  to service_role;

grant execute
  on function public.handle_pro_portfolio_update()
  to service_role;

grant execute
  on function public.activate_profile_pro(uuid,text,text,integer,text)
  to service_role;

commit;
