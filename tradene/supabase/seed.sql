-- Tradene sample data: invented companies, prices and listings for trying
-- the site out. Run once, after 0001_init.sql. Delete these rows before launch.

insert into public.categories (name, position) values
  ('Alkalis & Acids', 1),
  ('Solvents & Glycols', 2),
  ('Surfactants', 3),
  ('Pigments & Fillers', 4),
  ('Food & Pharma Ingredients', 5),
  ('Water Treatment', 6),
  ('Oleochemicals', 7),
  ('Salts & Minerals', 8);

insert into public.companies
  (slug, name, role, city, area, established_year, about, response_time, verification)
values
  ('ravi-chemical-industries', 'Ravi Chemical Industries (Pvt) Ltd', 'Manufacturer', 'Lahore', 'Sundar Industrial Estate', 1998, 'Producer of industrial alkalis and silicates supplying the textile, soap and paper sectors across Punjab. In-house laboratory with batch-wise certificates of analysis.', 'Usually replies within 3 hours', 'approved'),
  ('indus-alkali-traders', 'Indus Alkali Traders', 'Importer', 'Karachi', 'SITE Area', 2006, 'Direct importer of bulk commodity chemicals through Port Qasim, with warehousing in Karachi and Lahore. Container and part-load supply.', 'Usually replies within 1 day', 'approved'),
  ('sutlej-industrial-supplies', 'Sutlej Industrial Supplies', 'Distributor', 'Faisalabad', 'Khurrianwala', 2011, 'Stockist of textile auxiliaries, surfactants and process chemicals for mills in the Faisalabad region. Same-week delivery from local stock.', 'Usually replies within 5 hours', 'approved'),
  ('margalla-speciality-ingredients', 'Margalla Speciality Ingredients', 'Importer', 'Islamabad', 'I-9 Industrial Area', 2014, 'Importer of food and pharmaceutical grade ingredients with full documentation for each lot, serving beverage, confectionery and pharma manufacturers.', 'Usually replies within 4 hours', 'approved'),
  ('chenab-oleochem', 'Chenab Oleochem', 'Manufacturer', 'Gujranwala', 'Small Industries Estate', 2003, 'Manufacturer of fatty acids and glycerine for the soap, rubber and cosmetics industries.', 'Usually replies within 2 days', 'pending');

insert into public.chemicals (name, cas, synonyms, tier) values
  ('Caustic Soda Flakes', '1310-73-2', array['Sodium Hydroxide', 'NaOH']::text[], 'open'),
  ('Soda Ash Light', '497-19-8', array['Sodium Carbonate', 'Na2CO3']::text[], 'open'),
  ('Sodium Silicate Liquid', '1344-09-8', array['Water Glass']::text[], 'open'),
  ('Propylene Glycol', '57-55-6', array['MPG', '1,2-Propanediol']::text[], 'open'),
  ('Polyethylene Glycol 400', '25322-68-3', array['PEG 400', 'Macrogol 400']::text[], 'open'),
  ('LABSA 96%', '27176-87-0', array['Linear Alkyl Benzene Sulphonic Acid', 'Sulphonic Acid']::text[], 'open'),
  ('SLES 70%', '68585-34-2', array['Sodium Lauryl Ether Sulphate', 'Texapon N70']::text[], 'open'),
  ('Titanium Dioxide Rutile', '13463-67-7', array['TiO2', 'Pigment White 6']::text[], 'open'),
  ('Calcium Carbonate (Coated)', '471-34-1', array['GCC', 'Ground Calcium Carbonate']::text[], 'open'),
  ('Citric Acid Monohydrate', '5949-29-1', array['E330']::text[], 'open'),
  ('Sodium Bicarbonate', '144-55-8', array['Baking Soda', 'E500']::text[], 'open'),
  ('Refined Glycerine', '56-81-5', array['Glycerol', 'Glycerin']::text[], 'open'),
  ('Stearic Acid', '57-11-4', array['Octadecanoic Acid']::text[], 'open'),
  ('Poly Aluminium Chloride', '1327-41-9', array['PAC', 'Polyaluminium Chloride']::text[], 'open'),
  ('Magnesium Sulphate Heptahydrate', '10034-99-8', array['Epsom Salt']::text[], 'open');

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'caustic-soda-flakes-99',
  (select id from public.companies where slug = 'ravi-chemical-industries'),
  (select id from public.chemicals where cas = '1310-73-2'),
  (select id from public.categories where name = 'Alkalis & Acids'),
  'Caustic Soda Flakes', 'Industrial', '99% min', 'White flakes', '25 kg PP bag', '1 MT', 'Pakistan',
  168, 'kg', true, 'Membrane-cell caustic soda in free-flowing flake form. Suited to soap making, textile processing, water treatment and pulp and paper.',
  now() - interval '2 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA', 'TDS']::text[]) as kind
where slug = 'caustic-soda-flakes-99';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'soda-ash-light',
  (select id from public.companies where slug = 'indus-alkali-traders'),
  (select id from public.chemicals where cas = '497-19-8'),
  (select id from public.categories where name = 'Alkalis & Acids'),
  'Soda Ash Light', 'Industrial', '99.2% min', 'White powder', '50 kg PP bag', '5 MT', 'Pakistan',
  96000, 'MT', true, 'Light-density soda ash for detergent, glass and textile dyeing applications. Ex-warehouse Karachi or delivered Lahore.',
  now() - interval '5 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA']::text[]) as kind
where slug = 'soda-ash-light';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'sodium-silicate-liquid',
  (select id from public.companies where slug = 'ravi-chemical-industries'),
  (select id from public.chemicals where cas = '1344-09-8'),
  (select id from public.categories where name = 'Alkalis & Acids'),
  'Sodium Silicate Liquid', 'Industrial', '40–42° Bé', 'Viscous liquid', '300 kg drum / bulk tanker', '3 MT', 'Pakistan',
  null, 'MT', true, 'Neutral and alkaline ratios available. Used in detergents, corrugated board adhesives and foundry binders.',
  now() - interval '7 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'TDS']::text[]) as kind
where slug = 'sodium-silicate-liquid';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'propylene-glycol-usp',
  (select id from public.companies where slug = 'margalla-speciality-ingredients'),
  (select id from public.chemicals where cas = '57-55-6'),
  (select id from public.categories where name = 'Solvents & Glycols'),
  'Propylene Glycol', 'USP', '99.8% min', 'Clear liquid', '215 kg drum', '4 drums', 'South Korea',
  742, 'kg', true, 'Pharmaceutical grade mono propylene glycol for syrups, flavours and personal care formulations. Lot-wise COA supplied.',
  now() - interval '1 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA', 'TDS']::text[]) as kind
where slug = 'propylene-glycol-usp';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'polyethylene-glycol-400',
  (select id from public.companies where slug = 'margalla-speciality-ingredients'),
  (select id from public.chemicals where cas = '25322-68-3'),
  (select id from public.categories where name = 'Solvents & Glycols'),
  'Polyethylene Glycol 400', 'Pharma', '99% min', 'Clear viscous liquid', '230 kg drum', '2 drums', 'Malaysia',
  null, 'kg', true, 'Low-molecular-weight PEG used as a solvent and humectant in soft-gel capsules, ointments and textile lubricants.',
  now() - interval '3 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA']::text[]) as kind
where slug = 'polyethylene-glycol-400';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'labsa-96',
  (select id from public.companies where slug = 'sutlej-industrial-supplies'),
  (select id from public.chemicals where cas = '27176-87-0'),
  (select id from public.categories where name = 'Surfactants'),
  'LABSA 96%', 'Industrial', '96% min', 'Brown viscous liquid', '210 kg HDPE drum', '8 drums', 'Pakistan',
  465, 'kg', true, 'Primary anionic surfactant for detergent powders, dishwash liquids and industrial cleaners.',
  now() - interval '4 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA', 'TDS']::text[]) as kind
where slug = 'labsa-96';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'sles-70',
  (select id from public.companies where slug = 'sutlej-industrial-supplies'),
  (select id from public.chemicals where cas = '68585-34-2'),
  (select id from public.categories where name = 'Surfactants'),
  'SLES 70%', 'Cosmetic', '70% active', 'Translucent paste', '170 kg drum', '6 drums', 'Malaysia',
  512, 'kg', false, '2-mole ethoxylated surfactant for shampoos, hand wash and liquid detergents. Low 1,4-dioxane grade.',
  now() - interval '7 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA']::text[]) as kind
where slug = 'sles-70';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'titanium-dioxide-rutile',
  (select id from public.companies where slug = 'indus-alkali-traders'),
  (select id from public.chemicals where cas = '13463-67-7'),
  (select id from public.categories where name = 'Pigments & Fillers'),
  'Titanium Dioxide Rutile', 'Rutile R-grade', '94% TiO2 min', 'White powder', '25 kg paper bag', '1 MT', 'China',
  null, 'kg', true, 'Chloride-process rutile pigment for paints, masterbatch and PVC profiles. High opacity and weather resistance.',
  now() - interval '6 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA', 'TDS']::text[]) as kind
where slug = 'titanium-dioxide-rutile';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'calcium-carbonate-coated',
  (select id from public.companies where slug = 'ravi-chemical-industries'),
  (select id from public.chemicals where cas = '471-34-1'),
  (select id from public.categories where name = 'Pigments & Fillers'),
  'Calcium Carbonate (Coated)', 'Stearic-coated, 5 micron', '98% min', 'Fine white powder', '25 kg bag', '10 MT', 'Pakistan',
  31500, 'MT', true, 'Surface-treated filler for PVC pipe, cable compound and masterbatch producers.',
  now() - interval '14 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'TDS']::text[]) as kind
where slug = 'calcium-carbonate-coated';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'citric-acid-monohydrate',
  (select id from public.companies where slug = 'margalla-speciality-ingredients'),
  (select id from public.chemicals where cas = '5949-29-1'),
  (select id from public.categories where name = 'Food & Pharma Ingredients'),
  'Citric Acid Monohydrate', 'Food (BP/USP)', '99.5% min', 'Colourless crystals', '25 kg bag', '500 kg', 'China',
  318, 'kg', true, 'Acidulant for beverages, confectionery and effervescent tablets. 8–40 mesh, Halal certified.',
  now() - interval '1 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA', 'TDS']::text[]) as kind
where slug = 'citric-acid-monohydrate';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'sodium-bicarbonate-food',
  (select id from public.companies where slug = 'indus-alkali-traders'),
  (select id from public.chemicals where cas = '144-55-8'),
  (select id from public.categories where name = 'Food & Pharma Ingredients'),
  'Sodium Bicarbonate', 'Food', '99% min', 'White powder', '25 kg bag', '1 MT', 'Pakistan',
  104, 'kg', true, 'Food grade bicarbonate for bakery, beverages and animal feed buffers.',
  now() - interval '3 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA']::text[]) as kind
where slug = 'sodium-bicarbonate-food';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'glycerine-refined-995',
  (select id from public.companies where slug = 'chenab-oleochem'),
  (select id from public.chemicals where cas = '56-81-5'),
  (select id from public.categories where name = 'Oleochemicals'),
  'Refined Glycerine', 'USP', '99.5% min', 'Clear viscous liquid', '250 kg drum', '4 drums', 'Pakistan',
  385, 'kg', true, 'Vegetable-based refined glycerine for pharma syrups, toothpaste and cosmetic creams.',
  now() - interval '7 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA']::text[]) as kind
where slug = 'glycerine-refined-995';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'stearic-acid-triple-pressed',
  (select id from public.companies where slug = 'chenab-oleochem'),
  (select id from public.chemicals where cas = '57-11-4'),
  (select id from public.categories where name = 'Oleochemicals'),
  'Stearic Acid', 'Triple pressed', 'Iodine value 0.5 max', 'White beads', '25 kg bag', '1 MT', 'Pakistan',
  null, 'kg', false, 'For rubber compounding, candles, PVC stabilisers and cosmetic emulsions.',
  now() - interval '21 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS']::text[]) as kind
where slug = 'stearic-acid-triple-pressed';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'poly-aluminium-chloride-30',
  (select id from public.companies where slug = 'indus-alkali-traders'),
  (select id from public.chemicals where cas = '1327-41-9'),
  (select id from public.categories where name = 'Water Treatment'),
  'Poly Aluminium Chloride', 'Drinking water', '30% Al2O3 min', 'Yellow powder', '25 kg bag', '1 MT', 'China',
  142, 'kg', true, 'Spray-dried coagulant for municipal drinking water, effluent treatment plants and paper sizing.',
  now() - interval '4 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA', 'TDS']::text[]) as kind
where slug = 'poly-aluminium-chloride-30';

insert into public.listings
  (slug, company_id, chemical_id, category_id, title, grade, purity, form, packaging, moq, origin,
   price, price_unit, sample_available, description, updated_at)
values (
  'magnesium-sulphate-heptahydrate',
  (select id from public.companies where slug = 'sutlej-industrial-supplies'),
  (select id from public.chemicals where cas = '10034-99-8'),
  (select id from public.categories where name = 'Salts & Minerals'),
  'Magnesium Sulphate Heptahydrate', 'Technical', '99% min', 'Colourless crystals', '50 kg bag', '2 MT', 'Pakistan',
  58, 'kg', true, 'Used in textile printing, tanneries and as a magnesium source in fertiliser blends.',
  now() - interval '5 days'
);
insert into public.listing_documents (listing_id, kind)
select id, kind::public.document_kind
from public.listings, unnest(array['SDS', 'COA']::text[]) as kind
where slug = 'magnesium-sulphate-heptahydrate';

