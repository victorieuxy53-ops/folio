begin;

do $$
begin
  if to_regprocedure('public.is_folio_primary_admin()') is null
     or to_regclass('public.profiles') is null
     or to_regclass('public.portfolios') is null
     or to_regclass('public.payments') is null
     or to_regclass('public.events') is null
    or to_regclass('public.visits') is null
     or not exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'profiles'
         and column_name = 'is_primary_admin'
     ) then
    raise exception 'Migration annulée : exécutez d’abord folio_admin_entitlements.sql.';
  end if;

  if (select count(*) from public.profiles where role = 'admin' and is_primary_admin) <> 1 then
    raise exception 'Migration annulée : un seul compte admin principal doit être désigné.';
  end if;

  if exists (
    select 1 from pg_class
    where oid in (
      to_regclass('public.profiles')::oid,
      to_regclass('public.portfolios')::oid,
      to_regclass('public.payments')::oid,
      to_regclass('public.events')::oid
    ) and not relrowsecurity
  ) then
    raise exception 'Migration annulée : RLS doit être activée sur les tables Folio concernées.';
  end if;

  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles', 'portfolios', 'payments', 'events')
      and not (
        (tablename = 'profiles' and policyname = 'lecture profil')
        or (tablename = 'portfolios' and policyname in (
          'lecture portfolio', 'création portfolio', 'modif portfolio', 'suppression brouillon'
        ))
        or (tablename = 'payments' and policyname = 'lecture paiements')
        or (tablename = 'events' and policyname = 'lecture activité')
      )
  ) then
    raise exception 'Migration annulée : politiques RLS supplémentaires détectées sur les données Folio. Auditez-les avant de continuer.';
  end if;

  if exists (
    select 1
    from (values
      ('profiles', 'id'), ('profiles', 'role'), ('profiles', 'created_at'),
      ('portfolios', 'user_id'), ('portfolios', 'slug'), ('portfolios', 'url'), ('portfolios', 'created_at'),
      ('payments', 'user_id'), ('payments', 'amount'), ('payments', 'created_at'),
      ('events', 'user_id'),
      ('visits', 'day'), ('visits', 'site'), ('visits', 'visitors')
    ) as required(table_name, column_name)
    where not exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public'
        and c.table_name = required.table_name
        and c.column_name = required.column_name
    )
  ) then
    raise exception 'Migration annulée : colonnes requises par admin_stats manquantes.';
  end if;
end;
$$;

-- Ne pas modifier public.is_admin() : les politiques RLS du programme ambassadeur
-- et ses API conservent leur contrôle historique role=admin + MFA.
drop policy if exists "lecture profil" on public.profiles;
create policy "lecture profil" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_folio_primary_admin());

drop policy if exists "lecture portfolio" on public.portfolios;
create policy "lecture portfolio" on public.portfolios for select to authenticated
  using (user_id = auth.uid() or public.is_folio_primary_admin());

drop policy if exists "lecture paiements" on public.payments;
create policy "lecture paiements" on public.payments for select to authenticated
  using (user_id = auth.uid() or public.is_folio_primary_admin());

drop policy if exists "lecture activité" on public.events;
create policy "lecture activité" on public.events for select to authenticated
  using (public.is_folio_primary_admin());

create or replace function public.admin_stats()
returns json
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_folio_primary_admin() then
    raise exception 'Accès refusé';
  end if;

  return json_build_object(
    'users', (select count(*) from public.profiles),
    'portfolios', (select count(*) from public.portfolios),
    'creators', (select count(distinct user_id) from public.portfolios),
    'published', (select count(*) from public.portfolios where url is not null),
    'paying', (select count(distinct user_id) from public.payments where amount > 0),
    'revenue', (select coalesce(sum(amount), 0) from public.payments),
    'daily', (
      select json_agg(json_build_object(
        'day', d.day,
        'visitors', (select coalesce(sum(v.visitors), 0) from public.visits v where v.day = d.day and v.site = ''),
        'site_visitors', (select coalesce(sum(v.visitors), 0) from public.visits v where v.day = d.day and v.site <> ''),
        'signups', (select count(*) from public.profiles p where p.created_at::date = d.day),
        'created', (select count(*) from public.portfolios p where p.created_at::date = d.day),
        'payments', (select count(*) from public.payments y where y.created_at::date = d.day and y.amount > 0),
        'revenue', (select coalesce(sum(amount), 0) from public.payments y where y.created_at::date = d.day)
      ) order by d.day)
      from (select generate_series(current_date - 29, current_date, interval '1 day')::date as day) d
    ),
    'sites', (
      select coalesce(json_agg(s order by s.visitors desc), '[]')
      from (
        select p.slug, p.url, sum(v.visitors) as visitors
        from public.visits v join public.portfolios p on p.slug = v.site
        where v.day > current_date - 30
        group by p.slug, p.url
        order by visitors desc
        limit 10
      ) s
    )
  );
end;
$$;

revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated, service_role;

commit;