-- Tradene: market prices. Run after 0004_admin.sql.
--
-- Two sources feed the Market pages:
--   1. market_snapshots  - a daily summary of Tradene's own listing prices per
--      chemical, kept up to date automatically whenever a listing changes.
--   2. reference_prices  - international prices typed in by staff, each with
--      its source and date.
-- Both follow the chemical's tier, so nothing about a restricted chemical is
-- shown to accounts that cannot see the chemical itself.

-- ---------------------------------------------------------------------------
-- 1. Daily summary of listing prices
-- ---------------------------------------------------------------------------
-- Prices are compared in rupees per kg. Listings priced per MT are divided by
-- 1,000; listings priced per litre are left out because they cannot be
-- converted without knowing the density. Only a summary is stored, never an
-- individual seller's price, and a hidden price is never counted.

create table public.market_snapshots (
  chemical_id uuid not null references public.chemicals (id) on delete cascade,
  day date not null,
  low numeric(14, 2),
  high numeric(14, 2),
  average numeric(14, 2),
  suppliers int not null default 0,
  primary key (chemical_id, day)
);

alter table public.market_snapshots enable row level security;

create policy market_snapshots_select on public.market_snapshots for select
  using (public.can_access_chemical(chemical_id) or public.is_admin());

grant select on public.market_snapshots to anon, authenticated;

create function public.refresh_market_snapshot(target_chemical uuid)
returns void
language sql security definer set search_path = ''
as $$
  with offers as (
    select
      case l.price_unit when 'kg' then l.price else l.price / 1000 end as per_kg,
      l.company_id
    from public.listings l
    join public.companies c on c.id = l.company_id
    where l.chemical_id = target_chemical
      and l.status = 'active'
      and l.price is not null
      and l.price_unit in ('kg', 'MT')
      and c.verification <> 'rejected'
  )
  insert into public.market_snapshots (chemical_id, day, low, high, average, suppliers)
  select target_chemical, current_date, min(per_kg), max(per_kg), avg(per_kg),
         count(distinct company_id)
  from offers
  on conflict (chemical_id, day) do update
    set low = excluded.low,
        high = excluded.high,
        average = excluded.average,
        suppliers = excluded.suppliers;
$$;

revoke execute on function public.refresh_market_snapshot(uuid) from public, anon, authenticated;

create function public.listings_refresh_market()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    perform public.refresh_market_snapshot(old.chemical_id);
  end if;
  if tg_op <> 'DELETE' and (tg_op = 'INSERT' or new.chemical_id <> old.chemical_id
      or new.price is distinct from old.price
      or new.price_unit <> old.price_unit
      or new.status <> old.status) then
    perform public.refresh_market_snapshot(new.chemical_id);
  end if;
  return null;
end;
$$;

create trigger listings_refresh_market
  after insert or update or delete on public.listings
  for each row execute function public.listings_refresh_market();

-- A company being rejected (or reinstated) changes which prices count.
create function public.companies_refresh_market()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.verification is distinct from old.verification then
    perform public.refresh_market_snapshot(l.chemical_id)
    from (select distinct chemical_id from public.listings where company_id = new.id) l;
  end if;
  return null;
end;
$$;

create trigger companies_refresh_market
  after update on public.companies
  for each row execute function public.companies_refresh_market();

-- Starting point: today's summary for everything already listed.
select public.refresh_market_snapshot(id)
from public.chemicals
where id in (select chemical_id from public.listings);

-- ---------------------------------------------------------------------------
-- 2. International reference prices entered by staff
-- ---------------------------------------------------------------------------

create table public.reference_prices (
  id uuid primary key default gen_random_uuid(),
  chemical_id uuid not null references public.chemicals (id) on delete cascade,
  price numeric(14, 2) not null check (price > 0),
  currency text not null default 'USD' check (currency in ('USD', 'PKR', 'CNY', 'EUR')),
  unit text not null default 'MT' check (unit in ('MT', 'kg')),
  -- The trade basis, for example "FOB China" or "CFR Karachi".
  market text not null,
  -- Where the figure came from. Shown publicly beside the price.
  source text not null,
  observed_on date not null,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create index reference_prices_chemical_idx
  on public.reference_prices (chemical_id, observed_on);

alter table public.reference_prices enable row level security;

create policy reference_prices_select on public.reference_prices for select
  using (public.can_access_chemical(chemical_id) or public.is_admin());
create policy reference_prices_write on public.reference_prices for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.reference_prices to anon;
grant select, insert, update, delete on public.reference_prices to authenticated;
