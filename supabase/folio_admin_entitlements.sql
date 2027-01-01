begin;

-- À appliquer après schema.sql et folio_pro_activation.sql. Cette migration ne crée
-- aucun utilisateur et ne change aucun rôle : elle désigne un seul compte admin existant.
do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.portfolios') is null
     or to_regclass('public.pro_portfolios') is null
     or to_regclass('public.pro_activation_requests') is null
     or not exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'profiles'
         and column_name in ('plan', 'role')
       group by table_schema, table_name
       having count(distinct column_name) = 2
     ) then
    raise exception 'Migration annulée : exécutez d’abord schema.sql et folio_pro_activation.sql.';
  end if;
end;
$$;

alter table public.profiles
  add column if not exists is_primary_admin boolean not null default false;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles'
      and column_name = 'is_primary_admin' and data_type = 'boolean'
  ) then
    raise exception 'Migration annulée : profiles.is_primary_admin doit être de type boolean.';
  end if;
end;
$$;

update public.profiles set is_primary_admin = false where is_primary_admin is null;
alter table public.profiles
  alter column is_primary_admin set default false,
  alter column is_primary_admin set not null;

-- Si plusieurs admins existent déjà, remplacez <UUID> par celui du compte voulu
-- et décommentez cette instruction avant d'exécuter la migration.
-- update public.profiles set is_primary_admin = true where id = '<UUID>' and role = 'admin';

do $$
declare
  admin_count integer;
  primary_count integer;
begin
  select count(*) into admin_count from public.profiles where role = 'admin';
  select count(*) into primary_count from public.profiles where is_primary_admin;

  if primary_count = 0 then
    if admin_count <> 1 then
      raise exception 'Migration annulée : % profils admin trouvés. Identifiez explicitement le compte admin principal avant de relancer.', admin_count;
    end if;
    update public.profiles set is_primary_admin = true where role = 'admin';
  elsif primary_count <> 1 then
    raise exception 'Migration annulée : % comptes principaux sont désignés ; un seul est autorisé.', primary_count;
  end if;

  if exists (select 1 from public.profiles where is_primary_admin and role <> 'admin') then
    raise exception 'Migration annulée : le compte principal désigné ne possède pas le rôle admin.';
  end if;
end;
$$;

create unique index if not exists profiles_one_primary_admin_idx
  on public.profiles (is_primary_admin) where is_primary_admin;

revoke update
  on table public.profiles from public, anon, authenticated;
revoke update (role, plan, is_primary_admin)
  on table public.profiles from public, anon, authenticated;

create or replace function public.is_folio_primary_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin' and is_primary_admin
    );
$$;

revoke all on function public.is_folio_primary_admin() from public, anon;
grant execute on function public.is_folio_primary_admin() to authenticated, service_role;

drop policy if exists "création portfolio" on public.portfolios;
create policy "création portfolio" on public.portfolios for insert to authenticated
  with check (
    (user_id = auth.uid()
      and (select count(*) from public.portfolios where user_id = auth.uid() and url is null) < 10)
    or public.is_folio_primary_admin()
  );

drop policy if exists "modif portfolio" on public.portfolios;
create policy "modif portfolio" on public.portfolios for update to authenticated
  using (user_id = auth.uid() or public.is_folio_primary_admin())
  with check (user_id = auth.uid() or public.is_folio_primary_admin());

drop policy if exists "suppression brouillon" on public.portfolios;
create policy "suppression brouillon" on public.portfolios for delete to authenticated
  using ((user_id = auth.uid() and url is null) or public.is_folio_primary_admin());

drop policy if exists "pro owner read" on public.pro_portfolios;
create policy "pro owner read" on public.pro_portfolios for select to authenticated
  using (
    public.is_folio_primary_admin()
    or (user_id = auth.uid() and exists (
      select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro'
    ))
  );

drop policy if exists "pro owner create" on public.pro_portfolios;
create policy "pro owner create" on public.pro_portfolios for insert to authenticated
  with check (
    public.is_folio_primary_admin()
    or (user_id = auth.uid() and exists (
      select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro'
    ))
  );

drop policy if exists "pro owner update" on public.pro_portfolios;
create policy "pro owner update" on public.pro_portfolios for update to authenticated
  using (
    public.is_folio_primary_admin()
    or (user_id = auth.uid() and exists (
      select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro'
    ))
  )
  with check (
    public.is_folio_primary_admin()
    or (user_id = auth.uid() and exists (
      select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro'
    ))
  );

drop policy if exists "pro owner delete" on public.pro_portfolios;
create policy "pro owner delete" on public.pro_portfolios for delete to authenticated
  using (
    public.is_folio_primary_admin()
    or (user_id = auth.uid() and exists (
      select 1 from public.profiles p where p.id = auth.uid() and p.plan = 'pro'
    ))
  );

alter table public.pro_portfolios drop constraint if exists pro_portfolios_user_id_key;
drop index if exists public.pro_portfolios_user_id_key;
create index if not exists pro_portfolios_user_id_idx on public.pro_portfolios(user_id);

commit;
