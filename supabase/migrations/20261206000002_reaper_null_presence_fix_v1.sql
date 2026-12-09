-- 20261206000002_reaper_null_presence_fix_v1.sql
--
-- The reaper never ended an in-progress match where a player had no live connection:
-- "present" was computed as (connected_at >= now() - 90 s), which is NULL - not false - when
-- connected_at is NULL. NULL made "gone" NULL as well, so neither the forfeit nor the
-- abandon branch ever ran, and matches both players had left stayed 'in_progress' until the
-- 45-minute cap (and START kept sending players back into them). Same function otherwise.

begin;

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

    -- coalesce: with no connection at all (connected_at null) this must be false, not null.
    -- A null here made v_p*_gone null too, so the IF below never fired.
    v_p1_present := m.player1_id = v_bot_id
      or coalesce(m.player1_connected_at >= v_now - v_grace, false);
    v_p2_present := m.player2_id = v_bot_id
      or coalesce(m.player2_connected_at >= v_now - v_grace, false);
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

commit;
