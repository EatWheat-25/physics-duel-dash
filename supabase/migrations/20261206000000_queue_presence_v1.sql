-- 20261206000000_queue_presence_v1.sql
--
-- Only match players who are actually searching right now.
--
--   1. The searching client now sends a heartbeat every 3 s (queue_heartbeat_v1). A queue row
--      that hasn't been refreshed for 12 s is treated as gone, instead of 90 s. Before this a
--      player who left the lobby without pressing cancel stayed matchable for up to 90 s, and
--      whoever pressed START next was paired with a tab that wasn't searching anymore.
--   2. cancel_unjoined_match_v1(match_id): the player who showed up can end a match whose
--      opponent never connected, 15 s after it was created, instead of waiting for the reaper.

begin;

-- 1. Matchmaker: same as 20261130000000 except the 12 s presence cutoff --------------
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
  v_cutoff timestamptz := now() - interval '12 seconds';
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

-- 1. Heartbeat while searching. Returns false if the player is no longer queued
--    (e.g. the row was dropped while the tab was throttled), so the client can re-queue.
create or replace function public.queue_heartbeat_v1()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return false;
  end if;
  update public.matchmaking_queue set last_seen_at = now()
  where player_id = v_uid and status = 'waiting';
  return found;
end;
$$;

revoke all on function public.queue_heartbeat_v1() from public, anon;
grant execute on function public.queue_heartbeat_v1() to authenticated;

-- 2. Cancel a match the opponent never joined ---------------------------------------
create or replace function public.cancel_unjoined_match_v1(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_bot_id constant uuid := '8f7f6c2a-1f4d-4f0b-9b7d-1a2b3c4d5e6f';
  m public.matches%rowtype;
  v_opp_joined boolean;
begin
  if v_uid is null then
    return jsonb_build_object('success', false, 'error', 'not_authenticated');
  end if;

  select * into m from public.matches where id = p_match_id for update;
  if not found or (m.player1_id is distinct from v_uid and m.player2_id is distinct from v_uid) then
    return jsonb_build_object('success', false, 'error', 'not_found');
  end if;

  if m.status <> 'pending' or m.created_at > now() - interval '15 seconds' then
    return jsonb_build_object('success', true, 'cancelled', false, 'status', m.status);
  end if;

  if m.player1_id = v_uid then
    v_opp_joined := m.player2_id = v_bot_id
      or m.player2_connected_at is not null or m.player2_disconnected_at is not null;
  else
    v_opp_joined := m.player1_id = v_bot_id
      or m.player1_connected_at is not null or m.player1_disconnected_at is not null;
  end if;

  if v_opp_joined then
    return jsonb_build_object('success', true, 'cancelled', false, 'status', m.status);
  end if;

  update public.matches set status = 'abandoned', completed_at = now()
  where id = p_match_id and status = 'pending';

  return jsonb_build_object('success', true, 'cancelled', true, 'status', 'abandoned');
end;
$$;

revoke all on function public.cancel_unjoined_match_v1(uuid) from public, anon;
grant execute on function public.cancel_unjoined_match_v1(uuid) to authenticated;

commit;
