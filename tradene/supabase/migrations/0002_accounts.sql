-- Tradene: accounts. Company sign-up details, verification documents and the
-- private file storage they are kept in. Run after 0001_init.sql.

-- One company per account, plus the tax number staff check during verification.
alter table public.companies add column ntn text;
create unique index companies_one_per_owner
  on public.companies (owner_id) where owner_id is not null;

-- Documents a company submits to prove it is a real, registered business
-- (NTN certificate, SECP or chamber registration and so on).
create table public.company_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  label text not null,
  file_name text not null,
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

alter table public.company_documents enable row level security;

-- Private to the company and Tradene staff. Companies can add documents but
-- not edit or remove them once submitted.
create policy company_documents_select on public.company_documents for select to authenticated
  using (public.owns_company(company_id) or public.is_admin());
create policy company_documents_insert on public.company_documents for insert to authenticated
  with check (
    public.owns_company(company_id)
    -- The file must sit in the company's own storage folder.
    and split_part(storage_path, '/', 1) = company_id::text
  );
create policy company_documents_delete on public.company_documents for delete to authenticated
  using (public.is_admin());

grant select, insert, delete on public.company_documents to authenticated;

-- ---------------------------------------------------------------------------
-- File storage
-- ---------------------------------------------------------------------------
-- A private bucket. Files are stored as <company id>/<file>, and only that
-- company's owner and staff can read them. Nothing here is ever public.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'verification', 'verification', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;

-- True when the first folder of the file path is a company the signed-in
-- person owns.
create function public.owns_storage_folder(object_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.companies
    where id::text = split_part(object_name, '/', 1)
      and owner_id = (select auth.uid())
  );
$$;

create policy verification_read on storage.objects for select to authenticated
  using (
    bucket_id = 'verification'
    and (public.owns_storage_folder(name) or public.is_admin())
  );
create policy verification_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'verification'
    and public.owns_storage_folder(name)
  );
