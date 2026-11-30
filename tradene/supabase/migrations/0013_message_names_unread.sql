-- Names in conversations, unread counts and live message delivery.
-- Run after 0012_company_whatsapp.sql. Safe to run more than once.

-- 1. People's names. Google and Facebook send a name when someone signs in;
--    keep it on the profile so a seller sees who wrote to them.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, phone, email, full_name)
  values (
    new.id, new.phone, new.email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), '')
  );
  return new;
end;
$$;

-- People who signed up before this.
update public.profiles p
  set full_name = nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')), '')
  from auth.users u
  where u.id = p.id and p.full_name is null;

-- 2. When each side last read a conversation.
alter table public.conversations add column if not exists buyer_last_read_at timestamptz;
alter table public.conversations add column if not exists seller_last_read_at timestamptz;

-- 3. The signed-in person's conversations, each with the other side's name,
--    the last message and how many messages they have not read.
--    The buyer's name: their company if they have one, else their name, else
--    the first part of their email.
drop function if exists public.my_conversations();
create function public.my_conversations()
returns table (
  id uuid,
  other_name text,
  other_role text,
  other_slug text,
  last_message_at timestamptz,
  last_body text,
  unread integer
)
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select cv.id, cv.buyer_id, cv.last_message_at,
           c.owner_id = (select auth.uid()) as seller_side,
           c.name as company_name, c.slug as company_slug,
           case when c.owner_id = (select auth.uid())
                then cv.seller_last_read_at else cv.buyer_last_read_at end as read_at
    from public.conversations cv
    join public.companies c on c.id = cv.seller_company_id
    where cv.buyer_id = (select auth.uid()) or c.owner_id = (select auth.uid())
  )
  select
    m.id,
    case when m.seller_side
      then coalesce(bc.name, nullif(p.full_name, ''), split_part(u.email, '@', 1), 'Buyer')
      else m.company_name end,
    case when m.seller_side then 'Buyer' else 'Seller' end,
    case when m.seller_side then bc.slug else m.company_slug end,
    m.last_message_at,
    (select x.body from public.messages x
      where x.conversation_id = m.id order by x.created_at desc limit 1),
    (select count(*)::integer from public.messages x
      where x.conversation_id = m.id
        and x.sender_id <> (select auth.uid())
        and x.created_at > coalesce(m.read_at, '-infinity'::timestamptz))
  from mine m
  left join public.profiles p on p.id = m.buyer_id
  left join auth.users u on u.id = m.buyer_id
  left join lateral (
    select name, slug from public.companies
    where owner_id = m.buyer_id order by created_at limit 1
  ) bc on true
  order by m.last_message_at desc;
$$;

-- Total unread messages, for the red number on the Messages icon.
create or replace function public.unread_message_count()
returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(unread), 0)::integer from public.my_conversations();
$$;

-- Marks a conversation as read by whichever side the signed-in person is on.
create or replace function public.mark_conversation_read(target uuid)
returns void
language sql volatile security definer set search_path = ''
as $$
  update public.conversations set buyer_last_read_at = now()
    where id = target and buyer_id = (select auth.uid());
  update public.conversations set seller_last_read_at = now()
    where id = target and public.owns_company(seller_company_id);
$$;

revoke all on function public.my_conversations() from public, anon;
revoke all on function public.unread_message_count() from public, anon;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.my_conversations() to authenticated;
grant execute on function public.unread_message_count() to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- 4. Live delivery: new messages are pushed to the two people in the
--    conversation (the existing read rules still decide who receives them).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
