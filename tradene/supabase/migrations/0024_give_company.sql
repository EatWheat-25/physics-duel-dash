-- Staff can hand a company straight to someone who already has an account,
-- by their email, instead of sending a claim link.
-- Run after 0023_admin_licences.sql. Safe to run more than once.
--
-- Only for companies with no owner, and only to an account that does not
-- already own a company (one company per account). Any claim link for the
-- company stops working, since it now has an owner.

create or replace function public.give_company(target_company uuid, owner_email text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  new_owner uuid;
  company_name text;
begin
  if not public.is_admin() then
    raise exception 'Only Tradene staff can give a company to someone.';
  end if;

  select id into new_owner
  from auth.users
  where lower(email) = lower(trim(owner_email))
  limit 1;
  if new_owner is null then
    raise exception 'No account uses % yet. Ask them to sign in on tradene.pk once with that email, or send them a claim link instead.', trim(owner_email);
  end if;

  select name into company_name
  from public.companies
  where id = target_company and owner_id is null
  for update;
  if not found then
    raise exception 'This company already has an owner.';
  end if;

  if exists (select 1 from public.companies where owner_id = new_owner) then
    raise exception '% already has a company on Tradene. One account can own one company.', trim(owner_email);
  end if;

  update public.companies set owner_id = new_owner where id = target_company;
  delete from public.company_claims where company_id = target_company;
  return company_name;
end;
$$;
revoke all on function public.give_company(uuid, text) from public, anon;
grant execute on function public.give_company(uuid, text) to authenticated;
