// Gravity, packing and minimum order: how a product is measured and sold.
//
// In Pakistan's chemical trade "gravity" is the weight in kg of 1,000 litres,
// written as a whole number (MTT 720, toluene 867). Density is the same thing
// in g/cm³ (0.720). Sellers may type either; gravity is what buyers look for,
// so it is always shown, worked out from density when only density is given.

/** "720", "0.720", "0.72 g/cm3", "Gravity 725" → 720 (or 725). null if it is neither. */
export function parseGravity(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined) return null;
  const match = String(text).replace(/,/g, "").match(/\d*\.?\d+/);
  if (!match) return null;
  const value = Number(match[0]);
  if (value >= 100 && value <= 2500) return Math.round(value);
  if (value >= 0.1 && value <= 2.5) return Math.round(value * 1000);
  return null;
}

/** True when the text is a real density (0.720), not a gravity typed in the wrong box (720). */
export function isDensity(text: string | null | undefined) {
  if (!text) return false;
  const match = text.replace(/,/g, "").match(/\d*\.?\d+/);
  return Boolean(match && Number(match[0]) < 100);
}

// ---------------------------------------------------------------------------
// Packing

export const PACK_TYPES = ["bottle", "can", "drum", "tanker"] as const;
export type PackType = (typeof PACK_TYPES)[number];

export const PACK_UNITS = ["litre", "kg", "lb"] as const;
export type PackUnit = (typeof PACK_UNITS)[number];

export type PackOption = { type: PackType; size: number | null; unit: PackUnit };

export const PACK_INFO: Record<
  PackType,
  { label: string; plural: string; size: number | null; unit: PackUnit; hint: string }
> = {
  bottle: { label: "Bottle", plural: "bottles", size: 1, unit: "litre", hint: "Small quantities" },
  can: { label: "Can", plural: "cans", size: 20, unit: "litre", hint: "Usually 20 litres" },
  drum: { label: "Drum", plural: "drums", size: 215, unit: "litre", hint: "Usually 215 litres" },
  tanker: { label: "Tanker", plural: "tankers", size: null, unit: "litre", hint: "Bulk, by the tanker" },
};

const UNIT_SHORT: Record<PackUnit, string> = { litre: "L", kg: "kg", lb: "lb" };

const number = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 });

/** "Drum 215 L", "Can 20 kg", "Tanker". */
export function formatPack({ type, size, unit }: PackOption) {
  const label = PACK_INFO[type].label;
  return size ? `${label} ${number.format(size)} ${UNIT_SHORT[unit]}` : label;
}

/** "Drum 215 L · Tanker", or "" when there is none. */
export function formatPacks(options: PackOption[]) {
  return options.map(formatPack).join(" · ");
}

/** Accepts whatever the database holds and keeps only valid entries, in the usual order. */
export function readPacks(value: unknown): PackOption[] {
  if (!Array.isArray(value)) return [];
  const found = new Map<PackType, PackOption>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const { type, size, unit } = item as Record<string, unknown>;
    if (!PACK_TYPES.includes(type as PackType)) continue;
    found.set(type as PackType, {
      type: type as PackType,
      size: typeof size === "number" && size > 0 ? size : null,
      unit: PACK_UNITS.includes(unit as PackUnit) ? (unit as PackUnit) : "litre",
    });
  }
  return PACK_TYPES.filter((t) => found.has(t)).map((t) => found.get(t)!);
}

// ---------------------------------------------------------------------------
// Minimum order

export const MOQ_UNITS = ["kg", "MT", "litre", "bottle", "can", "drum", "tanker"] as const;
export type MoqUnit = (typeof MOQ_UNITS)[number];

/** "500 kg", "2 drums", "1 tanker". */
export function formatMoq(quantity: number | null, unit: string | null) {
  if (!quantity || !unit) return "";
  if (PACK_TYPES.includes(unit as PackType)) {
    const info = PACK_INFO[unit as PackType];
    return `${number.format(quantity)} ${quantity === 1 ? info.label.toLowerCase() : info.plural}`;
  }
  return `${number.format(quantity)} ${unit}`;
}
