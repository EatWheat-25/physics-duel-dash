"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { formatQuantity, postedLabel, type DemandUnit } from "@/lib/demand-format";
import { Notice, primaryButtonClass, secondaryButtonClass } from "./form";

type MyDemand = {
  id: string;
  title: string;
  quantity: number | null;
  unit: DemandUnit;
  status: "open" | "closed";
  created_at: string;
  expires_at: string;
  offers: number;
};

const smallButton = `${secondaryButtonClass} h-8 px-3 text-xs`;

/** When a demand opened again today should come off the board. */
function thirtyDaysFromNow() {
  return new Date(Date.now() + 30 * 86_400_000).toISOString();
}

/** The buyer's own demands in My account: offers so far, close, edit, delete. */
export function MyDemands() {
  const [demands, setDemands] = useState<MyDemand[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const db = browserSupabase();
    if (!db) return;
    const [list, counts] = await Promise.all([
      db
        .from("demands")
        .select("id, title, quantity, unit, status, created_at, expires_at")
        .order("created_at", { ascending: false }),
      db.rpc("my_demand_offer_counts"),
    ]);
    if (list.error) {
      // Before the demands migration has run.
      setUnavailable(true);
      return;
    }
    const offers = new Map<string, number>(
      ((counts.data ?? []) as { demand_id: string; offers: number }[]).map((c) => [c.demand_id, c.offers]),
    );
    setDemands(
      (list.data as Omit<MyDemand, "offers">[]).map((d) => ({ ...d, offers: offers.get(d.id) ?? 0 })),
    );
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    return () => clearTimeout(first);
  }, [load]);

  async function setStatus(id: string, status: "open" | "closed") {
    const db = browserSupabase();
    if (!db) return;
    setError("");
    // Opening it again also gives it another 30 days on the board.
    const change =
      status === "open"
        ? { status, expires_at: thirtyDaysFromNow() }
        : { status };
    const { error: failure } = await db.from("demands").update(change).eq("id", id);
    if (failure) return setError(`That did not work. ${failure.message}`);
    await load();
  }

  async function remove(demand: MyDemand) {
    if (!window.confirm(`Delete your demand for ${demand.title}? Offers you received stay in Messages.`)) return;
    const db = browserSupabase();
    if (!db) return;
    setError("");
    const { error: failure } = await db.from("demands").delete().eq("id", demand.id);
    if (failure) return setError(`It was not deleted. ${failure.message}`);
    await load();
  }

  if (unavailable) return null;

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">My demands</h2>
          <p className="text-sm text-muted">What you want to buy. Sellers reply with offers in Messages.</p>
        </div>
        <Link href="/demands/new" className={secondaryButtonClass}>
          + Post a demand
        </Link>
      </div>

      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {demands === null ? (
        <p className="mt-4 text-sm text-muted">Loading…</p>
      ) : demands.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-line-strong p-6 text-center">
          <p className="text-sm text-body">Need something? Post a demand and let sellers send you offers.</p>
          <Link href="/demands/new" className={`mt-3 ${primaryButtonClass}`}>
            Post a demand
          </Link>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-white">
          {demands.map((demand) => {
            const expired = demand.status === "open" && new Date(demand.expires_at) <= new Date();
            const live = demand.status === "open" && !expired;
            const quantity = formatQuantity(demand.quantity, demand.unit);
            return (
              <li key={demand.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    {live ? (
                      <Link href={`/demands/${demand.id}`} className="font-medium text-ink hover:underline">
                        {demand.title}
                      </Link>
                    ) : (
                      <span className="font-medium text-ink">{demand.title}</span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        live ? "bg-ink text-white" : "bg-surface text-muted"
                      }`}
                    >
                      {live ? "Open" : expired ? "Expired" : "Closed"}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {quantity && `${quantity} · `}Posted {postedLabel(demand.created_at)} ·{" "}
                    {demand.offers === 0 ? (
                      "No offers yet"
                    ) : (
                      <Link href="/messages" className="font-medium text-ink hover:underline">
                        {demand.offers === 1 ? "1 offer" : `${demand.offers} offers`}
                      </Link>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/demands/new?edit=${demand.id}`} className={smallButton}>
                    Edit
                  </Link>
                  {live ? (
                    <button type="button" onClick={() => setStatus(demand.id, "closed")} className={smallButton}>
                      Close
                    </button>
                  ) : (
                    <button type="button" onClick={() => setStatus(demand.id, "open")} className={smallButton}>
                      Open again
                    </button>
                  )}
                  <button type="button" onClick={() => remove(demand)} className={`${smallButton} text-danger`}>
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
