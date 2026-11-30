-- WhatsApp number for each company, so buyers can chat from a product page.
-- Run after 0011_company_roles.sql. Safe to run more than once.

-- Stored as digits in international format without "+", e.g. 923001234567,
-- which is what wa.me links need. Null means the seller has not added one.
alter table public.companies add column if not exists whatsapp text;

alter table public.companies drop constraint if exists companies_whatsapp_format;
alter table public.companies add constraint companies_whatsapp_format
  check (whatsapp is null or whatsapp ~ '^[1-9][0-9]{9,14}$');
