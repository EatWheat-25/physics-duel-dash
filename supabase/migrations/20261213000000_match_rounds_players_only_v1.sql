-- match_rounds was readable by anyone holding the public anon key (signed out
-- included): every round's question payload, both players' answers and scores.
-- The migrations only ever granted players access to their own matches, so the
-- live database had drifted (a permissive policy or RLS switched off).
--
-- This puts it back: RLS on, every read policy removed, then one policy letting
-- a signed-in player read rounds of matches they are in. Server code uses the
-- service role or SECURITY DEFINER functions, which RLS does not restrict, and
-- the client only reads match_rounds (Realtime in useGame.ts), so writes are
-- unaffected.

alter table public.match_rounds enable row level security;

do $$
declare
  p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'match_rounds'
      and cmd in ('SELECT', 'ALL')
  loop
    execute format('drop policy %I on public.match_rounds', p.policyname);
  end loop;
end $$;

create policy "match_rounds_select_own" on public.match_rounds
  for select
  to authenticated
  using (
    exists (
      select 1 from public.matches m
      where m.id = match_rounds.match_id
        and (m.player1_id = auth.uid() or m.player2_id = auth.uid())
    )
  );

-- Signed-out visitors have no reason to read rounds at all.
revoke select on public.match_rounds from anon;
