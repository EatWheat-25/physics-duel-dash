// Reads a seller's free-text product name and description and works out the
// chemical and specification from it. Plain rules only: word lists for the
// chemical, patterns for the numbers. Anything it cannot place is left empty
// for the seller (or staff) to fill in.

import { parseGravity } from "./supply";

export type ParseChemical = {
  id: string;
  name: string;
  cas: string;
  synonyms: string[];
  category_id: string | null;
};

export type SpecKey =
  | "purity"
  | "gravity"
  | "density"
  | "flash_point"
  | "water_content"
  | "distillation_range"
  | "grade"
  | "packaging"
  | "moq"
  | "origin";

export type ParsedListing = {
  chemicalId: string | null;
  /** How the chemical was recognised, shown to the seller. */
  matchedBy: "cas" | "name" | "spelling" | null;
  specs: Partial<Record<SpecKey, string>>;
  price: number | null;
  priceUnit: "kg" | "MT" | "litre" | null;
  sample: boolean;
};

export const UNSORTED_CAS = "UNSORTED";

function normalize(text: string) {
  return ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
}

// Edit distance, allowing one swap of neighbouring letters ("toulene").
function distance(a: string, b: string) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

function matchChemical(
  title: string,
  description: string,
  chemicals: ParseChemical[],
): Pick<ParsedListing, "chemicalId" | "matchedBy"> {
  const candidates = chemicals.filter((c) => c.cas !== UNSORTED_CAS);

  // 1. A CAS number anywhere wins.
  const cas = `${title} ${description}`.match(/\b\d{2,7}-\d{2}-\d\b/g) ?? [];
  for (const number of cas) {
    const hit = candidates.find((c) => c.cas === number);
    if (hit) return { chemicalId: hit.id, matchedBy: "cas" };
  }

  // 2. A name or known spelling, as whole words. The name field counts before
  //    the description, and longer names before shorter ones ("Solvent
  //    Naphtha" before "Naphtha"). Very short names ("EE", "IPA") only count
  //    in the product name, where they are unlikely to mean something else.
  const terms = candidates.flatMap((c) =>
    [c.name, ...c.synonyms].map((term) => ({ id: c.id, term: normalize(term) })),
  );
  terms.sort((a, b) => b.term.length - a.term.length);
  const inTitle = normalize(title);
  const inDescription = normalize(description);
  for (const { id, term } of terms) {
    if (term.trim().length < 2) continue;
    if (inTitle.includes(term)) return { chemicalId: id, matchedBy: "name" };
  }
  for (const { id, term } of terms) {
    if (term.trim().length <= 3) continue;
    if (inDescription.includes(term)) return { chemicalId: id, matchedBy: "name" };
  }

  // 3. Close spellings in the product name: one or two letters off.
  const words = inTitle.trim().split(" ").filter(Boolean);
  const phrases = [
    ...words,
    ...words.slice(0, -1).map((w, i) => `${w} ${words[i + 1]}`),
  ].filter((p) => p.length >= 5);
  let best: { id: string; score: number } | null = null;
  for (const { id, term } of terms) {
    const target = term.trim();
    if (target.length < 5) continue;
    const allowed = target.length >= 9 ? 2 : 1;
    for (const phrase of phrases) {
      const score = distance(phrase, target);
      if (score <= allowed && (!best || score < best.score)) best = { id, score };
    }
  }
  if (best) return { chemicalId: best.id, matchedBy: "spelling" };

  return { chemicalId: null, matchedBy: null };
}

const COUNTRIES: [RegExp, string][] = [
  [/\bsouth\s*korea|\bkorea/i, "South Korea"],
  [/\bchina\b|\bchinese\b/i, "China"],
  [/\buae\b|\bdubai\b|\bemirates\b/i, "UAE"],
  [/\btaiwan/i, "Taiwan"],
  [/\bsaudi/i, "Saudi Arabia"],
  [/\bindia\b|\bindian\b/i, "India"],
  [/\bmalaysia/i, "Malaysia"],
  [/\bthailand\b/i, "Thailand"],
  [/\bsingapore\b/i, "Singapore"],
  [/\bjapan/i, "Japan"],
  [/\bgerman/i, "Germany"],
  [/\b(usa|america)\b/i, "USA"],
  [/\biran\b/i, "Iran"],
  [/\b(local|pakistan)\b/i, "Pakistan"],
];

function unitOf(raw: string | undefined): ParsedListing["priceUnit"] {
  if (!raw) return null;
  const unit = raw.toLowerCase();
  if (/^(mt|ton|tons|tonne|tonnes)$/.test(unit)) return "MT";
  if (/^(l|ltr|ltrs|litre|litres|liter|liters)$/.test(unit)) return "litre";
  return "kg";
}

const number = String.raw`(-?\d+(?:\.\d+)?)`;

export function parseListing(
  title: string,
  description: string,
  chemicals: ParseChemical[],
): ParsedListing {
  const specs: ParsedListing["specs"] = {};
  // Matched pieces are blanked out so the guesses at the end don't reuse them.
  let text = `${title}\n${description}`;
  const take = (pattern: RegExp): RegExpMatchArray | null => {
    const match = text.match(pattern);
    if (match) text = text.replace(match[0], " ".repeat(match[0].length));
    return match;
  };

  // Price: "Rs 310/kg", "PKR 96,000 per MT", "310 rs per kg", "Rs. 189".
  let price: number | null = null;
  let priceUnit: ParsedListing["priceUnit"] = null;
  const priceMatch =
    take(/(?:rs\.?|pkr|rupees?)\s*([\d,]+(?:\.\d+)?)\s*(?:\/|per|a)?\s*-?\s*(kg|kgs|ltr|ltrs|litres?|liters?|l|mt|tons?|tonnes?)?\b/i) ??
    take(/([\d,]+(?:\.\d+)?)\s*(?:rs\.?|pkr|rupees?)?\s*(?:\/|per)\s*(kg|ltr|ltrs|litres?|liters?|mt|tons?|tonnes?)\b/i);
  if (priceMatch) {
    const value = Number(priceMatch[1].replace(/,/g, ""));
    if (value > 0) {
      price = value;
      priceUnit = unitOf(priceMatch[2]) ?? "kg";
    }
  }

  const water = take(
    new RegExp(String.raw`(?:water|moisture|h2o)(?:\s*content)?\s*[:=\-]?\s*(?:max\.?\s*)?${number}\s*%?`, "i"),
  );
  if (water) specs.water_content = `${water[1]}%`;

  const flash = take(
    new RegExp(String.raw`(?:flash\s*point|flash\s*pt|flash|\bf\.?\s?p\.?)\s*[:=]?\s*(?:min\.?\s*)?${number}\s*(?:°|º|deg|degree)?\s*c?\b`, "i"),
  );
  if (flash) specs.flash_point = `${flash[1]} °C`;

  // Gravity is a whole number (720); density is the same in g/cm³ (0.720).
  const gravity = take(
    /(?:specific\s*gravity|sp\.?\s*gr\.?|\bs\.?\s?g\b\.?|gravity|\bgr\.?)\s*[:=\-]?\s*(\d,\d{3}|\d{3,4})(?![\d.,])/i,
  );
  // Also "780 gravity" / "780 gr", the way it is often written in Pakistan.
  const gravityAfter =
    gravity ?? take(/(?<![\d.,])(\d,\d{3}|\d{3,4})\s*(?:specific\s*gravity|gravity|grav\.?|gr\b\.?)/i);
  if (gravityAfter && parseGravity(gravityAfter[1])) specs.gravity = String(parseGravity(gravityAfter[1]));

  const density = take(
    /(?:density|specific\s*gravity|sp\.?\s*gr\.?|\bs\.?\s?g\b\.?|gravity)\s*[:=\-]?\s*(\d?\.\d{2,4})\s*(g\s*\/?\s*(?:ml|cm3|cm³|cc)|kg\s*\/\s*l)?/i,
  );
  if (density) specs.density = density[2] ? `${density[1]} ${density[2].replace(/\s+/g, "")}` : density[1];

  // Percentages that are not purity: aromatic content ("Aromatics: 11%") and
  // distillation points ("20% recovered by 200 °C"). Set aside first.
  take(/aromatics?(?:\s*content)?\s*[:=\-]?\s*(?:max\.?\s*)?\d+(?:\.\d+)?\s*%/i);
  take(/\d+(?:\.\d+)?\s*%\s*(?:vol\.?\s*)?(?:recovered|evaporated|distilled)\b/i);

  const purity =
    take(new RegExp(String.raw`(?:purity|assay|content|pure|strength)\s*[:=\-]?\s*(?:min\.?\s*)?(\d{2,3}(?:\.\d+)?)\s*%?`, "i")) ??
    take(/(\d{2,3}(?:\.\d+)?)\s*(?:%|pct|percent)/i);
  if (purity && Number(purity[1]) > 0 && Number(purity[1]) <= 100) specs.purity = `${purity[1]}%`;

  const distillation = take(
    /(?:distillation|boiling\s*range|ibp)[^\d\n]{0,20}(\d{2,3}(?:\.\d+)?)\s*(?:°c|c)?\s*(?:-|–|to)\s*(?:fbp\s*)?(\d{2,3}(?:\.\d+)?)/i,
  );
  if (distillation) specs.distillation_range = `${distillation[1]}–${distillation[2]} °C`;

  const moq = take(/(?:moq|min(?:imum)?\.?\s*order(?:\s*qty|\s*quantity)?)\s*[:=\-]?\s*([^\n,;]{1,30})/i);
  if (moq) specs.moq = moq[1].trim().replace(/[.\s]+$/, "");

  const packaging =
    take(/(\d+(?:\.\d+)?)\s*(kg|kgs|ltr|ltrs|litres?|liters?|l)\s*(drums?|cans?|jerry\s*cans?|bags?|carboys?|containers?|bottles?|ibc)\b/i) ??
    take(/\b(ibc(?:\s*tank)?|iso\s*tank|tankers?|bulk|drums?|jerry\s*cans?|carboys?)\b/i);
  if (packaging) {
    specs.packaging = packaging[3]
      ? `${packaging[1]} ${/^k/i.test(packaging[2]) ? "kg" : "L"} ${packaging[3].toLowerCase().replace(/s$/, "")}`
      : packaging[1].replace(/\b\w/g, (c) => c.toUpperCase());
  }

  const grade =
    take(/\b(industrial|technical|tech|pharma(?:ceutical)?|food|usp|bp|ar|lab(?:oratory)?|cosmetic|reagent|commercial)\s*grade\b/i) ??
    take(/\bgrade\s*[:\-]?\s*(i{1,3}|[a-z0-9]+)\b/i);
  if (grade) {
    const value = grade[1];
    specs.grade = /^(i{1,3}|\d)$/i.test(value)
      ? `Grade ${value.toUpperCase()}`
      : value[0].toUpperCase() + value.slice(1).toLowerCase();
  }

  for (const [pattern, country] of COUNTRIES) {
    if (pattern.test(text)) {
      specs.origin = country;
      break;
    }
  }

  // Numbers with no label: 90–100 with a decimal is almost always purity,
  // 0.6–1.6 is almost always density. CAS numbers are skipped.
  const loose = text.replace(/\b\d{2,7}-\d{2}-\d\b/g, " ").match(/(?<![\d.-])\d*\.\d+|(?<![\d.-])\d+(?![\d.])/g) ?? [];
  for (const raw of loose) {
    const value = Number(raw);
    if (!specs.purity && raw.includes(".") && value >= 90 && value <= 100) specs.purity = `${raw}%`;
    else if (!specs.density && raw.includes(".") && value >= 0.6 && value <= 1.6) specs.density = raw;
  }

  if (!specs.gravity && specs.density) {
    const fromDensity = parseGravity(specs.density);
    if (fromDensity) specs.gravity = String(fromDensity);
  }

  const sample = /\bsamples?\b(?!\s*(?:not|n\/a|unavailable))/i.test(`${title} ${description}`);

  return { ...matchChemical(title, description, chemicals), specs, price, priceUnit, sample };
}
