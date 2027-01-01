-- FOLIO PRO is isolated from public.portfolios and the STANDARD publication flow.
-- Run after supabase/schema.sql. Only a trusted administrator/service role may
-- grant plan = 'pro'; authenticated clients receive no profile write permission.

alter table public.profiles
  add column if not exists plan text not null default 'standard';

alter table public.profiles
  drop constraint if exists profiles_plan_check;
alter table public.profiles
  add constraint profiles_plan_check check (plan in ('standard', 'pro'));

create table if not exists public.pro_portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 32),
  content jsonb not null default '{}' check (octet_length(content::text) < 500000),
  url text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pro_portfolios_user_id_idx on public.pro_portfolios(user_id);
alter table public.pro_portfolios enable row level security;

create or replace function public.handle_pro_portfolio_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists on_pro_portfolio_update on public.pro_portfolios;
create trigger on_pro_portfolio_update before update on public.pro_portfolios
  for each row execute function public.handle_pro_portfolio_update();

drop policy if exists "pro owner read" on public.pro_portfolios;
create policy "pro owner read" on public.pro_portfolios for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro')
  );

drop policy if exists "pro owner create" on public.pro_portfolios;
create policy "pro owner create" on public.pro_portfolios for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro')
  );

drop policy if exists "pro owner update" on public.pro_portfolios;
create policy "pro owner update" on public.pro_portfolios for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro')
  )
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro')
  );

drop policy if exists "pro owner delete" on public.pro_portfolios;
create policy "pro owner delete" on public.pro_portfolios for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro')
  );

revoke all on public.pro_portfolios from anon, authenticated;
grant select, insert, update, delete on public.pro_portfolios to authenticated;
grant all on public.pro_portfolios to service_role;
grant execute on function public.handle_pro_portfolio_update() to service_role;