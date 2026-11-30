-- Gravity, packing options and minimum order on products.
-- Run after 0017_reports_blocks_limits.sql. Safe to run more than once.
--
-- Gravity: the weight in kg of 1,000 litres as a whole number (MTT 720),
-- which is how the Pakistani market reads it. Density (0.720) stays as an
-- optional extra. Existing products get their gravity from their density,
-- and a "density" that was really a gravity (720) is moved across.
--
-- Packing: which of bottle, can, drum and tanker the seller offers, each
-- with its size and unit, e.g. [{"type":"drum","size":215,"unit":"litre"}].
--
-- Minimum order: a number and a unit (kg, MT, litre, or a number of
-- bottles, cans, drums or tankers).

alter table public.listings add column if not exists gravity numeric;
alter table public.listings drop constraint if exists listings_gravity_range;
alter table public.listings add constraint listings_gravity_range
  check (gravity is null or gravity between 100 and 2500);

create or replace function public.valid_pack_options(options jsonb)
returns boolean
language sql immutable set search_path = ''
as $$
  select jsonb_typeof(options) = 'array'
    and jsonb_array_length(options) <= 4
    and not exists (
      select 1 from jsonb_array_elements(options) o
      where jsonb_typeof(o) <> 'object'
        or o->>'type' is null
        or o->>'type' not in ('bottle', 'can', 'drum', 'tanker')
        or coalesce(o->>'unit', '') not in ('litre', 'kg', 'lb')
        or (o ? 'size' and jsonb_typeof(o->'size') not in ('number', 'null'))
        or (jsonb_typeof(o->'size') = 'number' and (o->>'size')::numeric <= 0)
    )
    -- Each kind of pack once.
    and (select count(distinct o->>'type') from jsonb_array_elements(options) o)
        = jsonb_array_length(options);
$$;

alter table public.listings add column if not exists pack_options jsonb not null default '[]';
alter table public.listings drop constraint if exists listings_pack_options_valid;
alter table public.listings add constraint listings_pack_options_valid
  check (public.valid_pack_options(pack_options));

alter table public.listings add column if not exists moq_quantity numeric;
alter table public.listings add column if not exists moq_unit text;
alter table public.listings drop constraint if exists listings_moq_valid;
alter table public.listings add constraint listings_moq_valid check (
  (moq_quantity is null and moq_unit is null)
  or (moq_quantity is not null and moq_quantity > 0
      and moq_unit is not null and moq_unit in ('kg', 'MT', 'litre', 'bottle', 'can', 'drum', 'tanker'))
);

-- Fill in gravity for products listed before this change.
with parsed as (
  select id, substring(replace(density, ',', '') from '\d*\.?\d+')::numeric as value
  from public.listings
  where gravity is null and density ~ '\d'
)
update public.listings l
set gravity = case
      when p.value between 100 and 2500 then round(p.value)
      when p.value between 0.1 and 2.5 then round(p.value * 1000)
    end,
    -- A "density" of 720 was a gravity typed in the old box.
    density = case when p.value between 100 and 2500 then null else l.density end
from parsed p
where l.id = p.id
  and (p.value between 100 and 2500 or p.value between 0.1 and 2.5);
