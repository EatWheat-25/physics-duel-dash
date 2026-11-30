-- The admin account is noffal@tradene.pk, not info@tradene.pk.
-- Run after 0021_admin_lock.sql. Safe to run more than once.
--
-- Same lock as 0021 (the right email, marked admin, and the authenticator
-- code on the phone), for the private address: info@tradene.pk is shown
-- publicly on the site, noffal@tradene.pk is not.

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
    and exists (
      select 1
      from public.profiles p
      join auth.users u on u.id = p.id
      where p.id = (select auth.uid())
        and p.is_admin
        and lower(u.email) = 'noffal@tradene.pk'
    );
$$;

-- Admin rights belong to noffal@tradene.pk only.
update public.profiles p
set is_admin = exists (
  select 1 from auth.users u where u.id = p.id and lower(u.email) = 'noffal@tradene.pk'
)
where p.is_admin is distinct from exists (
  select 1 from auth.users u where u.id = p.id and lower(u.email) = 'noffal@tradene.pk'
);

do $$
begin
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.is_admin and lower(u.email) = 'noffal@tradene.pk'
  ) then
    raise notice 'No noffal@tradene.pk account yet: sign in on tradene.pk with it once, then run this file again.';
  end if;
end;
$$;
