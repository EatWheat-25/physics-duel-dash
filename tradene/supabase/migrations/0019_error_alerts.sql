-- Error alerts: when a page breaks for someone, staff get an email.
-- Run after 0018_gravity_packing_moq.sql. Safe to run more than once.
--
-- The website reports errors here (from visitors' browsers and from the
-- server). Every 5 minutes the database checks for new ones and, at most
-- once every 30 minutes, emails a summary through Resend, using the same key
-- as the message alerts (0015). Errors are kept for 30 days.
--
-- The summary goes to info@tradene.pk. To send it somewhere else:
--   select vault.create_secret('you@tradene.pk', 'error_alerts_to');

create table if not exists public.app_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- How many times the same error was seen on the same page within an hour.
  repeats integer not null default 1,
  source text not null check (source in ('browser', 'server')),
  message text not null,
  path text,
  digest text,
  detail text,
  user_agent text,
  user_id uuid references auth.users (id) on delete set null,
  fingerprint text not null
);
create index if not exists app_errors_recent on public.app_errors (last_seen_at desc);
create index if not exists app_errors_fingerprint on public.app_errors (fingerprint, last_seen_at desc);

alter table public.app_errors enable row level security;
drop policy if exists app_errors_staff_read on public.app_errors;
create policy app_errors_staff_read on public.app_errors for select using (public.is_admin());

-- Called by the website. Anyone can report, so everything is trimmed and
-- repeats are counted, not stored again; past 300 new errors an hour the rest
-- are dropped so a flood cannot fill the database.
create or replace function public.log_error(
  source text,
  message text,
  path text default null,
  digest text default null,
  detail text default null,
  user_agent text default null
)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  clean_message text := left(coalesce(nullif(trim(log_error.message), ''), 'Unknown error'), 500);
  clean_path text := left(split_part(coalesce(log_error.path, ''), '?', 1), 200);
  print text;
begin
  if log_error.source not in ('browser', 'server') then
    return;
  end if;
  print := md5(log_error.source || '|' || clean_message || '|' || clean_path);

  update public.app_errors
  set repeats = repeats + 1, last_seen_at = now()
  where id = (
    select id from public.app_errors
    where fingerprint = print and last_seen_at > now() - interval '1 hour'
    order by last_seen_at desc limit 1
  );
  if found then
    return;
  end if;

  if (select count(*) from public.app_errors where created_at > now() - interval '1 hour') >= 300 then
    return;
  end if;

  insert into public.app_errors (source, message, path, digest, detail, user_agent, user_id, fingerprint)
  values (
    log_error.source, clean_message, nullif(clean_path, ''),
    left(log_error.digest, 100), left(log_error.detail, 2000), left(log_error.user_agent, 300),
    (select auth.uid()), print
  );
end;
$$;
revoke all on function public.log_error(text, text, text, text, text, text) from public;
grant execute on function public.log_error(text, text, text, text, text, text) to anon, authenticated;

-- When the last summary was sent.
create table if not exists public.error_alert_state (
  id boolean primary key default true check (id),
  last_sent_at timestamptz not null default '-infinity'
);
alter table public.error_alert_state enable row level security;
insert into public.error_alert_state (id) values (true) on conflict do nothing;

create or replace function public.send_error_alerts()
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  api_key text := public.alert_setting('resend_api_key');
  sender text := coalesce(public.alert_setting('alerts_from'), 'Tradene.pk <alerts@tradene.pk>');
  recipient text := coalesce(public.alert_setting('error_alerts_to'), 'info@tradene.pk');
  since timestamptz;
  total integer;
  pages integer;
  rows_html text;
begin
  delete from public.app_errors where last_seen_at < now() - interval '30 days';

  select last_sent_at into since from public.error_alert_state;
  if api_key is null or since > now() - interval '30 minutes' then
    return 0;
  end if;

  select coalesce(sum(repeats), 0), count(distinct path)
  into total, pages
  from public.app_errors where last_seen_at > since;
  if total = 0 then
    return 0;
  end if;

  select string_agg(
    '<tr>' ||
      '<td style="padding:8px;border-top:1px solid #eee;vertical-align:top;white-space:nowrap">' || times || '×</td>' ||
      '<td style="padding:8px;border-top:1px solid #eee;vertical-align:top">' ||
        '<strong>' || public.html_escape(message) || '</strong><br>' ||
        '<span style="color:#666">' || source || ' · ' || public.html_escape(coalesce(path, 'unknown page')) ||
        coalesce(' · ref ' || public.html_escape(digest), '') || '</span>' ||
      '</td>' ||
    '</tr>', '' order by times desc)
  into rows_html
  from (
    select message, source, path, max(digest) as digest, sum(repeats) as times
    from public.app_errors where last_seen_at > since
    group by message, source, path
    order by sum(repeats) desc
    limit 15
  ) top;

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || api_key, 'Content-Type', 'application/json'),
    body := jsonb_build_object(
      'from', sender,
      'to', jsonb_build_array(recipient),
      'subject', 'Tradene: ' || total || case when total = 1 then ' error' else ' errors' end ||
        ' on ' || pages || case when pages = 1 then ' page' else ' pages' end,
      'html',
        '<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;padding:24px;color:#111">' ||
          '<p style="font-size:20px;font-weight:bold;margin:0 0 16px">Errors on Tradene</p>' ||
          '<p style="margin:0 0 16px;color:#444">Since the last summary, people saw these errors. ' ||
            'Forward this email to your developer if any keep coming back.</p>' ||
          '<table style="border-collapse:collapse;width:100%;font-size:14px">' || rows_html || '</table>' ||
        '</div>'
    )
  );

  update public.error_alert_state set last_sent_at = now();
  return total;
end;
$$;
revoke all on function public.send_error_alerts() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'error-alerts') then
    perform cron.unschedule('error-alerts');
  end if;
  perform cron.schedule('error-alerts', '*/5 * * * *', 'select public.send_error_alerts()');
end;
$$;
