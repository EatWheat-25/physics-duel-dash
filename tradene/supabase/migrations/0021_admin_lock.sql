-- Locks the admin panel to one account and two-step sign-in.
-- The admin email was changed to noffal@tradene.pk in 0022_admin_email.sql.
-- Run after 0020_company_claims.sql. Safe to run more than once.
--
-- Admin rights now need all three:
--   1. the account's email is info@tradene.pk;
--   2. the account is marked as admin (profiles.is_admin);
--   3. this session was confirmed with a code from the authenticator app on
--      the admin's phone (Supabase calls this "aal2").
-- So a stolen email code, or signing in on the normal site, gives no admin
-- access without the phone as well.
--
-- Before running: sign in on tradene.pk once with info@tradene.pk, so the
-- account exists. This file then gives admin to that account only and takes
-- it from every other account.
--
-- Lost the phone? In Supabase go to Authentication -> Users, open
-- info@tradene.pk and remove its MFA factor, then set it up again at
-- tradene.pk/admin/login.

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
        and lower(u.email) = 'info@tradene.pk'
    );
$$;

-- Admin rights belong to info@tradene.pk only.
update public.profiles p
set is_admin = exists (
  select 1 from auth.users u where u.id = p.id and lower(u.email) = 'info@tradene.pk'
)
where p.is_admin is distinct from exists (
  select 1 from auth.users u where u.id = p.id and lower(u.email) = 'info@tradene.pk'
);

do $$
begin
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.is_admin and lower(u.email) = 'info@tradene.pk'
  ) then
    raise notice 'No info@tradene.pk account yet: sign in on tradene.pk with it once, then run this file again.';
  end if;
end;
$$;
