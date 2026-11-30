-- Tradene: optional product photos. Run after 0006_seller_listings.sql.
-- Safe to run more than once.

-- Up to four photos per listing, stored as paths in the bucket below, in
-- the order the seller chose (the first is the cover photo).
alter table public.listings
  add column if not exists images text[] not null default '{}';

alter table public.listings drop constraint if exists listings_images_limit;
alter table public.listings
  add constraint listings_images_limit check (cardinality(images) <= 4);

-- A public bucket: photos appear on product cards for everyone, signed in
-- or not. Files are stored as <company id>/<listing id>/<file>, and only the
-- company that owns the listing can add or remove them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listing-images', 'listing-images', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists listing_images_upload on storage.objects;
create policy listing_images_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'listing-images'
    and public.owns_listing_file(name)
  );

drop policy if exists listing_images_delete on storage.objects;
create policy listing_images_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'listing-images'
    and (public.owns_listing_file(name) or public.is_admin())
  );
