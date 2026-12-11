-- match_rounds.question_payload is readable by the two players of a match. The game server
-- used to store the full question there, including every step's correct answer and
-- explanation. It now stores only each step's id and marks (step contents are sent one at a
-- time as each step starts). This strips the old rows the same way, for finished matches only,
-- so a match in progress keeps the payload its players' screens already loaded.

update public.match_rounds r
set question_payload = jsonb_set(
  r.question_payload,
  '{steps}',
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', coalesce(e.st -> 'id', to_jsonb(''::text)),
          'index', coalesce(e.st -> 'index', to_jsonb((e.ord - 1)::int)),
          'type', coalesce(e.st -> 'type', to_jsonb('mcq'::text)),
          'marks', coalesce(e.st -> 'marks', to_jsonb(1)),
          'prompt', '',
          'options', '[]'::jsonb
        )
        order by e.ord
      )
      from jsonb_array_elements(r.question_payload -> 'steps') with ordinality as e(st, ord)
    ),
    '[]'::jsonb
  )
)
from public.matches m
where m.id = r.match_id
  and m.status not in ('pending', 'in_progress')
  and jsonb_typeof(r.question_payload -> 'steps') = 'array';
