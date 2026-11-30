-- Demands: a buyer posts what they want to buy, and sellers send offers.
-- Run after 0013_message_names_unread.sql. Safe to run more than once.
--
-- A demand belongs to the person who posted it. Everyone can see open
-- demands on the board, but the price and budget only when the buyer chose
-- to show them. A seller answers with an offer: a price, what they can
-- supply, photos and their company's details. The offer arrives in the
-- buyer's Messages, and from there the two of them keep talking.

-- 1. Demands -----------------------------------------------------------------

create table if not exists public.demands (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  details text check (char_length(details) <= 2000),
  quantity numeric check (quantity > 0),
  unit text not null default 'kg' check (unit in ('kg', 'MT', 'litre')),
  -- Rupees per unit, and the total the buyer means to spend.
  target_price numeric check (target_price > 0),
  budget numeric check (budget > 0),
  -- When false, the price and budget are hidden from everyone but the buyer.
  show_price boolean not null default true,
  city text check (char_length(city) <= 60),
  needed_by date,
  repeat text not null default 'once' check (repeat in ('once', 'monthly')),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);

create index if not exists demands_open_idx on public.demands (created_at desc)
  where status = 'open';
create index if not exists demands_owner_idx on public.demands (owner_id);

alter table public.demands enable row level security;

-- The buyer manages their own demands; staff can see and remove any.
drop policy if exists demands_select on public.demands;
create policy demands_select on public.demands for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());
drop policy if exists demands_insert on public.demands;
create policy demands_insert on public.demands for insert to authenticated
  with check (owner_id = (select auth.uid()));
drop policy if exists demands_update on public.demands;
create policy demands_update on public.demands for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin())
  with check (owner_id = (select auth.uid()) or public.is_admin());
drop policy if exists demands_delete on public.demands;
create policy demands_delete on public.demands for delete to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin());

grant select, insert, update, delete on public.demands to authenticated;

-- 2. Offers in messages ----------------------------------------------------------

alter table public.messages
  add column if not exists demand_id uuid references public.demands (id) on delete set null;
-- What the seller offered, kept as it was when sent: price, quantity, sample,
-- photos, and a copy of the company's details for the card in Messages.
alter table public.messages add column if not exists offer jsonb;

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('message', 'sample_request', 'quote_request', 'offer'));

create index if not exists messages_demand_idx on public.messages (demand_id)
  where demand_id is not null;

-- Offers can only be sent through send_demand_offer below, so ordinary
-- messages cannot pretend to be one.
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_conversation_member(conversation_id)
    and (listing_id is null or public.can_see_listing(listing_id))
    and kind <> 'offer'
    and offer is null
    and demand_id is null
  );

-- 3. The public board ----------------------------------------------------------
-- Open demands for everyone, with the price and budget blanked out where the
-- buyer chose to hide them. The buyer appears as their company if they have
-- one; otherwise only their city is shown.

drop view if exists public.demand_board;
create view public.demand_board with (security_barrier = true) as
select
  d.id,
  d.title,
  d.details,
  d.quantity,
  d.unit,
  case when d.show_price then d.target_price end as target_price,
  case when d.show_price then d.budget end as budget,
  d.show_price,
  d.city,
  d.needed_by,
  d.repeat,
  d.created_at,
  d.expires_at,
  bc.name as buyer_company,
  bc.slug as buyer_slug,
  bc.logo as buyer_logo,
  (select count(distinct m.conversation_id)::integer
     from public.messages m
     where m.demand_id = d.id and m.kind = 'offer') as offers
from public.demands d
left join lateral (
  select c.name, c.slug, c.logo
  from public.companies c
  where c.owner_id = d.owner_id and c.verification <> 'rejected'
  order by c.created_at
  limit 1
) bc on true
where d.status = 'open' and d.expires_at > now();

grant select on public.demand_board to anon, authenticated;

-- 4. Offer photos ------------------------------------------------------------------
-- Stored as <company id>/<file>. The bucket is public so photos show in
-- Messages without signing each address; file names are random.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'offer-images', 'offer-images', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- owns_company_file (from 0010_company_logos.sql) checks the folder is a
-- company the signed-in person owns.
drop policy if exists offer_images_upload on storage.objects;
create policy offer_images_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'offer-images' and public.owns_company_file(name));

drop policy if exists offer_images_delete on storage.objects;
create policy offer_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'offer-images' and (public.owns_company_file(name) or public.is_admin()));

-- 5. Sending an offer ------------------------------------------------------------------
-- A seller company answers a demand. Opens (or reuses) the conversation
-- between the buyer and the company, adds the offer to it, and returns the
-- conversation, so the seller can carry on in Messages.

create or replace function public.send_demand_offer(
  target_demand uuid,
  from_company uuid,
  note text,
  offer_price numeric,
  offer_unit text,
  offer_quantity numeric,
  sample_available boolean,
  photos text[]
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  wanted public.demands;
  seller public.companies;
  conversation uuid;
  body text;
begin
  if me is null then
    raise exception 'Sign in to send an offer.';
  end if;

  select * into wanted from public.demands where id = target_demand;
  if not found or wanted.status <> 'open' or wanted.expires_at <= now() then
    raise exception 'This demand is no longer open.';
  end if;
  if wanted.owner_id = me then
    raise exception 'You cannot send an offer on your own demand.';
  end if;

  select * into seller from public.companies where id = from_company;
  if not found or seller.owner_id is distinct from me then
    raise exception 'You can only send offers from your own company.';
  end if;
  if seller.verification = 'rejected' then
    raise exception 'This company cannot send offers.';
  end if;

  if offer_price is not null and offer_price <= 0 then
    raise exception 'The price must be more than zero.';
  end if;
  if offer_quantity is not null and offer_quantity <= 0 then
    raise exception 'The quantity must be more than zero.';
  end if;
  if offer_unit is null or offer_unit not in ('kg', 'MT', 'litre') then
    offer_unit := wanted.unit;
  end if;
  photos := coalesce(photos, '{}');
  if cardinality(photos) > 4 then
    raise exception 'You can send up to 4 photos.';
  end if;
  if exists (select 1 from unnest(photos) p where split_part(p, '/', 1) <> from_company::text) then
    raise exception 'Those photos do not belong to your company.';
  end if;

  body := coalesce(nullif(trim(note), ''), 'Offer for ' || wanted.title);
  if char_length(body) > 4000 then
    raise exception 'The message is too long.';
  end if;

  insert into public.conversations (buyer_id, seller_company_id)
  values (wanted.owner_id, from_company)
  on conflict (buyer_id, seller_company_id)
    do update set last_message_at = public.conversations.last_message_at
  returning id into conversation;

  insert into public.messages (conversation_id, sender_id, kind, body, demand_id, offer)
  values (
    conversation, me, 'offer', body, wanted.id,
    jsonb_build_object(
      'demand_title', wanted.title,
      'price', offer_price,
      'unit', offer_unit,
      'quantity', offer_quantity,
      'sample', coalesce(sample_available, false),
      'photos', to_jsonb(photos),
      'company', jsonb_build_object(
        'name', seller.name,
        'slug', seller.slug,
        'logo', seller.logo,
        'city', seller.city,
        'verified', seller.verification = 'approved',
        'whatsapp', seller.whatsapp
      )
    )
  );

  return conversation;
end;
$$;

revoke all on function public.send_demand_offer(uuid, uuid, text, numeric, text, numeric, boolean, text[])
  from public, anon;
grant execute on function public.send_demand_offer(uuid, uuid, text, numeric, text, numeric, boolean, text[])
  to authenticated;

-- 6. Offers on my demands ------------------------------------------------------------
-- For the buyer's list of demands: how many companies have sent offers.

create or replace function public.my_demand_offer_counts()
returns table (demand_id uuid, offers integer)
language sql stable security definer set search_path = ''
as $$
  select m.demand_id, count(distinct m.conversation_id)::integer
  from public.messages m
  join public.demands d on d.id = m.demand_id
  where d.owner_id = (select auth.uid()) and m.kind = 'offer'
  group by m.demand_id;
$$;

revoke all on function public.my_demand_offer_counts() from public, anon;
grant execute on function public.my_demand_offer_counts() to authenticated;
