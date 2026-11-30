// Demands: what buyers want to buy. The public board reads the demand_board
// view, which hides the price and budget when the buyer chose to.
// Server only; the browser forms use demand-format.

import { cacheLife, cacheTag } from "next/cache";
import { publicSupabase } from "./supabase";
import type { Demand, DemandUnit } from "./demand-format";

export * from "./demand-format";

type DemandRow = {
  id: string;
  title: string;
  details: string | null;
  quantity: number | null;
  unit: DemandUnit;
  target_price: number | null;
  budget: number | null;
  show_price: boolean;
  city: string | null;
  needed_by: string | null;
  repeat: "once" | "monthly";
  created_at: string;
  expires_at: string;
  buyer_company: string | null;
  buyer_slug: string | null;
  buyer_logo: string | null;
  offers: number | null;
};

function toDemand(row: DemandRow): Demand {
  return {
    id: row.id,
    title: row.title,
    details: row.details,
    quantity: row.quantity,
    unit: row.unit,
    targetPrice: row.target_price,
    budget: row.budget,
    showPrice: row.show_price,
    city: row.city,
    neededBy: row.needed_by,
    repeat: row.repeat,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    buyer:
      row.buyer_company && row.buyer_slug
        ? { name: row.buyer_company, slug: row.buyer_slug, logo: row.buyer_logo }
        : null,
    offers: row.offers ?? 0,
  };
}

/** Open demands, newest first. Empty until the demands migration has run. */
export async function getOpenDemands(): Promise<Demand[]> {
  "use cache";
  cacheLife("seconds");
  cacheTag("demands");

  const db = publicSupabase();
  if (!db) return [];
  const { data, error } = await db
    .from("demand_board")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return [];
  return (data as DemandRow[]).map(toDemand);
}

/** One open demand, or null if it is closed, expired or does not exist. */
export async function getDemand(id: string): Promise<Demand | null> {
  "use cache";
  cacheLife("seconds");
  cacheTag("demands");

  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = publicSupabase();
  if (!db) return null;
  const { data, error } = await db.from("demand_board").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return toDemand(data as DemandRow);
}
