-- Email alerts for new messages and offers.
-- Run after 0014_demands.sql. Safe to run more than once.
--
-- Every minute the database looks for messages nobody has read yet and emails
-- the person they were sent to, through Resend (resend.com):
--   * only messages at least 2 minutes old, so someone chatting live with the
--     page open is not emailed;
--   * at most one email per conversation every 15 minutes, however many
--     messages arrive, so nobody is flooded;
--   * never for messages older than 2 days (nothing piles up from the past);
--   * not to people who turned alerts off in Settings.
-- Offers on demands arrive as messages, so they are covered too, with their
-- own subject line.
--
-- Nothing is sent until the Resend key is stored (step 1 at the bottom).

-- 1. Tools the database needs: pg_net sends web requests, pg_cron runs the
--    check every minute. Both come with Supabase.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- 2. Each person can turn email alerts off in Settings.
alter table public.profiles add column if not exists email_alerts boolean not null default true;

-- 3. When each person was last emailed about each conversation.
create table if not exists public.message_alerts (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  last_sent_at timestamptz not null,
  primary key (conversation_id, recipient_id)
);
-- Only the database itself reads or writes this; nobody can through the site.
alter table public.message_alerts enable row level security;

-- 4. Text from a message, made safe to put inside an email.
create or replace function public.html_escape(value text)
returns text
language sql immutable set search_path = ''
as $$
  select replace(replace(replace(replace(coalesce(value, ''),
    '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
$$;

-- 5. A secret stored in Supabase Vault, or null if it is not set.
create or replace function public.alert_setting(setting text)
returns text
language sql stable security definer set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = setting limit 1;
$$;

-- 6. Find unread messages and send the emails.
create or replace function public.send_message_alerts()
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  api_key text := public.alert_setting('resend_api_key');
  sender text := coalesce(public.alert_setting('alerts_from'), 'Tradene.pk <alerts@tradene.pk>');
  site text := rtrim(coalesce(public.alert_setting('site_url'), 'https://tradene.pk'), '/');
  item record;
  subject text;
  heading text;
  link text;
  html text;
  sent integer := 0;
begin
  if api_key is null then
    return 0;
  end if;

  for item in
    with sides as (
      -- The buyer hears from the seller...
      select cv.id as conversation_id, cv.buyer_id as recipient_id,
             cv.buyer_last_read_at as read_at, c.name as other_name, false as recipient_is_seller
      from public.conversations cv
      join public.companies c on c.id = cv.seller_company_id
      union all
      -- ...and the seller hears from the buyer.
      select cv.id, c.owner_id, cv.seller_last_read_at,
             coalesce(bc.name, nullif(p.full_name, ''), 'A buyer'), true
      from public.conversations cv
      join public.companies c on c.id = cv.seller_company_id
      left join public.profiles p on p.id = cv.buyer_id
      left join lateral (
        select name from public.companies where owner_id = cv.buyer_id order by created_at limit 1
      ) bc on true
      where c.owner_id is not null
    )
    select s.conversation_id, s.recipient_id, s.other_name, s.recipient_is_seller,
           u.email,
           count(*) as unread,
           (array_agg(m.body order by m.created_at desc))[1] as last_body,
           (array_agg(m.kind order by m.created_at desc))[1] as last_kind,
           (array_agg(m.offer ->> 'demand_title' order by m.created_at desc))[1] as demand_title
    from sides s
    join auth.users u on u.id = s.recipient_id
    left join public.profiles pr on pr.id = s.recipient_id
    left join public.message_alerts a
      on a.conversation_id = s.conversation_id and a.recipient_id = s.recipient_id
    join public.messages m
      on m.conversation_id = s.conversation_id
     and m.sender_id <> s.recipient_id
     and m.created_at > coalesce(s.read_at, '-infinity'::timestamptz)
     and m.created_at > coalesce(a.last_sent_at, '-infinity'::timestamptz)
     and m.created_at < now() - interval '2 minutes'
     and m.created_at > now() - interval '2 days'
    where u.email is not null
      and coalesce(pr.email_alerts, true)
      and (a.last_sent_at is null or a.last_sent_at < now() - interval '15 minutes')
    group by s.conversation_id, s.recipient_id, s.other_name, s.recipient_is_seller, u.email
    limit 50
  loop
    link := site || '/messages?c=' || item.conversation_id;

    if item.last_kind = 'offer' then
      subject := 'New offer from ' || item.other_name ||
        coalesce(' for "' || item.demand_title || '"', '');
      heading := public.html_escape(item.other_name) || ' sent you an offer' ||
        coalesce(' for <strong>' || public.html_escape(item.demand_title) || '</strong>', '');
    else
      subject := 'New message from ' || item.other_name || ' on Tradene';
      heading := public.html_escape(item.other_name) || case when item.unread > 1
        then ' sent you ' || item.unread || ' messages'
        else ' sent you a message' end;
    end if;

    html :=
      '<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111">' ||
        '<p style="font-size:20px;font-weight:bold;margin:0 0 4px">Tradene</p>' ||
        '<p style="font-size:12px;color:#1d4f9c;margin:0 0 24px">from Friends Chemicals</p>' ||
        '<p style="font-size:17px;margin:0 0 12px">' || heading || '</p>' ||
        '<div style="border-left:3px solid #ddd;padding:8px 14px;color:#444;white-space:pre-line;margin:0 0 24px">' ||
          public.html_escape(left(item.last_body, 300)) ||
          case when length(item.last_body) > 300 then '…' else '' end ||
        '</div>' ||
        '<a href="' || link || '" style="display:inline-block;background:#111;color:#fff;text-decoration:none;' ||
          'padding:12px 22px;border-radius:999px;font-weight:bold">' ||
          case when item.last_kind = 'offer' then 'See the offer' else 'Reply' end ||
        '</a>' ||
        '<p style="font-size:12px;color:#888;margin:32px 0 0">' ||
          'You get this email because someone wrote to you on Tradene. ' ||
          '<a href="' || site || '/settings" style="color:#888">Turn off email alerts</a>' ||
        '</p>' ||
      '</div>';

    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || api_key,
        'Content-Type', 'application/json'
      ),
      body := jsonb_build_object(
        'from', sender,
        'to', jsonb_build_array(item.email),
        'subject', subject,
        'html', html
      )
    );

    insert into public.message_alerts (conversation_id, recipient_id, last_sent_at)
    values (item.conversation_id, item.recipient_id, now())
    on conflict (conversation_id, recipient_id) do update set last_sent_at = excluded.last_sent_at;

    sent := sent + 1;
  end loop;

  return sent;
end;
$$;

-- Only the scheduled job may run these; not the website or its visitors.
revoke all on function public.send_message_alerts() from public, anon, authenticated;
revoke all on function public.alert_setting(text) from public, anon, authenticated;

-- 7. Run the check every minute.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'message-alerts') then
    perform cron.unschedule('message-alerts');
  end if;
  perform cron.schedule('message-alerts', '* * * * *', 'select public.send_message_alerts()');
end;
$$;

-- ---------------------------------------------------------------------------
-- After running this file, store the settings once (SQL editor, one at a time):
--
-- 1. The Resend API key (required; nothing is sent without it):
--      select vault.create_secret('re_...your key...', 'resend_api_key');
--
-- Emails are sent from alerts@tradene.pk and link to https://tradene.pk.
-- tradene.pk must be verified in Resend first. To use other values:
--      select vault.create_secret('Tradene.pk <alerts@tradene.pk>', 'alerts_from');
--      select vault.create_secret('https://tradene.pk', 'site_url');
--
-- To change one later: select vault.update_secret(
--   (select id from vault.secrets where name = 'site_url'), 'https://...');
-- ---------------------------------------------------------------------------
