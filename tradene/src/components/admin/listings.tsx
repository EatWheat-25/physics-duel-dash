"use client";

import Link from "next/link";
import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";
import {
  Filters,
  Panel,
  StatusPill,
  TableState,
  dateLabel,
  must,
  smallButtonClass,
  smallDangerClass,
  tableClass,
  tdClass,
  thClass,
  useLoad,
} from "./shared";

type Row = {
  id: string;
  slug: string;
  title: string;
  status: "draft" | "active" | "removed";
  price: number | null;
  price_unit: string;
  updated_at: string;
  company: { name: string } | null;
  chemical: { cas: string; tier: string } | null;
};

const filters = ["active", "draft", "removed", "all"] as const;

async function loadListings(db: SupabaseClient, filter: (typeof filters)[number]) {
  let query = db
    .from("listings")
    .select(
      "id, slug, title, status, price, price_unit, updated_at, company:companies(name), chemical:chemicals(cas, tier)",
    )
    .order("updated_at", { ascending: false })
    .limit(200);
  if (filter !== "all") query = query.eq("status", filter);
  return must(await query) as unknown as Row[];
}

export function Listings() {
  const [filter, setFilter] = useState<(typeof filters)[number]>("active");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const { data, error, reload } = useLoad((db) => loadListings(db, filter), filter);

  async function setStatus(row: Row, status: Row["status"]) {
    const db = browserSupabase();
    if (!db) return;
    setBusy(true);
    setActionError("");
    const { error: failure } = await db.from("listings").update({ status }).eq("id", row.id);
    if (failure) setActionError(`Could not update ${row.title}. ${failure.message}`);
    setBusy(false);
    reload();
  }

  return (
    <Panel
      title="Listings"
      description="Removing a listing hides it from everyone except its seller, who cannot restore it. The public site can take a few minutes to catch up."
      actions={<Filters options={filters} value={filter} onChange={setFilter} />}
    >
      {actionError && <p className="px-4 pt-3 text-sm text-danger">{actionError}</p>}
      <TableState
        loading={data === null && !error}
        error={error}
        empty={data?.length === 0 && `No ${filter === "all" ? "" : filter} listings.`}
      />
      {data && data.length > 0 && (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>Product</th>
                <th className={thClass}>Seller</th>
                <th className={thClass}>Chemical tier</th>
                <th className={thClass}>Price</th>
                <th className={thClass}>Updated</th>
                <th className={thClass}>Status</th>
                <th className={thClass} />
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.id}>
                  <td className={tdClass}>
                    <Link
                      href={`/listing/${row.slug}`}
                      target="_blank"
                      className="font-medium text-ink hover:text-brand"
                    >
                      {row.title}
                    </Link>
                    <p className="font-mono text-xs text-muted">CAS {row.chemical?.cas ?? "—"}</p>
                  </td>
                  <td className={tdClass}>{row.company?.name ?? "—"}</td>
                  <td className={tdClass}>
                    {row.chemical ? <StatusPill value={row.chemical.tier} /> : "—"}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap`}>
                    {row.price === null
                      ? "Hidden"
                      : `Rs ${Number(row.price).toLocaleString("en-US")} / ${row.price_unit}`}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap`}>{dateLabel(row.updated_at)}</td>
                  <td className={tdClass}>
                    <StatusPill value={row.status} />
                  </td>
                  <td className={`${tdClass} text-right`}>
                    {row.status === "removed" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setStatus(row, "active")}
                        className={smallButtonClass}
                      >
                        Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setStatus(row, "removed")}
                        className={smallDangerClass}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
