-- Companies set up by staff, handed over with a claim link.
-- Run after 0019_error_alerts.sql. Safe to run more than once.
--
-- Staff create a company with no owner, add its products, then make a claim
-- link (tradene.pk/claim/<code>) and send it to the business on WhatsApp. The
-- first person who opens it and signs in becomes the owner, with everything
-- already there. A link works once and expires after 30 days; making a new
-- link cancels the old one. Only a fingerprint of the code is stored, so not
-- even staff can read a link back later: they make a new one instead.

create table if not exists public.company_claims (
  company_id uuid primary key references public.companies (id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.company_claims enable row level security;
drop policy if exists company_claims_staff_read on public.company_claims;
create policy company_claims_staff_read on public.company_claims for select using (public.is_admin());

-- Staff only: a new claim link code for a company that has no owner yet.
create or replace function public.create_claim_link(target_company uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  code text;
begin
  if not public.is_admin() then
    raise exception 'Only Tradene staff can make claim links.';
  end if;
  if not exists (select 1 from public.companies where id = target_company and owner_id is null) then
    raise exception 'This company already has an owner.';
  end if;
  -- 64 random characters from two random UUIDs.
  code := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.company_claims (company_id, code_hash, expires_at, created_by)
  values (target_company, encode(sha256(convert_to(code, 'UTF8')), 'hex'), now() + interval '30 days', (select auth.uid()))
  on conflict (company_id) do update
    set code_hash = excluded.code_hash, expires_at = excluded.expires_at,
        created_by = excluded.created_by, created_at = now();
  return code;
end;
$$;
revoke all on function public.create_claim_link(uuid) from public, anon;
grant execute on function public.create_claim_link(uuid) to authenticated;

-- Anyone with the link: which company it is for, so the page can say so.
-- Returns nothing when the link is wrong, used or expired.
create or replace function public.claim_preview(code text)
returns table (name text, city text, products bigint)
language sql stable security definer set search_path = ''
as $$
  select c.name, c.city,
         (select count(*) from public.listings l where l.company_id = c.id and l.status = 'active')
  from public.company_claims cc
  join public.companies c on c.id = cc.company_id
  where cc.code_hash = encode(sha256(convert_to(claim_preview.code, 'UTF8')), 'hex')
    and cc.expires_at > now()
    and c.owner_id is null;
$$;
revoke all on function public.claim_preview(text) from public;
grant execute on function public.claim_preview(text) to anon, authenticated;

-- The signed-in person takes over the company. Returns its slug.
create or replace function public.claim_company(code text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  target public.companies%rowtype;
begin
  if me is null then
    raise exception 'Sign in first, then open the link again.';
  end if;

  select c.* into target
  from public.company_claims cc
  join public.companies c on c.id = cc.company_id
  where cc.code_hash = encode(sha256(convert_to(claim_company.code, 'UTF8')), 'hex')
    and cc.expires_at > now()
  for update of c;

  if not found or target.owner_id is not null then
    raise exception 'This link has expired or was already used. Ask Tradene for a new one.';
  end if;
  if exists (select 1 from public.companies where owner_id = me) then
    raise exception 'This account already has a company. Sign out and sign in with a different email or Google account to claim this one.';
  end if;

  update public.companies set owner_id = me where id = target.id;
  delete from public.company_claims where company_id = target.id;
  return target.slug;
end;
$$;
revoke all on function public.claim_company(text) from public, anon;
grant execute on function public.claim_company(text) to authenticated;

-- Staff can add photos and documents to products of companies they set up.
drop policy if exists listing_images_upload on storage.objects;
create policy listing_images_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'listing-images'
    and (public.owns_listing_file(name) or public.is_admin())
  );

drop policy if exists listing_files_upload on storage.objects;
create policy listing_files_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'listing-documents'
    and (public.owns_listing_file(name) or public.is_admin())
  );
