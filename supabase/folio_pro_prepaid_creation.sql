begin;

do $$
begin
  if to_regclass('public.pro_portfolios') is null
     or to_regprocedure('public.is_folio_primary_admin()') is null then
    raise exception 'Migration annulée : exécutez d’abord folio_pro_activation.sql et folio_admin_entitlements.sql.';
  end if;

  if not exists (
    select 1 from pg_class
    where oid = to_regclass('public.pro_portfolios')::oid and relrowsecurity
  ) then
    raise exception 'Migration annulée : RLS doit être activée sur public.pro_portfolios.';
  end if;

  if exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pro_portfolios'
      and policyname not in ('pro owner read', 'pro owner create', 'pro owner update', 'pro owner delete')
  ) then
    raise exception 'Migration annulée : politiques RLS PRO supplémentaires détectées. Auditez-les avant de continuer.';
  end if;
end;
$$;

drop policy if exists "pro owner read" on public.pro_portfolios;
create policy "pro owner read"
on public.pro_portfolios
for select to authenticated
using (user_id = auth.uid() or public.is_folio_primary_admin());

drop policy if exists "pro owner create" on public.pro_portfolios;
create policy "pro owner create"
on public.pro_portfolios
for insert to authenticated
with check (user_id = auth.uid() or public.is_folio_primary_admin());

drop policy if exists "pro owner update" on public.pro_portfolios;
create policy "pro owner update"
on public.pro_portfolios
for update to authenticated
using (user_id = auth.uid() or public.is_folio_primary_admin())
with check (user_id = auth.uid() or public.is_folio_primary_admin());

drop policy if exists "pro owner delete" on public.pro_portfolios;
create policy "pro owner delete"
on public.pro_portfolios
for delete to authenticated
using (
  public.is_folio_primary_admin()
  or (user_id = auth.uid() and url is null and published_at is null)
);

commit;