-- Tradene: initial schema and access rules.
--
-- The access rules (row level security) are the safety mechanism of the whole
-- app: a restricted chemical and its listings are never returned to an account
-- that does not hold an approved, unexpired licence of the required type.
-- This is enforced here in the database, not in the website code.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.company_role as enum ('Manufacturer', 'Importer', 'Distributor', 'Buyer');
create type public.review_status as enum ('pending', 'approved', 'rejected');
create type public.chemical_tier as enum ('open', 'restricted', 'banned');
create type public.listing_status as enum ('draft', 'active', 'removed');
create type public.price_unit as enum ('kg', 'MT', 'litre');
create type public.document_kind as enum ('SDS', 'COA', 'TDS');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One row per signed-in person. Created automatically on sign-up.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete set null,
  slug text not null unique,
  name text not null,
  role public.company_role not null,
  city text not null,
  area text,
  established_year int,
  about text,
  response_time text,
  -- Set by Tradene staff after checking the company's registration.
  verification public.review_status not null default 'pending',
  -- For subscriptions later. null listing_limit means unlimited.
  plan text not null default 'free',
  listing_limit int,
  created_at timestamptz not null default now()
);

-- The kinds of licence Tradene recognises (filled in by staff once the
-- restricted list for Pakistan is confirmed).
create table public.license_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  issuing_authority text
);

-- A licence document a company has submitted, and staff's decision on it.
create table public.company_licenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  license_type_id uuid not null references public.license_types (id),
  license_number text,
  document_path text,
  status public.review_status not null default 'pending',
  expires_on date,
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  position int not null default 0
);

-- The master chemical list. The tier decides who can see and list it.
create table public.chemicals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cas text not null unique,
  synonyms text[] not null default '{}',
  tier public.chemical_tier not null default 'open',
  required_license_type_id uuid references public.license_types (id),
  constraint restricted_needs_license
    check (tier <> 'restricted' or required_license_type_id is not null)
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  company_id uuid not null references public.companies (id) on delete cascade,
  chemical_id uuid not null references public.chemicals (id),
  category_id uuid not null references public.categories (id),
  title text not null,
  grade text,
  purity text,
  form text,
  packaging text,
  moq text,
  origin text,
  -- Price in PKR. null means the seller keeps it private ("Request quote").
  price numeric(14, 2),
  price_unit public.price_unit not null default 'kg',
  sample_available boolean not null default false,
  description text,
  status public.listing_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index listings_company_idx on public.listings (company_id);
create index listings_chemical_idx on public.listings (chemical_id);
create index listings_category_idx on public.listings (category_id);

create table public.listing_documents (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  kind public.document_kind not null,
  storage_path text,
  unique (listing_id, kind)
);

-- Who looked at or enquired about a restricted listing, kept for audits.
create table public.restricted_access_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id),
  listing_id uuid not null references public.listings (id) on delete cascade,
  action text not null check (action in ('view', 'message', 'sample_request')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helper functions used by the access rules
-- ---------------------------------------------------------------------------
-- These run with the table owner's rights so that they can look things up
-- without themselves being blocked by the rules they implement.

create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_admin
  );
$$;

create function public.owns_company(target_company uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.companies
    where id = target_company and owner_id = (select auth.uid())
  );
$$;

-- True when the signed-in person's verified company holds an approved,
-- unexpired licence of the given type.
create function public.has_license(target_license_type uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.company_licenses cl
    join public.companies c on c.id = cl.company_id
    where c.owner_id = (select auth.uid())
      and c.verification = 'approved'
      and cl.license_type_id = target_license_type
      and cl.status = 'approved'
      and cl.expires_on is not null
      and cl.expires_on >= current_date
  );
$$;

-- The single rule that decides chemical visibility:
--   open       -> everyone
--   restricted -> holders of the required licence
--   banned     -> nobody
create function public.can_access_chemical(target_chemical uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.chemicals ch
    where ch.id = target_chemical
      and (
        ch.tier = 'open'
        or (ch.tier = 'restricted' and public.has_license(ch.required_license_type_id))
      )
  );
$$;

create function public.can_see_listing(target_listing uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.listings l
    join public.companies c on c.id = l.company_id
    where l.id = target_listing
      and (
        public.is_admin()
        or c.owner_id = (select auth.uid())
        or (
          l.status = 'active'
          and c.verification <> 'rejected'
          and public.can_access_chemical(l.chemical_id)
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Create a profile row whenever someone signs up.
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, phone) values (new.id, new.phone);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Only staff may change the fields that grant trust or access.
-- (auth.uid() is null for the dashboard and server-side admin tools, which
-- are allowed through.)
create function public.protect_staff_fields()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.is_admin() then
    return new;
  end if;

  if tg_table_name = 'profiles' then
    if tg_op = 'INSERT' then
      new.is_admin := false;
    else
      new.is_admin := old.is_admin;
    end if;
  elsif tg_table_name = 'companies' then
    if tg_op = 'INSERT' then
      new.verification := 'pending';
      new.plan := 'free';
      new.listing_limit := null;
    else
      new.verification := old.verification;
      new.plan := old.plan;
      new.listing_limit := old.listing_limit;
      new.owner_id := old.owner_id;
    end if;
  elsif tg_table_name = 'company_licenses' then
    new.status := 'pending';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end;
$$;

create trigger protect_profiles before insert or update on public.profiles
  for each row execute function public.protect_staff_fields();
create trigger protect_companies before insert or update on public.companies
  for each row execute function public.protect_staff_fields();
create trigger protect_company_licenses before insert on public.company_licenses
  for each row execute function public.protect_staff_fields();

create function public.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger listings_touch before update on public.listings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Access rules (row level security)
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.license_types enable row level security;
alter table public.company_licenses enable row level security;
alter table public.categories enable row level security;
alter table public.chemicals enable row level security;
alter table public.listings enable row level security;
alter table public.listing_documents enable row level security;
alter table public.restricted_access_log enable row level security;

-- profiles: you see and edit your own; staff see all.
create policy profiles_select on public.profiles for select
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update on public.profiles for update
  using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

-- companies: public unless rejected; owners manage their own.
create policy companies_select on public.companies for select
  using (
    verification <> 'rejected'
    or owner_id = (select auth.uid())
    or public.is_admin()
  );
create policy companies_insert on public.companies for insert to authenticated
  with check (owner_id = (select auth.uid()) or public.is_admin());
create policy companies_update on public.companies for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin())
  with check (owner_id = (select auth.uid()) or public.is_admin());
create policy companies_delete on public.companies for delete to authenticated
  using (public.is_admin());

-- license types and categories: readable by all, managed by staff.
create policy license_types_select on public.license_types for select using (true);
create policy license_types_write on public.license_types for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy categories_select on public.categories for select using (true);
create policy categories_write on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- company licences: private to the company and staff. Companies can submit;
-- only staff can approve, reject or edit.
create policy company_licenses_select on public.company_licenses for select to authenticated
  using (public.owns_company(company_id) or public.is_admin());
create policy company_licenses_insert on public.company_licenses for insert to authenticated
  with check (public.owns_company(company_id) or public.is_admin());
create policy company_licenses_update on public.company_licenses for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy company_licenses_delete on public.company_licenses for delete to authenticated
  using (public.is_admin());

-- chemicals: visibility follows the tier. Banned entries are staff-only.
create policy chemicals_select on public.chemicals for select
  using (public.can_access_chemical(id) or public.is_admin());
create policy chemicals_write on public.chemicals for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- listings: visible only if the viewer may access the chemical. Sellers can
-- only list chemicals they themselves may access, which blocks banned
-- chemicals and restricted ones they are not licensed for.
create policy listings_select on public.listings for select
  using (public.can_see_listing(id));
create policy listings_insert on public.listings for insert to authenticated
  with check (
    public.is_admin()
    or (public.owns_company(company_id) and public.can_access_chemical(chemical_id))
  );
create policy listings_update on public.listings for update to authenticated
  using (public.is_admin() or public.owns_company(company_id))
  with check (
    public.is_admin()
    or (public.owns_company(company_id) and public.can_access_chemical(chemical_id))
  );
create policy listings_delete on public.listings for delete to authenticated
  using (public.is_admin() or public.owns_company(company_id));

-- listing documents: follow the listing they belong to.
create policy listing_documents_select on public.listing_documents for select
  using (public.can_see_listing(listing_id));
create policy listing_documents_write on public.listing_documents for all to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.listings l
      where l.id = listing_id and public.owns_company(l.company_id)
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.listings l
      where l.id = listing_id and public.owns_company(l.company_id)
    )
  );

-- audit log: people can add their own entries; only staff can read them.
create policy access_log_insert on public.restricted_access_log for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy access_log_select on public.restricted_access_log for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Search
-- ---------------------------------------------------------------------------
-- Runs with the caller's own rights, so the rules above still apply to
-- every row it returns.

create function public.search_listings(
  q text default '',
  category_name text default '',
  city_name text default ''
)
returns setof public.listings
language sql stable security invoker set search_path = ''
as $$
  select l.*
  from public.listings l
  join public.chemicals ch on ch.id = l.chemical_id
  join public.categories cat on cat.id = l.category_id
  join public.companies co on co.id = l.company_id
  where l.status = 'active'
    and (category_name = '' or cat.name = category_name)
    and (city_name = '' or co.city = city_name)
    and (
      q = ''
      or l.title ilike '%' || q || '%'
      or ch.name ilike '%' || q || '%'
      or ch.cas ilike '%' || q || '%'
      or exists (
        select 1 from unnest(ch.synonyms) as s where s ilike '%' || q || '%'
      )
    )
  order by l.updated_at desc;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
-- Table-level permission for the website's two roles. What each role can
-- actually reach is then narrowed by the access rules above.

grant usage on schema public to anon, authenticated;
grant select on public.companies, public.categories, public.chemicals,
  public.listings, public.listing_documents, public.license_types to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to anon, authenticated;
