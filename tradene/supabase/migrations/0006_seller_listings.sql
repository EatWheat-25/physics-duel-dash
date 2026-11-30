-- Tradene: sellers list their own products. Run after 0005_market.sql.
--
-- Adds the specification fields solvent buyers ask for, a place to store each
-- listing's COA / TDS / SDS, and the first solvents in the catalogue.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Specification fields
-- ---------------------------------------------------------------------------
-- Free text, because certificates give ranges and limits ("0.865-0.875",
-- "Min 32") and measure at different temperatures (15 °C, 20 °C, 60 °F).
-- Pure solvents are judged on purity and water; petroleum solvents (MTT,
-- white spirit, kerosene, naphtha) on density, flash point and distillation.

alter table public.listings add column if not exists density text;
alter table public.listings add column if not exists flash_point text;
alter table public.listings add column if not exists water_content text;
alter table public.listings add column if not exists distillation_range text;

-- ---------------------------------------------------------------------------
-- Listing documents (COA, TDS, SDS)
-- ---------------------------------------------------------------------------
-- A private bucket. Files are stored as <company id>/<listing id>/<file>.
-- Signed-in people who can see the listing can read them; only the company
-- that owns the listing can add or replace them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listing-documents', 'listing-documents', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;

create or replace function public.can_see_listing_file(object_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.listings l
    where l.id::text = split_part(object_name, '/', 2)
      and l.company_id::text = split_part(object_name, '/', 1)
      and public.can_see_listing(l.id)
  );
$$;

create or replace function public.owns_listing_file(object_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.listings l
    where l.id::text = split_part(object_name, '/', 2)
      and l.company_id::text = split_part(object_name, '/', 1)
      and public.owns_company(l.company_id)
  );
$$;

grant execute on function public.can_see_listing_file(text) to authenticated;
grant execute on function public.owns_listing_file(text) to authenticated;

drop policy if exists listing_files_read on storage.objects;
create policy listing_files_read on storage.objects for select to authenticated
  using (
    bucket_id = 'listing-documents'
    and (public.can_see_listing_file(name) or public.is_admin())
  );

drop policy if exists listing_files_upload on storage.objects;
create policy listing_files_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'listing-documents'
    and public.owns_listing_file(name)
  );

drop policy if exists listing_files_delete on storage.objects;
create policy listing_files_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'listing-documents'
    and (public.owns_listing_file(name) or public.is_admin())
  );

-- ---------------------------------------------------------------------------
-- Catalogue: a category for petroleum solvents and the first solvents
-- ---------------------------------------------------------------------------
-- All open: anyone can see and list them. Staff can correct names, synonyms
-- or CAS numbers later in the admin panel. Petroleum solvents are mixtures,
-- so their CAS numbers are the common registry entries for each cut.

insert into public.categories (name, position)
values ('Petroleum Solvents', 9)
on conflict (name) do nothing;

insert into public.chemicals (name, cas, synonyms, tier) values
  ('Toluene', '108-88-3', array['Toluol', 'Methylbenzene']::text[], 'open'),
  ('Methanol', '67-56-1', array['Methyl Alcohol', 'MeOH']::text[], 'open'),
  ('Isopropyl Alcohol', '67-63-0', array['IPA', 'Isopropanol', '2-Propanol']::text[], 'open'),
  ('Methyl Ethyl Ketone', '78-93-3', array['MEK', 'Butanone', '2-Butanone']::text[], 'open'),
  ('Methylene Chloride', '75-09-2', array['MDC', 'Dichloromethane', 'DCM']::text[], 'open'),
  ('Ethylene Glycol Monoethyl Ether', '110-80-5', array['EE', 'Ethyl Cellosolve', '2-Ethoxyethanol']::text[], 'open'),
  ('Kerosene', '8008-20-6', array['SKO', 'Superior Kerosene Oil']::text[], 'open'),
  ('Mineral Turpentine', '64742-88-7', array['MTT', 'Mineral Turpentine Oil']::text[], 'open'),
  ('White Spirit', '8052-41-3', array['Stoddard Solvent', 'Mineral Spirits']::text[], 'open'),
  ('Solvent Naphtha (Light Aliphatic)', '64742-89-8', array['Solvent Naphtha', 'SBP Solvent', 'Solvent 45/120']::text[], 'open')
on conflict (cas) do nothing;
