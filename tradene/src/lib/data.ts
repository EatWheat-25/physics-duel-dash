// Everything the public pages read goes through this file. It reads from
// Supabase when the keys are set, and from the built-in sample data otherwise.

import { cacheLife, cacheTag } from "next/cache";
import { publicSupabase } from "./supabase";
import * as sample from "./sample-data";
import {
  daysAgoLabel,
  photoUrl,
  type CategoryCount,
  type Company,
  type DocumentKind,
  type Listing,
  type PriceUnit,
} from "./types";
import { formatMoq, formatPacks, isDensity, parseGravity, readPacks } from "./supply";

export type SearchFilters = { q?: string; category?: string; city?: string };

// ---------------------------------------------------------------------------
// Database rows -> the shapes the pages use
// ---------------------------------------------------------------------------

const COMPANY_COLUMNS =
  "id, slug, name, role, city, area, established_year, about, response_time, verification, logo, roles, whatsapp";

// "*" rather than a column list, so a newer column (gravity, packing, minimum
// order) that has not been added to the database yet is simply absent
// instead of breaking every page.
const LISTING_COLUMNS = `
  *,
  chemical:chemicals!inner(cas, synonyms),
  category:categories!inner(name),
  company:companies!inner(${COMPANY_COLUMNS}),
  documents:listing_documents(kind, storage_path)
`;

type CompanyRow = {
  id: string;
  slug: string;
  name: string;
  role: Company["role"];
  city: string;
  area: string | null;
  established_year: number | null;
  about: string | null;
  response_time: string | null;
  verification: "pending" | "approved" | "rejected";
  logo: string | null;
  roles: Company["role"][];
  whatsapp: string | null;
};

type ListingRow = {
  id: string;
  slug: string;
  title: string;
  grade: string | null;
  purity: string | null;
  density: string | null;
  flash_point: string | null;
  water_content: string | null;
  distillation_range: string | null;
  form: string | null;
  packaging: string | null;
  moq: string | null;
  // From migration 0018; missing until it has run.
  gravity?: number | string | null;
  pack_options?: unknown;
  moq_quantity?: number | string | null;
  moq_unit?: string | null;
  origin: string | null;
  price: number | null;
  price_unit: PriceUnit;
  sample_available: boolean;
  description: string | null;
  updated_at: string;
  chemical: { cas: string; synonyms: string[] };
  category: { name: string };
  company: CompanyRow;
  documents: { kind: DocumentKind; storage_path: string | null }[];
  images: string[] | null;
};

function toCompany(row: CompanyRow): Company {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    role: row.role,
    city: row.city,
    area: row.area ?? "",
    since: row.established_year ?? 0,
    verified: row.verification === "approved",
    about: row.about ?? "",
    responseTime: row.response_time ?? "",
    logo: row.logo,
    roles: row.roles,
    whatsapp: row.whatsapp,
  };
}

function toListing(row: ListingRow): Listing {
  const days = Math.floor(
    (Date.now() - new Date(row.updated_at).getTime()) / 86_400_000,
  );
  return {
    id: row.id,
    slug: row.slug,
    name: row.title,
    synonyms: row.chemical.synonyms,
    // Listings not yet sorted to a chemical have no real CAS number.
    cas: row.chemical.cas === "UNSORTED" ? "" : row.chemical.cas,
    category: row.category.name,
    grade: row.grade ?? "",
    purity: row.purity ?? "",
    gravity: String(parseGravity(row.gravity ?? row.density) ?? ""),
    // Only a real density (0.720); a gravity typed in the density box is not one.
    density: isDensity(row.density) ? (row.density ?? "") : "",
    flashPoint: row.flash_point ?? "",
    waterContent: row.water_content ?? "",
    distillationRange: row.distillation_range ?? "",
    form: row.form ?? "",
    packaging: formatPacks(readPacks(row.pack_options)) || (row.packaging ?? ""),
    moq:
      formatMoq(row.moq_quantity === null || row.moq_quantity === undefined ? null : Number(row.moq_quantity), row.moq_unit ?? null) ||
      (row.moq ?? ""),
    origin: row.origin ?? "",
    company: toCompany(row.company),
    price: row.price === null ? null : Number(row.price),
    priceUnit: row.price_unit,
    sample: row.sample_available,
    images: (row.images ?? []).map(photoUrl),
    documents: row.documents.map((d) => d.kind),
    documentPaths: Object.fromEntries(
      row.documents
        .filter((d) => d.storage_path)
        .map((d) => [d.kind, d.storage_path as string]),
    ),
    updated: daysAgoLabel(days),
    description: row.description ?? "",
  };
}

function fromSample(item: sample.SampleListing): Listing {
  const { companySlug, updatedDaysAgo, ...rest } = item;
  const company = sample.companies.find((c) => c.slug === companySlug);
  if (!company) throw new Error(`Sample listing ${item.slug} has no company`);
  return {
    density: "",
    gravity: "",
    flashPoint: "",
    waterContent: "",
    distillationRange: "",
    documentPaths: {},
    images: [],
    ...rest,
    id: item.slug,
    company: { ...company, id: company.slug },
    updated: daysAgoLabel(updatedDaysAgo),
  };
}

function fail(context: string, message: string): never {
  throw new Error(`Could not load ${context}: ${message}`);
}

// ---------------------------------------------------------------------------
// Queries. Each result is cached for a few minutes and shared by all visitors.
// ---------------------------------------------------------------------------

export async function searchListings(filters: SearchFilters = {}): Promise<Listing[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings");

  const q = filters.q?.trim() ?? "";
  const category = filters.category ?? "";
  const city = filters.city ?? "";

  const db = publicSupabase();
  if (!db) {
    const needle = q.toLowerCase();
    return sample.listings
      .map(fromSample)
      .filter(
        (l) =>
          (!category || l.category === category) &&
          (!city || l.company.city === city) &&
          (!needle ||
            [l.name, l.cas, ...l.synonyms].some((f) =>
              f.toLowerCase().includes(needle),
            )),
      );
  }

  const { data, error } = await db
    .rpc("search_listings", { q, category_name: category, city_name: city })
    .select(LISTING_COLUMNS)
    .limit(100);
  if (error) fail("listings", error.message);
  return (data as unknown as ListingRow[]).map(toListing);
}

export async function getRecentListings(limit: number): Promise<Listing[]> {
  const all = await searchListings();
  return all.slice(0, limit);
}

export async function getListing(slug: string): Promise<Listing | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings");

  const db = publicSupabase();
  if (!db) {
    const found = sample.listings.find((l) => l.slug === slug);
    return found ? fromSample(found) : null;
  }

  const { data, error } = await db
    .from("listings")
    .select(LISTING_COLUMNS)
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();
  if (error) fail("listing", error.message);
  return data ? toListing(data as unknown as ListingRow) : null;
}

export async function getCompany(slug: string): Promise<Company | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("companies");

  const db = publicSupabase();
  if (!db) {
    const found = sample.companies.find((c) => c.slug === slug);
    return found ? { ...found, id: found.slug } : null;
  }

  const { data, error } = await db
    .from("companies")
    .select(COMPANY_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();
  if (error) fail("company", error.message);
  return data ? toCompany(data as CompanyRow) : null;
}

export async function getListingsByCompany(slug: string): Promise<Listing[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings");

  const db = publicSupabase();
  if (!db) {
    return sample.listings.filter((l) => l.companySlug === slug).map(fromSample);
  }

  const { data, error } = await db
    .from("listings")
    .select(LISTING_COLUMNS)
    .eq("status", "active")
    .eq("company.slug", slug)
    .order("updated_at", { ascending: false });
  if (error) fail("company listings", error.message);
  return (data as unknown as ListingRow[]).map(toListing);
}

export async function getCategories(): Promise<CategoryCount[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings");

  const db = publicSupabase();
  if (!db) {
    return sample.categories.map((name) => ({
      name,
      count: sample.listings.filter((l) => l.category === name).length,
    }));
  }

  const { data, error } = await db
    .from("categories")
    .select("name, listings(count)")
    .eq("listings.status", "active")
    .order("position");
  if (error) fail("categories", error.message);
  return (data as unknown as { name: string; listings: { count: number }[] }[])
    .map((row) => ({ name: row.name, count: row.listings[0]?.count ?? 0 }))
    // "Other" holds unsorted posts; only show it when there are some.
    .filter((c) => c.name !== "Other" || c.count > 0);
}

export type Supplier = { company: Company; products: string[] };

/** Companies that have at least one visible listing, verified ones first. */
export async function getSuppliers(): Promise<Supplier[]> {
  const bySlug = new Map<string, Supplier>();
  for (const listing of await searchListings()) {
    const entry = bySlug.get(listing.company.slug) ?? {
      company: listing.company,
      products: [],
    };
    entry.products.push(listing.name);
    bySlug.set(listing.company.slug, entry);
  }
  return [...bySlug.values()].sort(
    (a, b) =>
      Number(b.company.verified) - Number(a.company.verified) ||
      b.products.length - a.products.length,
  );
}
