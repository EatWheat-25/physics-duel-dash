-- 20261206000001_stale_match_presence_v1.sql
--
-- Dead matches were never ended, and pressing START sent players back into them.
--
--   1. When game-ws cleared a stale connected_at (the player's last heartbeat was too old),
--      the trigger stamped disconnected_at = now(), i.e. "left just now". Every reconnect
--      attempt or connection check restarted the reaper's 90 s "gone" clock, so a match whose
--      players had left long ago stayed 'in_progress' forever. disconnected_at is now the
--      last heartbeat (when the player was actually last seen).
--   2. matchmake_simple_v1 only sends a player back into an in-progress match if the opponent
--      is still there; otherwise that match is abandoned and the player searches normally.

begin;

create or replace function public.matches_presence_and_terminal_guard_v1()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status in ('finished', 'abandoned') and new.status is distinct from old.status then
    new.status := old.status;
  end if;

  -- Cleared connection: the player was last seen at their last heartbeat, not now.
  if new.player1_connected_at is null and old.player1_connected_at is not null then
    new.player1_disconnected_at := least(now(), old.player1_connected_at);
  elsif new.player1_connected_at is not null then
    new.player1_disconnected_at := null;
  end if;

  if new.player2_connected_at is null and old.player2_connected_at is not null then
    new.player2_disconnected_at := least(now(), old.player2_connected_at);
  elsif new.player2_connected_at is not null then
    new.player2_disconnected_at := null;
  end if;

  return new;
end;
$$;

-- Matchmaker: same as 20261206000000 plus the "is the opponent still there?" check -------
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

  -- Open matches this player walked away from: they pressed START, so they're not in that
  -- match anymore. If the opponent isn't there either (no heartbeat in 90 s), nobody is
  -- playing it - end it now instead of sending the player back into an empty match.
  update public.matches m
  set status = 'abandoned', completed_at = now()
  where m.status = 'in_progress'
    and (m.player1_id = p_player_id or m.player2_id = p_player_id)
    and not (
      (case when m.player1_id = p_player_id then m.player2_id else m.player1_id end) = v_bot_id
      or coalesce(case when m.player1_id = p_player_id then m.player2_connected_at
                       else m.player1_connected_at end, '-infinity'::timestamptz)
         >= now() - interval '90 seconds'
    );

  -- Already in an open match whose opponent is still there? Send the player back to it
  -- (reconnect after a refresh).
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

commit;
