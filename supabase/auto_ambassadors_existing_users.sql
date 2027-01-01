-- Active automatiquement les liens ambassadeurs pour tous les comptes existants.
-- Les comptes suspendus (disabled) restent suspendus.

insert into public.ambassadors(
  user_id, code, status, affiliate_link, activated_at
)
select
  p.id,
  'FOLIO-' || upper(substr(replace(p.id::text, '-', ''), 1, 12)),
  'active',
  '/r/FOLIO-' || upper(substr(replace(p.id::text, '-', ''), 1, 12)),
  now()
from public.profiles p
on conflict (user_id) do update
set
  code = coalesce(nullif(ambassadors.code, ''), excluded.code),
  affiliate_link = '/r/' || coalesce(nullif(ambassadors.code, ''), excluded.code),
  status = case
    when ambassadors.status = 'disabled' then 'disabled'
    else 'active'
  end,
  activated_at = case
    when ambassadors.status = 'disabled' then ambassadors.activated_at
    else coalesce(ambassadors.activated_at, now())
  end,
  updated_at = now();

insert into public.ambassador_notifications(user_id, ambassador_id, type, title, message)
select
  a.user_id,
  a.id,
  'link_available',
  'Votre lien ambassadeur est disponible',
  'Votre lien personnel est actif. Vous pouvez le copier et le partager depuis MON ESPACE AMBASSADEUR.'
from public.ambassadors a
where a.status = 'active'
and not exists (
  select 1
  from public.ambassador_notifications n
  where n.ambassador_id = a.id
    and n.type = 'link_available'
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100));

  insert into public.events (user_id, type) values (new.id, 'signup');

  v_code := 'FOLIO-' || upper(substr(replace(new.id::text, '-', ''), 1, 12));

  insert into public.ambassadors(user_id, code, status, affiliate_link, activated_at)
  values (new.id, v_code, 'active', '/r/' || v_code, now())
  on conflict (user_id) do update
  set
    status = case when ambassadors.status = 'disabled' then 'disabled' else 'active' end,
    affiliate_link = '/r/' || coalesce(nullif(ambassadors.code, ''), v_code),
    activated_at = case
      when ambassadors.status = 'disabled' then ambassadors.activated_at
      else coalesce(ambassadors.activated_at, now())
    end,
    updated_at = now();

  v_code := upper(btrim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')));
  if v_code <> '' then
    insert into public.ambassador_referrals(ambassador_id, referred_user_id, signup_at, source)
    select a.id, new.id, now(), 'signup'
    from public.ambassadors a
    where a.code = v_code
      and a.status = 'active'
      and a.user_id <> new.id
    on conflict (referred_user_id) do nothing;
  end if;

  return new;
end $$;
