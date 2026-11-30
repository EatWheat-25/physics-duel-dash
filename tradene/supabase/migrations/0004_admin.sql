-- Tradene: support for the admin panel. Run after 0003_messaging.sql.

-- Keep each person's sign-in email on their profile so staff can see who
-- owns a company. (Profiles are readable only by their owner and staff.)
alter table public.profiles add column email text;

update public.profiles p
  set email = u.email
  from auth.users u
  where u.id = p.id;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, phone, email)
  values (new.id, new.phone, new.email);
  return new;
end;
$$;

-- "removed" is a staff decision. A seller can hide their own listing by
-- making it a draft, but cannot mark a listing removed or bring a removed
-- one back.
create function public.protect_listing_status()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status = 'removed' then
      new.status := 'draft';
    end if;
  elsif old.status = 'removed' or new.status = 'removed' then
    new.status := old.status;
  end if;
  return new;
end;
$$;

create trigger protect_listing_status
  before insert or update on public.listings
  for each row execute function public.protect_listing_status();
