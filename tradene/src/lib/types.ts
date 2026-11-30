export type PriceUnit = "kg" | "MT" | "litre";
export type DocumentKind = "SDS" | "COA" | "TDS";

export const businessTypes = [
  "Manufacturer",
  "Importer",
  "Exporter",
  "Distributor",
  "Trader",
  "Buyer",
] as const;

export type BusinessType = (typeof businessTypes)[number];

/** All of a company's business types, e.g. "Importer, Trader". */
export function businessTypeLabel(company: { role: string; roles?: string[] | null }) {
  return (company.roles?.length ? company.roles : [company.role]).join(", ");
}

export type Company = {
  /** Database id. Equals the slug when running on sample data. */
  id: string;
  slug: string;
  name: string;
  /** The main business type: the first of `roles`. */
  role: BusinessType;
  /** Every kind of business the company does. */
  roles?: BusinessType[];
  city: string;
  area: string;
  since: number;
  verified: boolean;
  about: string;
  responseTime: string;
  /** Storage path of the company logo, if any. */
  logo?: string | null;
  /** WhatsApp number in international digits (923001234567), if shared. */
  whatsapp?: string | null;
};

export type Listing = {
  /** Database id. Equals the slug when running on sample data. */
  id: string;
  slug: string;
  name: string;
  synonyms: string[];
  cas: string;
  category: string;
  grade: string;
  purity: string;
  /** Gravity as a whole number, e.g. "720". Worked out from density when only that was given. */
  gravity: string;
  /** Density as the seller typed it, e.g. "0.720". Empty when they gave gravity only. */
  density: string;
  flashPoint: string;
  waterContent: string;
  distillationRange: string;
  form: string;
  packaging: string;
  moq: string;
  origin: string;
  company: Company;
  /** Price in PKR. null means the seller has chosen to hide it. */
  price: number | null;
  priceUnit: PriceUnit;
  sample: boolean;
  documents: DocumentKind[];
  /** Photo addresses, cover photo first. Empty when the seller added none. */
  images: string[];
  /** Where each uploaded document is stored. Missing for sample data. */
  documentPaths: Partial<Record<DocumentKind, string>>;
  /** Ready-to-show label such as "3 days ago". */
  updated: string;
  description: string;
};

export type CategoryCount = { name: string; count: number };

export const cities = [
  "Lahore",
  "Karachi",
  "Faisalabad",
  "Islamabad",
  "Rawalpindi",
  "Gujranwala",
  "Sialkot",
  "Multan",
  "Peshawar",
  "Hyderabad",
  "Quetta",
] as const;

export const MAX_PHOTOS = 4;

/** Public address of a product photo stored in the listing-images bucket. */
export function photoUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/listing-images/${path}`;
}

/** The one specification shown on product cards: purity for pure solvents,
 *  gravity or flash point for petroleum cuts that have no purity. */
export function keySpec(listing: Listing) {
  if (listing.purity) return listing.purity;
  if (listing.gravity) return `Gravity ${listing.gravity}`;
  if (listing.flashPoint) return `Flash point ${listing.flashPoint}`;
  return "";
}

export function formatPrice(listing: Listing) {
  if (listing.price === null) return null;
  return `Rs ${listing.price.toLocaleString("en-US")}`;
}

export function daysAgoLabel(days: number) {
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "1 week ago";
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}
