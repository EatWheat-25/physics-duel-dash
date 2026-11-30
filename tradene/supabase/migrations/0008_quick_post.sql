-- Quick post: sellers write a product name and description and the app
-- works out the chemical and specification from the text with fixed rules.
--
-- * Each chemical now remembers its usual category, so a matched listing
--   is filed automatically.
-- * A placeholder chemical "Unsorted" (and a category "Other") holds
--   listings whose chemical could not be recognised. They still go live;
--   staff move them to the right chemical from the admin panel.
-- * More spellings for the solvents, so common typos still match.

alter table public.chemicals
  add column if not exists category_id uuid references public.categories (id);

insert into public.categories (name, position)
values ('Other', 99)
on conflict (name) do nothing;

insert into public.chemicals (name, cas, synonyms, tier, category_id)
select 'Unsorted', 'UNSORTED', '{}', 'open', id
from public.categories where name = 'Other'
on conflict (cas) do nothing;

-- Usual category for the solvents added in 0006.
update public.chemicals ch
set category_id = c.id
from public.categories c
where c.name = 'Petroleum Solvents'
  and ch.cas in ('8008-20-6', '64742-88-7', '8052-41-3', '64742-89-8')
  and ch.category_id is null;

update public.chemicals ch
set category_id = c.id
from public.categories c
where c.name = 'Solvents & Glycols'
  and ch.cas in ('108-88-3', '67-56-1', '67-63-0', '78-93-3', '75-09-2', '110-80-5')
  and ch.category_id is null;

-- Everything else: the category its listings are most often filed under.
update public.chemicals ch
set category_id = (
  select l.category_id
  from public.listings l
  where l.chemical_id = ch.id
  group by l.category_id
  order by count(*) desc
  limit 1
)
where ch.category_id is null;

-- Extra spellings people actually write.
create or replace function pg_temp.add_synonyms(target_cas text, extra text[])
returns void language sql as $$
  update public.chemicals
  set synonyms = array(
    select distinct s from unnest(synonyms || extra) as s
  )
  where cas = target_cas;
$$;

select pg_temp.add_synonyms('108-88-3', array['Toulene', 'Toluen', 'Tolune', 'Tolouene']);
select pg_temp.add_synonyms('67-56-1', array['Methyl Alcohol', 'Methnol', 'Methanole']);
select pg_temp.add_synonyms('67-63-0', array['Iso Propyl Alcohol', 'Isopropyl', 'Iso Propanol', 'Isopropyl Alc', 'Iso Propyl']);
select pg_temp.add_synonyms('78-93-3', array['Methyl Ethyl Ketone', 'Methyl Ethyl Ketón']);
select pg_temp.add_synonyms('75-09-2', array['Methylene Dichloride', 'Dichloro Methane', 'Methylene Chloride']);
select pg_temp.add_synonyms('110-80-5', array['Ethoxy Ethanol', 'Cellosolve', 'Ethyl Glycol']);
select pg_temp.add_synonyms('8008-20-6', array['Kerosine', 'Kerosene Oil', 'Mitti Ka Tel']);
select pg_temp.add_synonyms('64742-88-7', array['Mineral Turps', 'Mineral Turpentine', 'Turpentine Mineral']);
select pg_temp.add_synonyms('8052-41-3', array['White Spirits', 'Mineral Spirit', 'Whitespirit']);
select pg_temp.add_synonyms('64742-89-8', array['Naphtha', 'Light Naphtha', 'SBP', 'Solvent 45-120']);
