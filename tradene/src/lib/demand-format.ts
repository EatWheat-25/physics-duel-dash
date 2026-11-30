// Demands shared by the server pages and the browser forms: the shape of a
// demand and how its numbers and dates are written.

export type DemandUnit = "kg" | "MT" | "litre";
export const demandUnits: DemandUnit[] = ["kg", "MT", "litre"];

export type Demand = {
  id: string;
  title: string;
  details: string | null;
  quantity: number | null;
  unit: DemandUnit;
  /** Rupees per unit; null when not given or hidden by the buyer. */
  targetPrice: number | null;
  /** Total rupees; null when not given or hidden by the buyer. */
  budget: number | null;
  showPrice: boolean;
  city: string | null;
  neededBy: string | null;
  repeat: "once" | "monthly";
  createdAt: string;
  expiresAt: string;
  buyer: { name: string; slug: string; logo: string | null } | null;
  offers: number;
};

// ---------------------------------------------------------------------------
// Formatting, shared by the server pages and the browser forms.
// ---------------------------------------------------------------------------

const rupees = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 });

export function formatRs(value: number) {
  return `Rs ${rupees.format(value)}`;
}

export function formatQuantity(quantity: number | null, unit: DemandUnit) {
  if (quantity === null) return null;
  return `${rupees.format(quantity)} ${unit}`;
}

/** "Rs 120 / kg", or null when the buyer gave no price or hid it. */
export function formatTargetPrice(demand: Pick<Demand, "targetPrice" | "unit">) {
  return demand.targetPrice === null ? null : `${formatRs(demand.targetPrice)} / ${demand.unit}`;
}

export function formatDate(day: string) {
  return new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** "today", "yesterday", "3 days ago". */
export function postedLabel(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

/** Public address of an offer photo stored in the offer-images bucket. */
export function offerPhotoUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/offer-images/${path}`;
}
