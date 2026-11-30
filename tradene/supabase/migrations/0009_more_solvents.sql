-- More solvents sellers list: Xylene, Diethylene Glycol, Denatured Spirit and
-- SBP solvent. SBP used to be a spelling of Solvent Naphtha; it is now its
-- own chemical, since sellers list it as a separate product.

insert into public.chemicals (name, cas, synonyms, tier, category_id)
select v.name, v.cas, v.synonyms, 'open', c.id
from (values
  ('Xylene', '1330-20-7',
    array['Xylol', 'Mixed Xylene', 'Dimethylbenzene', 'Xylen', 'Zylene', 'Xylene Mixed']::text[],
    'Solvents & Glycols'),
  ('Diethylene Glycol', '111-46-6',
    array['DEG', 'Di Ethylene Glycol', 'Di-Ethylene Glycol', 'Diethyl Glycol', 'Di Ethyl Glycol', 'Diglycol']::text[],
    'Solvents & Glycols'),
  ('Denatured Spirit', '64-17-5',
    array['Denatured Alcohol', 'Methylated Spirit', 'Methylated Spirits', 'Denatured Ethanol', 'Ethanol', 'Ethyl Alcohol']::text[],
    'Solvents & Glycols'),
  ('SBP Solvent', '64742-49-0',
    array['SBP', 'Special Boiling Point Solvent', 'Solvent 45/120', 'Solvent 45-120', 'Meyal Solvent']::text[],
    'Petroleum Solvents')
) as v(name, cas, synonyms, category)
join public.categories c on c.name = v.category
on conflict (cas) do nothing;

-- SBP spellings now belong to the new chemical, not Solvent Naphtha.
update public.chemicals
set synonyms = array(
  select s from unnest(synonyms) as s
  where s not in ('SBP', 'SBP Solvent', 'Solvent 45/120', 'Solvent 45-120')
)
where cas = '64742-89-8';

-- Enar's solvent oil is the light aliphatic naphtha.
update public.chemicals
set synonyms = array(
  select distinct s from unnest(synonyms || array['Enar Solvent', 'Enar Solvent Oil']) as s
)
where cas = '64742-89-8';
