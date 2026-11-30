-- One-off clean-up before launch: removes the invented sample companies and
-- the test company, with everything attached to them (listings, documents,
-- conversations), and rebuilds the market prices from real listings only.
-- Chemicals and categories are kept, since they are the product catalogue.

begin;

delete from public.companies
where slug in (
  'ravi-chemical-industries',
  'indus-alkali-traders',
  'sutlej-industrial-supplies',
  'margalla-speciality-ingredients',
  'chenab-oleochem',
  'grgr-l766'
);

-- Price history was built from the sample listings.
delete from public.market_snapshots;

select public.refresh_market_snapshot(id)
from public.chemicals
where id in (select chemical_id from public.listings where status = 'active');

commit;
