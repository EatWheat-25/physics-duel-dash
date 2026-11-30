-- A company can be more than one kind of business (for example an importer
-- that also trades locally). Run after 0010_company_logos.sql.
-- Safe to run more than once.

alter type public.company_role add value if not exists 'Trader';
alter type public.company_role add value if not exists 'Exporter';

alter table public.companies
  add column if not exists roles public.company_role[] not null default '{}';

update public.companies set roles = array[role] where cardinality(roles) = 0;

-- "role" stays as the main business type (the first one chosen), so older
-- queries keep working. This keeps the two columns in step.
create or replace function public.companies_sync_roles()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if cardinality(new.roles) = 0 then
    new.roles := array[new.role];
  else
    new.role := new.roles[1];
  end if;
  return new;
end;
$$;

drop trigger if exists companies_sync_roles on public.companies;
create trigger companies_sync_roles
  before insert or update on public.companies
  for each row execute function public.companies_sync_roles();
