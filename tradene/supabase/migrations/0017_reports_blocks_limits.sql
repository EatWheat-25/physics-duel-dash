-- Reports, blocking and spam limits.
-- Run after 0016_fix_demand_offers.sql. Safe to run more than once.
--
-- 1. Anyone signed in can report a product, a company, a demand or a chat.
--    Staff see the reports in the admin panel and can hide what was reported.
-- 2. Either side of a chat can block it. Nobody can send messages or offers
--    in a blocked chat until the person who blocked it unblocks it.
-- 3. Limits on how fast one account can message, post and report, so a bot
--    or a spammer cannot flood the site. Staff are never limited.

-- 1. Reports -------------------------------------------------------------------

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('listing', 'company', 'demand', 'conversation')),
  target_id uuid not null,
  reason text not null check (reason in ('scam', 'fake', 'spam', 'wrong_info', 'abuse', 'other')),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz
);

create index if not exists reports_open_idx on public.reports (created_at desc) where status = 'open';
create index if not exists reports_target_idx on public.reports (target_type, target_id);
-- One open report per person per thing; reporting again updates it.
create unique index if not exists reports_one_open_idx
  on public.reports (reporter_id, target_type, target_id) where status = 'open';

alter table public.reports enable row level security;

drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_admin());
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and status = 'open'
    and resolved_by is null
    -- A chat can only be reported by someone in it.
    and (target_type <> 'conversation' or public.is_conversation_member(target_id))
  );
drop policy if exists reports_update on public.reports;
create policy reports_update on public.reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, update on public.reports to authenticated;

-- Report something. Reporting the same thing again while the first report is
-- still open just updates the reason, so nobody can stack reports.
create or replace function public.report(
  target_type text,
  target_id uuid,
  reason text,
  details text default null
)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in to report.';
  end if;
  if target_type = 'conversation'
     and not public.is_conversation_member(target_id) then
    raise exception 'You can only report a chat you are in.';
  end if;
  insert into public.reports as r (reporter_id, target_type, target_id, reason, details)
  values (me, target_type, target_id, reason, nullif(trim(details), ''))
  on conflict (reporter_id, target_type, target_id) where status = 'open'
    do update set reason = excluded.reason, details = excluded.details, created_at = now();
end;
$$;

revoke all on function public.report(text, uuid, text, text) from public, anon;
grant execute on function public.report(text, uuid, text, text) to authenticated;

-- The admin list: each report with plain names and links for what was
-- reported, who reported it, and who it is about.
drop function if exists public.admin_reports(boolean);
create function public.admin_reports(only_open boolean default true)
returns table (
  id uuid,
  target_type text,
  target_id uuid,
  reason text,
  details text,
  status text,
  created_at timestamptz,
  reporter_id uuid,
  reporter_email text,
  target_label text,
  target_link text,
  target_hidden boolean,
  about_company_id uuid,
  about_company text,
  about_email text,
  same_target_reports integer
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Staff only.';
  end if;
  return query
  select
    r.id, r.target_type, r.target_id, r.reason, r.details, r.status, r.created_at,
    r.reporter_id, rp.email,
    coalesce(l.title, c.name, d.title, 'Chat with ' || coalesce(other_co.name, other_profile.full_name, other_profile.email, 'someone'), '(deleted)'),
    case r.target_type
      when 'listing' then '/listing/' || l.slug
      when 'company' then '/company/' || c.slug
      when 'demand' then '/demands/' || d.id
    end,
    case r.target_type
      when 'listing' then l.status = 'removed'
      when 'company' then c.verification = 'rejected'
      when 'demand' then d.status = 'closed'
      when 'conversation' then other_co.verification = 'rejected'
    end,
    about.id, about.name, about_profile.email,
    (select count(*)::integer from public.reports x
      where x.target_type = r.target_type and x.target_id = r.target_id and x.status = 'open')
  from public.reports r
  left join public.profiles rp on rp.id = r.reporter_id
  left join public.listings l on r.target_type = 'listing' and l.id = r.target_id
  left join public.companies c on r.target_type = 'company' and c.id = r.target_id
  left join public.demands d on r.target_type = 'demand' and d.id = r.target_id
  left join public.conversations cv on r.target_type = 'conversation' and cv.id = r.target_id
  left join public.companies seller_co on seller_co.id = cv.seller_company_id
  -- In a chat, the person reported is the other side from the reporter.
  left join lateral (
    select case when cv.buyer_id = r.reporter_id then seller_co.owner_id else cv.buyer_id end as user_id
  ) other on cv.id is not null
  left join public.profiles other_profile on other_profile.id = other.user_id
  left join lateral (
    select co.* from public.companies co
    where (cv.buyer_id = r.reporter_id and co.id = cv.seller_company_id)
       or (cv.buyer_id <> r.reporter_id and co.owner_id = cv.buyer_id)
    order by co.created_at limit 1
  ) other_co on cv.id is not null
  -- The company the report is about, if there is one.
  left join lateral (
    select co.id, co.name, co.owner_id from public.companies co
    where co.id = coalesce(l.company_id, c.id, other_co.id)
       or (d.id is not null and co.owner_id = d.owner_id)
    order by co.created_at limit 1
  ) about on true
  left join public.profiles about_profile
    on about_profile.id = coalesce(about.owner_id, d.owner_id, other.user_id)
  where not only_open or r.status = 'open'
  order by r.created_at desc
  limit 300;
end;
$$;

revoke all on function public.admin_reports(boolean) from public, anon;
grant execute on function public.admin_reports(boolean) to authenticated;

-- 2. Blocking a chat ------------------------------------------------------------

create table if not exists public.conversation_blocks (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  blocker_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (conversation_id, blocker_id)
);

alter table public.conversation_blocks enable row level security;

-- Both sides can see that a chat is blocked (so the box to write in can say
-- so); only the person who blocked it can unblock it.
drop policy if exists conversation_blocks_select on public.conversation_blocks;
create policy conversation_blocks_select on public.conversation_blocks for select to authenticated
  using (public.is_conversation_member(conversation_id) or public.is_admin());
drop policy if exists conversation_blocks_insert on public.conversation_blocks;
create policy conversation_blocks_insert on public.conversation_blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()) and public.is_conversation_member(conversation_id));
drop policy if exists conversation_blocks_delete on public.conversation_blocks;
create policy conversation_blocks_delete on public.conversation_blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

grant select, insert, delete on public.conversation_blocks to authenticated;

create or replace function public.is_conversation_blocked(target_conversation uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.conversation_blocks where conversation_id = target_conversation);
$$;

revoke all on function public.is_conversation_blocked(uuid) from public, anon;
grant execute on function public.is_conversation_blocked(uuid) to authenticated;

-- 3. Stopping messages in blocked chats, and spam limits -------------------------
-- These run on every new message, including offers sent through
-- send_demand_offer, so there is no way around them.

create or replace function public.check_rate(
  what text, recent integer, per_minute integer, today integer, per_day integer
)
returns void
language plpgsql volatile set search_path = ''
as $$
begin
  if recent >= per_minute then
    raise exception 'Too many % in a short time. Wait a minute and try again.', what
      using errcode = 'P0001';
  end if;
  if today >= per_day then
    raise exception 'You have reached today''s limit for %. Try again tomorrow, or contact Tradene if you need more.', what
      using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.limit_messages()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  recent integer;
  today integer;
begin
  if public.is_conversation_blocked(new.conversation_id) then
    raise exception 'This chat is blocked, so no new messages can be sent.' using errcode = 'P0001';
  end if;
  if me is null or public.is_admin() then
    return new;
  end if;
  select count(*) filter (where created_at > now() - interval '1 minute'),
         count(*)
    into recent, today
    from public.messages
    where sender_id = me and created_at > now() - interval '1 day';
  perform public.check_rate('messages', recent, 15, today, 300);
  if new.kind = 'offer' then
    select count(*) filter (where created_at > now() - interval '1 minute'), count(*)
      into recent, today
      from public.messages
      where sender_id = me and kind = 'offer' and created_at > now() - interval '1 day';
    perform public.check_rate('offers', recent, 5, today, 40);
  end if;
  return new;
end;
$$;

drop trigger if exists limit_messages on public.messages;
create trigger limit_messages before insert on public.messages
  for each row execute function public.limit_messages();

-- New chats: a buyer starting conversations with many companies at once.
create or replace function public.limit_conversations()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  recent integer;
  today integer;
begin
  if me is null or public.is_admin() then
    return new;
  end if;
  select count(*) filter (where created_at > now() - interval '1 minute'), count(*)
    into recent, today
    from public.conversations
    where buyer_id = me and created_at > now() - interval '1 day';
  perform public.check_rate('new chats', recent, 8, today, 60);
  return new;
end;
$$;

drop trigger if exists limit_conversations on public.conversations;
create trigger limit_conversations before insert on public.conversations
  for each row execute function public.limit_conversations();

-- Products, demands and reports.
create or replace function public.limit_posts()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  recent integer;
  today integer;
begin
  if me is null or public.is_admin() then
    return new;
  end if;
  if tg_table_name = 'listings' then
    select count(*) filter (where l.created_at > now() - interval '1 minute'), count(*)
      into recent, today
      from public.listings l join public.companies c on c.id = l.company_id
      where c.owner_id = me and l.created_at > now() - interval '1 day';
    perform public.check_rate('products', recent, 10, today, 50);
  elsif tg_table_name = 'demands' then
    select count(*) filter (where created_at > now() - interval '1 minute'), count(*)
      into recent, today
      from public.demands
      where owner_id = me and created_at > now() - interval '1 day';
    perform public.check_rate('demands', recent, 3, today, 10);
  elsif tg_table_name = 'reports' then
    select count(*) filter (where created_at > now() - interval '1 minute'), count(*)
      into recent, today
      from public.reports
      where reporter_id = me and created_at > now() - interval '1 day';
    perform public.check_rate('reports', recent, 5, today, 20);
  end if;
  return new;
end;
$$;

drop trigger if exists limit_listings on public.listings;
create trigger limit_listings before insert on public.listings
  for each row execute function public.limit_posts();
drop trigger if exists limit_demands on public.demands;
create trigger limit_demands before insert on public.demands
  for each row execute function public.limit_posts();
drop trigger if exists limit_reports on public.reports;
create trigger limit_reports before insert on public.reports
  for each row execute function public.limit_posts();

revoke all on function public.limit_messages() from public, anon, authenticated;
revoke all on function public.limit_conversations() from public, anon, authenticated;
revoke all on function public.limit_posts() from public, anon, authenticated;
revoke all on function public.check_rate(text, integer, integer, integer, integer) from public, anon, authenticated;
