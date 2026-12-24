-- Fair play v1: record when a player leaves the match tab, and score suspicious patterns.
--
-- Nothing here punishes anyone. Players may switch tabs freely (like chess.com);
-- the game only records it, and an admin-only report scores patterns that suggest
-- outside help (for example: leaving during a step and coming back with the right answer).

-- One row per answered step. Written only by the game server (service role).
create table if not exists public.match_step_focus_v1 (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  round_index integer not null,
  question_id uuid,
  player_id uuid not null,
  step_index integer not null,
  segment text not null default 'main',
  sub_step_index integer not null default 0,
  is_correct boolean not null default false,
  -- Milliseconds from the answer options appearing to the answer (server clock).
  answer_ms integer,
  -- Reported by the player's browser for this step: time away, times left,
  -- and how long after the step began they first left (null if they never left).
  away_ms integer not null default 0,
  leaves integer not null default 0,
  first_leave_ms integer,
  -- Time away during this round's main-question reading phase.
  main_away_ms integer not null default 0,
  created_at timestamptz not null default now(),
  unique (match_id, round_index, player_id, step_index, segment, sub_step_index)
);

create index if not exists match_step_focus_v1_player_created_idx
  on public.match_step_focus_v1 (player_id, created_at desc);

alter table public.match_step_focus_v1 enable row level security;
-- No policies: players cannot read or write it. The game server uses the service role.
revoke all on public.match_step_focus_v1 from anon, authenticated;

-- Admin-only report: one row per player with a 0-100 suspicion score and the reasons.
create or replace function public.fair_play_scores_v1(p_days integer default 30)
returns table (
  player_id uuid,
  display_name text,
  steps_answered integer,
  accuracy_pct integer,
  left_then_correct integer,
  rounds_played integer,
  away_then_perfect_rounds integer,
  hard_answered integer,
  hard_fast_correct integer,
  recent_match_accuracy integer,
  earlier_match_accuracy integer,
  score integer,
  confidence text,
  reasons text[]
)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not (public._is_service_role() or public.has_role(auth.uid(), 'admin')) then
    raise exception 'not allowed';
  end if;

  return query
  with f as (
    select s.*, q.difficulty
    from public.match_step_focus_v1 s
    left join public.questions_v2 q on q.id = s.question_id
    where s.created_at >= now() - make_interval(days => greatest(p_days, 1))
  ),
  per_round as (
    select f.player_id, f.match_id, f.round_index,
           max(f.main_away_ms) as main_away_ms,
           avg(case when f.is_correct then 1.0 else 0.0 end) as round_acc
    from f
    group by f.player_id, f.match_id, f.round_index
  ),
  step_stats as (
    select f.player_id,
           count(*)::int as steps_answered,
           round(100.0 * avg(case when f.is_correct then 1 else 0 end))::int as accuracy_pct,
           count(*) filter (where f.leaves > 0 and f.is_correct)::int as left_then_correct,
           count(*) filter (where f.difficulty = 'hard')::int as hard_answered,
           count(*) filter (where f.difficulty = 'hard' and f.is_correct
                              and f.answer_ms is not null and f.answer_ms < 2500)::int as hard_fast_correct
    from f
    group by f.player_id
  ),
  round_stats as (
    select r.player_id,
           count(*)::int as rounds_played,
           count(*) filter (where r.main_away_ms >= 15000 and r.round_acc >= 0.99)::int as away_then_perfect_rounds
    from per_round r
    group by r.player_id
  ),
  hist as (
    select h.player_id, h.accuracy_pct,
           row_number() over (partition by h.player_id order by h.created_at desc) as rn
    from public.player_rank_points_history h
    where h.created_at >= now() - make_interval(days => greatest(p_days, 1) * 3)
  ),
  jump as (
    select h.player_id,
           round(avg(h.accuracy_pct) filter (where h.rn <= 5))::int as recent_acc,
           case when count(*) filter (where h.rn > 5) >= 5
                then round(avg(h.accuracy_pct) filter (where h.rn > 5))::int end as earlier_acc
    from hist h
    group by h.player_id
  ),
  parts as (
    select s.player_id, s.steps_answered, s.accuracy_pct, s.left_then_correct,
           coalesce(r.rounds_played, 0) as rounds_played,
           coalesce(r.away_then_perfect_rounds, 0) as away_then_perfect_rounds,
           s.hard_answered, s.hard_fast_correct,
           j.recent_acc, j.earlier_acc,
           -- 40 points: share of steps answered correctly after leaving mid-step (maxes at 30%).
           least(40.0, 40.0 * (s.left_then_correct::numeric / greatest(s.steps_answered, 1)) / 0.30) as p_left,
           -- 25 points: rounds where they left 15s+ during the main question, then got every step right (maxes at 50%).
           least(25.0, 25.0 * (coalesce(r.away_then_perfect_rounds, 0)::numeric / greatest(coalesce(r.rounds_played, 0), 1)) / 0.50) as p_away,
           -- 20 points: hard steps answered correctly under 2.5s after the options appeared (maxes at 50%).
           case when s.hard_answered >= 5
                then least(20.0, 20.0 * (s.hard_fast_correct::numeric / s.hard_answered) / 0.50)
                else 0 end as p_fast,
           -- 15 points: match accuracy jumped by 30+ points (8 points for 20+).
           case when j.earlier_acc is null then 0
                when j.recent_acc - j.earlier_acc >= 30 then 15
                when j.recent_acc - j.earlier_acc >= 20 then 8
                else 0 end as p_jump
    from step_stats s
    left join round_stats r on r.player_id = s.player_id
    left join jump j on j.player_id = s.player_id
  )
  select p.player_id,
         pl.display_name,
         p.steps_answered,
         p.accuracy_pct,
         p.left_then_correct,
         p.rounds_played,
         p.away_then_perfect_rounds,
         p.hard_answered,
         p.hard_fast_correct,
         p.recent_acc,
         p.earlier_acc,
         round(p.p_left + p.p_away + p.p_fast + p.p_jump)::int as score,
         case when p.steps_answered >= 60 then 'high'
              when p.steps_answered >= 20 then 'medium'
              else 'low' end as confidence,
         array_remove(array[
           case when p.p_left >= 10 then format('%s steps answered correctly after leaving the tab mid-step', p.left_then_correct) end,
           case when p.p_away >= 8 then format('%s rounds: left 15s+ during the main question, then got every step right', p.away_then_perfect_rounds) end,
           case when p.p_fast >= 8 then format('%s of %s hard steps answered correctly in under 2.5s', p.hard_fast_correct, p.hard_answered) end,
           case when p.p_jump > 0 then format('match accuracy jumped from %s%% to %s%%', p.earlier_acc, p.recent_acc) end
         ], null) as reasons
  from parts p
  left join public.players pl on pl.id = p.player_id
  order by score desc, p.steps_answered desc;
end;
$function$;

revoke all on function public.fair_play_scores_v1(integer) from public, anon;
grant execute on function public.fair_play_scores_v1(integer) to authenticated, service_role;
