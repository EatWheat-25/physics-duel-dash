-- 20261130000000_matchmaking_step0_v1.sql
--
-- Matchmaking fixes (step 0 of the multiplayer rework). Depends on 20261123000006.
--
--   1. matchmake_simple_v1 used status names that can't exist ('active', 'results');
--      matches_status_check only allows pending | in_progress | finished | abandoned.
--      So "is this player already in a match?" never saw running matches. Fixed.
--   2. matchmake_simple_v1 no longer deletes other people's stale matches on every call
--      (a table-wide delete while holding the subject+level lock). The reaper owns that.
--   3. Join time limit: a 'pending' match where one player connected and the other never
--      did within 30 s is abandoned, so the player who showed up isn't left waiting.
--      Both never connecting within 60 s -> abandoned too.
--   4. leave_queue_v1(): cancelling a search also abandons a match that was created for
--      you at that moment but that you never joined (the cancel race), instead of
--      leaving your opponent alone in it.
--   5. Reaper runs every 15 s instead of every minute, so time limits are actually tight.

begin;

-- 1 + 2. Matchmaker ---------------------------------------------------------------
create or replace function public.matchmake_simple_v1(
  p_player_id uuid,
  p_subject text,
  p_level text,
  p_force_new boolean default false,
  p_bot_only boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_match public.matches%rowtype;
  v_user_queue public.matchmaking_queue%rowtype;
  v_opponent public.matchmaking_queue%rowtype;
  v_player1 uuid;
  v_player2 uuid;
  v_cutoff timestamptz := now() - interval '90 seconds';
  v_bot_id uuid := '8f7f6c2a-1f4d-4f0b-9b7d-1a2b3c4d5e6f';
  v_wait_seconds int := 0;
begin
  -- Serialize by subject+level to avoid double-match races.
  perform pg_advisory_xact_lock(hashtext(coalesce(p_subject, '') || ':' || coalesce(p_level, '')));

  -- Drop stale queue rows (players who stopped polling).
  delete from public.matchmaking_queue
  where last_seen_at < v_cutoff;

  -- Clean up any stale solo pending match for this user.
  delete from public.matches
  where status = 'pending'
    and (
      (player1_id = p_player_id and player2_id is null)
      or (player2_id = p_player_id and player1_id is null)
    );

  -- Already in an open match? Send the player back to it (reconnect after refresh).
  if not coalesce(p_force_new, false) then
    select *
    into v_match
    from public.matches
    where (player1_id = p_player_id or player2_id = p_player_id)
      and status in ('pending', 'in_progress')
      and player1_id is not null
      and player2_id is not null
    order by created_at desc
    limit 1;

    if found then
      delete from public.matchmaking_queue where player_id = p_player_id;
      return jsonb_build_object(
        'matched', true,
        'match', to_jsonb(v_match),
        'match_id', v_match.id,
        'reused', true
      );
    end if;
  end if;

  if coalesce(p_bot_only, false) then
    delete from public.matchmaking_queue
    where player_id = p_player_id;

    insert into public.matches (
      player1_id, player2_id, subject, mode, status,
      target_rounds_to_win, max_rounds, target_points,
      bot_behavior, bot_min_accuracy_pct
    ) values (
      p_player_id, v_bot_id, p_subject, p_level, 'pending',
      3, 3, 5,
      'idle', 70
    )
    returning * into v_match;

    return jsonb_build_object('matched', true, 'match', to_jsonb(v_match), 'match_id', v_match.id);
  end if;

  -- Ensure user is queued (preserve original created_at if already waiting).
  insert into public.matchmaking_queue (
    player_id, status, subject, level, created_at, last_seen_at
  ) values (
    p_player_id, 'waiting', p_subject, p_level, now(), now()
  )
  on conflict (player_id) do update
  set status = 'waiting',
      subject = excluded.subject,
      level = excluded.level,
      last_seen_at = now()
  returning * into v_user_queue;

  -- Earliest compatible opponent who is still waiting, fresh, and not already in a match.
  select *
  into v_opponent
  from public.matchmaking_queue q
  where q.status = 'waiting'
    and q.subject = p_subject
    and q.level = p_level
    and q.player_id <> p_player_id
    and q.last_seen_at >= v_cutoff
    and not exists (
      select 1
      from public.matches m
      where (m.player1_id = q.player_id or m.player2_id = q.player_id)
        and m.status in ('pending', 'in_progress')
    )
  order by q.created_at asc
  for update skip locked
  limit 1;

  if not found then
    -- Bot fallback: only after 60 seconds in queue.
    v_wait_seconds := floor(extract(epoch from (now() - v_user_queue.created_at)));
    if v_wait_seconds >= 60 then
      insert into public.matches (
        player1_id, player2_id, subject, mode, status,
        target_rounds_to_win, max_rounds, target_points
      ) values (
        p_player_id, v_bot_id, p_subject, p_level, 'pending',
        3, 3, 5
      )
      returning * into v_match;

      delete from public.matchmaking_queue where player_id = p_player_id;

      return jsonb_build_object('matched', true, 'match', to_jsonb(v_match), 'match_id', v_match.id);
    end if;

    return jsonb_build_object(
      'matched', false,
      'queued', true,
      'queued_at', v_user_queue.created_at,
      'server_now', now()
    );
  end if;

  -- Stable ordering: earlier queue time is player1.
  if v_user_queue.created_at <= v_opponent.created_at then
    v_player1 := p_player_id;
    v_player2 := v_opponent.player_id;
  else
    v_player1 := v_opponent.player_id;
    v_player2 := p_player_id;
  end if;

  insert into public.matches (
    player1_id, player2_id, subject, mode, status,
    target_rounds_to_win, max_rounds, target_points
  ) values (
    v_player1, v_player2, p_subject, p_level, 'pending',
    3, 3, 5
  )
  returning * into v_match;

  delete from public.matchmaking_queue
  where player_id in (p_player_id, v_opponent.player_id);

  return jsonb_build_object('matched', true, 'match', to_jsonb(v_match), 'match_id', v_match.id);
end;
$$;

revoke all on function public.matchmake_simple_v1(uuid, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.matchmake_simple_v1(uuid, text, text, boolean, boolean) to service_role;

-- 3 + 5. Reaper with a join time limit -------------------------------------------
create or replace function public.reap_stale_matches_v1()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bot_id constant uuid := '8f7f6c2a-1f4d-4f0b-9b7d-1a2b3c4d5e6f';
  v_grace constant interval := interval '90 seconds';
  v_join_limit constant interval := interval '30 seconds';
  v_now timestamptz := now();
  m record;
  v_p1_joined boolean;
  v_p2_joined boolean;
  v_p1_present boolean;
  v_p2_present boolean;
  v_p1_gone boolean;
  v_p2_gone boolean;
  v_forfeits int := 0;
  v_abandoned int := 0;
begin
  for m in
    select id, status, player1_id, player2_id, created_at, started_at,
           player1_connected_at, player2_connected_at,
           player1_disconnected_at, player2_disconnected_at
    from public.matches
    where status in ('pending', 'in_progress')
    order by created_at
    limit 500
  loop
    -- Hard caps: never-started lobbies and anything open far longer than a full match.
    if (m.status = 'pending' and m.created_at < v_now - interval '5 minutes')
       or m.created_at < v_now - interval '45 minutes' then
      update public.matches set status = 'abandoned', completed_at = v_now
      where id = m.id and status in ('pending', 'in_progress');
      v_abandoned := v_abandoned + 1;
      continue;
    end if;

    if m.status = 'pending' then
      -- "Joined" = has ever opened the game socket for this match.
      v_p1_joined := m.player1_id = v_bot_id
        or m.player1_connected_at is not null or m.player1_disconnected_at is not null;
      v_p2_joined := m.player2_id = v_bot_id
        or m.player2_connected_at is not null or m.player2_disconnected_at is not null;

      if (v_p1_joined <> v_p2_joined and m.created_at < v_now - v_join_limit)
         or (not v_p1_joined and not v_p2_joined and m.created_at < v_now - interval '60 seconds') then
        update public.matches set status = 'abandoned', completed_at = v_now
        where id = m.id and status = 'pending';
        v_abandoned := v_abandoned + 1;
      end if;
      continue;
    end if;

    v_p1_present := m.player1_id = v_bot_id or m.player1_connected_at >= v_now - v_grace;
    v_p2_present := m.player2_id = v_bot_id or m.player2_connected_at >= v_now - v_grace;
    v_p1_gone := not v_p1_present and coalesce(m.player1_connected_at, m.player1_disconnected_at,
                                               m.started_at, m.created_at) < v_now - v_grace;
    v_p2_gone := not v_p2_present and coalesce(m.player2_connected_at, m.player2_disconnected_at,
                                               m.started_at, m.created_at) < v_now - v_grace;

    if v_p1_gone and v_p2_gone then
      update public.matches set status = 'abandoned', completed_at = v_now
      where id = m.id and status = 'in_progress';
      v_abandoned := v_abandoned + 1;
    elsif v_p1_gone and v_p2_present then
      perform public.forfeit_match_v1(m.id, m.player2_id);
      v_forfeits := v_forfeits + 1;
    elsif v_p2_gone and v_p1_present then
      perform public.forfeit_match_v1(m.id, m.player1_id);
      v_forfeits := v_forfeits + 1;
    end if;
  end loop;

  return jsonb_build_object('forfeits', v_forfeits, 'abandoned', v_abandoned);
end;
$$;

revoke all on function public.reap_stale_matches_v1() from public, anon, authenticated;
grant execute on function public.reap_stale_matches_v1() to service_role;

-- 4. Cancel search ------------------------------------------------------------------
create or replace function public.leave_queue_v1()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_abandoned int := 0;
begin
  if v_uid is null then
    return jsonb_build_object('success', false, 'error', 'not_authenticated');
  end if;

  delete from public.matchmaking_queue where player_id = v_uid;

  -- A match created for this player that they never joined: end it so the opponent
  -- is released right away instead of waiting for the join time limit.
  update public.matches
  set status = 'abandoned', completed_at = now()
  where status = 'pending'
    and created_at > now() - interval '2 minutes'
    and (
      (player1_id = v_uid and player1_connected_at is null and player1_disconnected_at is null)
      or (player2_id = v_uid and player2_connected_at is null and player2_disconnected_at is null)
    );
  get diagnostics v_abandoned = row_count;

  return jsonb_build_object('success', true, 'abandoned_matches', v_abandoned);
end;
$$;

revoke all on function public.leave_queue_v1() from public, anon;
grant execute on function public.leave_queue_v1() to authenticated;

-- Index for the reaper / "already in a match" checks.
create index if not exists matches_open_status_idx
  on public.matches (status, created_at)
  where status in ('pending', 'in_progress');

-- 5. Run the reaper every 15 s (pg_cron >= 1.5 accepts second intervals).
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron not installed; skipping schedule';
    return;
  end if;
  begin perform cron.unschedule('reap_stale_matches'); exception when others then null; end;
  begin
    perform cron.schedule('reap_stale_matches', '15 seconds', 'select public.reap_stale_matches_v1()');
  exception when others then
    raise notice 'second-level cron not supported, falling back to every minute';
    perform cron.schedule('reap_stale_matches', '* * * * *', 'select public.reap_stale_matches_v1()');
  end;
end $$;

commit;
