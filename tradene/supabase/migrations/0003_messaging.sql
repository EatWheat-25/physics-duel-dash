-- Tradene: messaging between a buyer and a seller company.
-- Run after 0002_accounts.sql.
--
-- There is one conversation per buyer and seller company. Each message can
-- point at the listing it is about, so a thread can cover several products.

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users (id) on delete cascade,
  seller_company_id uuid not null references public.companies (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  unique (buyer_id, seller_company_id)
);

create index conversations_seller_idx on public.conversations (seller_company_id);

create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  kind text not null default 'message'
    check (kind in ('message', 'sample_request', 'quote_request')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index messages_conversation_idx on public.messages (conversation_id, created_at);

-- True when the signed-in person is the buyer in the conversation or owns
-- the seller company.
create function public.is_conversation_member(target_conversation uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.conversations cv
    join public.companies c on c.id = cv.seller_company_id
    where cv.id = target_conversation
      and (cv.buyer_id = (select auth.uid()) or c.owner_id = (select auth.uid()))
  );
$$;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Only the two sides (and staff) can see a conversation. A buyer starts one;
-- you cannot start a conversation with your own company or a rejected one.
create policy conversations_select on public.conversations for select to authenticated
  using (
    buyer_id = (select auth.uid())
    or public.owns_company(seller_company_id)
    or public.is_admin()
  );
create policy conversations_insert on public.conversations for insert to authenticated
  with check (
    buyer_id = (select auth.uid())
    and not public.owns_company(seller_company_id)
    and exists (
      select 1 from public.companies c
      where c.id = seller_company_id and c.verification <> 'rejected'
    )
  );

-- Messages are readable by the two sides only. A message may reference a
-- listing only if the sender is allowed to see that listing, so restricted
-- products cannot be enquired about by unlicensed accounts.
create policy messages_select on public.messages for select to authenticated
  using (public.is_conversation_member(conversation_id) or public.is_admin());
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_conversation_member(conversation_id)
    and (listing_id is null or public.can_see_listing(listing_id))
  );

grant select, insert on public.conversations, public.messages to authenticated;

-- After each message: move the conversation to the top of the inbox, and
-- record enquiries about restricted chemicals in the audit log.
create function public.after_message_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.conversations
    set last_message_at = new.created_at
    where id = new.conversation_id;

  if new.listing_id is not null and exists (
    select 1
    from public.listings l
    join public.chemicals ch on ch.id = l.chemical_id
    where l.id = new.listing_id and ch.tier = 'restricted'
  ) then
    insert into public.restricted_access_log (user_id, listing_id, action)
    values (
      new.sender_id,
      new.listing_id,
      case when new.kind = 'sample_request' then 'sample_request' else 'message' end
    );
  end if;
  return new;
end;
$$;

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.after_message_insert();
