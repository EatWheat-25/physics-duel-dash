// Market price data for the public Market pages. Like data.ts, it reads from
// Supabase when configured and from the sample listings otherwise.

import { cacheLife, cacheTag } from "next/cache";
import { publicSupabase } from "./supabase";
import * as sample from "./sample-data";

/** One day's summary of Tradene listing prices for a chemical, in Rs per kg. */
export type MarketPoint = {
  day: string;
  low: number | null;
  high: number | null;
  average: number | null;
  suppliers: number;
};

export type ReferencePrice = {
  id: string;
  price: number;
  currency: string;
  unit: string;
  market: string;
  source: string;
  observedOn: string;
};

export type MarketRow = {
  cas: string;
  name: string;
  /** Oldest first. A point holds until the next one. */
  points: MarketPoint[];
  /** The latest point, when at least one supplier shows a price. */
  current: MarketPoint | null;
  /** Percent change in the average over the last 30 days, when known. */
  change30: number | null;
  latestReference: ReferencePrice | null;
};

const HISTORY_DAYS = 180;

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function toRow(
  cas: string,
  name: string,
  points: MarketPoint[],
  references: ReferencePrice[],
): MarketRow {
  const last = points.at(-1) ?? null;
  const current = last && last.suppliers > 0 && last.average !== null ? last : null;

  // The value in effect 30 days ago is the last point on or before that day.
  let change30: number | null = null;
  if (current) {
    const cutoff = isoDay(new Date(Date.now() - 30 * 86_400_000));
    const before = points.filter((p) => p.day <= cutoff && p.average !== null).at(-1);
    if (before?.average) {
      change30 = ((current.average! - before.average) / before.average) * 100;
    }
  }

  const latestReference =
    [...references].sort((a, b) => b.observedOn.localeCompare(a.observedOn))[0] ?? null;

  return { cas, name, points, current, change30, latestReference };
}

function sampleRows(): MarketRow[] {
  const today = isoDay(new Date());
  const byCas = new Map<string, { name: string; prices: number[]; sellers: Set<string> }>();
  for (const listing of sample.listings) {
    const entry = byCas.get(listing.cas) ?? {
      name: listing.name,
      prices: [],
      sellers: new Set<string>(),
    };
    if (listing.price !== null && listing.priceUnit !== "litre") {
      entry.prices.push(listing.priceUnit === "MT" ? listing.price / 1000 : listing.price);
      entry.sellers.add(listing.companySlug);
    }
    byCas.set(listing.cas, entry);
  }
  return [...byCas].map(([cas, entry]) => {
    const has = entry.prices.length > 0;
    const point: MarketPoint = {
      day: today,
      low: has ? Math.min(...entry.prices) : null,
      high: has ? Math.max(...entry.prices) : null,
      average: has ? entry.prices.reduce((a, b) => a + b, 0) / entry.prices.length : null,
      suppliers: entry.sellers.size,
    };
    return toRow(cas, entry.name, [point], []);
  });
}

type SnapshotRow = {
  day: string;
  low: number | null;
  high: number | null;
  average: number | null;
  suppliers: number;
  chemical: { name: string; cas: string };
};

type ReferenceRow = {
  id: string;
  price: number;
  currency: string;
  unit: string;
  market: string;
  source: string;
  observed_on: string;
  chemical: { name: string; cas: string };
};

function toReference(row: ReferenceRow): ReferencePrice {
  return {
    id: row.id,
    price: Number(row.price),
    currency: row.currency,
    unit: row.unit,
    market: row.market,
    source: row.source,
    observedOn: row.observed_on,
  };
}

const num = (value: number | null) => (value === null ? null : Number(value));

/** PostgREST's code for "this table is not in the database". */
function isMissingTable(error: { code?: string } | null) {
  return error?.code === "PGRST205";
}

/** Every chemical with price data, the most widely quoted first. */
export async function getMarketBoard(): Promise<MarketRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings", "market");

  const db = publicSupabase();
  let rows: MarketRow[];

  if (!db) {
    rows = sampleRows();
  } else {
    const since = isoDay(new Date(Date.now() - HISTORY_DAYS * 86_400_000));
    const [snapshots, references] = await Promise.all([
      db
        .from("market_snapshots")
        .select("day, low, high, average, suppliers, chemical:chemicals!inner(name, cas)")
        .gte("day", since)
        .order("day"),
      db
        .from("reference_prices")
        .select(
          "id, price, currency, unit, market, source, observed_on, chemical:chemicals!inner(name, cas)",
        )
        .gte("observed_on", since)
        .order("observed_on"),
    ]);
    // Before the market migration has been run the tables do not exist yet.
    // Show an empty board rather than taking the whole site down.
    if (isMissingTable(snapshots.error) || isMissingTable(references.error)) {
      console.warn("Market tables not found. Run supabase/migrations/0005_market.sql.");
      return [];
    }
    if (snapshots.error) throw new Error(`Could not load market prices: ${snapshots.error.message}`);
    if (references.error)
      throw new Error(`Could not load reference prices: ${references.error.message}`);

    const grouped = new Map<
      string,
      { name: string; points: MarketPoint[]; references: ReferencePrice[] }
    >();
    const entryFor = (chemical: { name: string; cas: string }) => {
      let entry = grouped.get(chemical.cas);
      if (!entry) {
        entry = { name: chemical.name, points: [], references: [] };
        grouped.set(chemical.cas, entry);
      }
      return entry;
    };
    for (const row of snapshots.data as unknown as SnapshotRow[]) {
      // Unsorted listings are a mix of products, not a market.
      if (row.chemical.cas === "UNSORTED") continue;
      entryFor(row.chemical).points.push({
        day: row.day,
        low: num(row.low),
        high: num(row.high),
        average: num(row.average),
        suppliers: row.suppliers,
      });
    }
    for (const row of references.data as unknown as ReferenceRow[]) {
      entryFor(row.chemical).references.push(toReference(row));
    }
    rows = [...grouped].map(([cas, entry]) =>
      toRow(cas, entry.name, entry.points, entry.references),
    );
  }

  return rows
    .filter((row) => row.current || row.latestReference)
    .sort(
      (a, b) =>
        (b.current?.suppliers ?? 0) - (a.current?.suppliers ?? 0) ||
        a.name.localeCompare(b.name),
    );
}

export async function getMarketChemical(
  cas: string,
): Promise<{ row: MarketRow; references: ReferencePrice[]; asOf: string } | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings", "market");

  const board = await getMarketBoard();
  const row = board.find((r) => r.cas === cas);
  if (!row) return null;

  const db = publicSupabase();
  const asOf = isoDay(new Date());
  if (!db) return { row, references: [], asOf };

  const { data, error } = await db
    .from("reference_prices")
    .select(
      "id, price, currency, unit, market, source, observed_on, chemical:chemicals!inner(name, cas)",
    )
    .eq("chemical.cas", cas)
    .order("observed_on", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not load reference prices: ${error.message}`);
  return {
    row,
    references: (data as unknown as ReferenceRow[]).map(toReference),
    asOf,
  };
}

// ---------------------------------------------------------------------------
// Formatting shared by the market pages
// ---------------------------------------------------------------------------

export function formatRupees(value: number) {
  return `Rs ${value.toLocaleString("en-US", {
    maximumFractionDigits: value < 100 ? 2 : 0,
  })}`;
}

const currencySymbols: Record<string, string> = { USD: "$", PKR: "Rs ", CNY: "¥", EUR: "€" };

export function formatReference(reference: ReferencePrice) {
  const symbol = currencySymbols[reference.currency] ?? `${reference.currency} `;
  return `${symbol}${reference.price.toLocaleString("en-US", { maximumFractionDigits: 2 })} / ${reference.unit}`;
}

export function shortDate(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function longDate(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
