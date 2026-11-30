-- Fix: sending an offer on a demand failed with
--   invalid input value for enum public.review_status: "verified"
-- A company's verification is 'pending', 'approved' or 'rejected'; the offer
-- function compared it with 'verified', which is not one of them.
-- Run after 0015_email_alerts.sql. Safe to run more than once.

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
