-- Company logos. Run after 0009_more_solvents.sql. Safe to run more than once.

-- Path of the logo in the bucket below, or null for the letter badge.
alter table public.companies add column if not exists logo text;

-- A public bucket, since logos appear for everyone. Files are stored as
-- <company id>/<file>, and only the company's owner (or staff) can change them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'company-logos', 'company-logos', true, 2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create or replace function public.owns_company_file(object_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.companies c
    where c.id::text = split_part(object_name, '/', 1)
      and c.owner_id = (select auth.uid())
  );
$$;

grant execute on function public.owns_company_file(text) to authenticated;

drop policy if exists company_logos_upload on storage.objects;
create policy company_logos_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'company-logos'
    and (public.owns_company_file(name) or public.is_admin())
  );

drop policy if exists company_logos_delete on storage.objects;
create policy company_logos_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'company-logos'
    and (public.owns_company_file(name) or public.is_admin())
  );
