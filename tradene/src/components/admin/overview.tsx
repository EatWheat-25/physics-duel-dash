"use client";

import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Panel, useLoad } from "./shared";

async function count(
  db: SupabaseClient,
  table: string,
  filter?: [column: string, value: string],
) {
  let query = db.from(table).select("*", { count: "exact", head: true });
  if (filter) query = query.eq(filter[0], filter[1]);
  const { count: total, error } = await query;
  if (error) throw new Error(error.message);
  return total ?? 0;
}

async function loadOverview(db: SupabaseClient) {
  const [
    pendingCompanies,
    pendingLicences,
    companies,
    activeListings,
    users,
    conversations,
    restrictedChemicals,
  ] = await Promise.all([
    count(db, "companies", ["verification", "pending"]),
    count(db, "company_licenses", ["status", "pending"]),
    count(db, "companies"),
    count(db, "listings", ["status", "active"]),
    count(db, "profiles"),
    count(db, "conversations"),
    count(db, "chemicals", ["tier", "restricted"]),
  ]);
  return {
    pendingCompanies,
    pendingLicences,
    companies,
    activeListings,
    users,
    conversations,
    restrictedChemicals,
  };
}

export function Overview() {
  const { data, error } = useLoad(loadOverview);

  const queue = [
    {
      label: "Companies waiting for verification",
      value: data?.pendingCompanies,
      href: "/admin?tab=companies",
    },
    {
      label: "Licences waiting for review",
      value: data?.pendingLicences,
      href: "/admin?tab=licences",
    },
  ];
  const totals = [
    { label: "Registered users", value: data?.users },
    { label: "Companies", value: data?.companies },
    { label: "Active listings", value: data?.activeListings },
    { label: "Conversations", value: data?.conversations },
    { label: "Restricted chemicals", value: data?.restrictedChemicals },
  ];

  return (
    <>
      {error && <p className="text-sm text-danger">Could not load the overview: {error}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        {queue.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="flex items-center justify-between rounded-xl border border-line bg-white shadow-card p-5 hover:border-brand"
          >
            <div>
              <p className="text-sm text-body">{item.label}</p>
              <p className="mt-1 text-3xl font-semibold text-ink">{item.value ?? "–"}</p>
            </div>
            <span
              className={`rounded-sm px-2 py-1 text-xs font-medium ${
                item.value ? "bg-notice-tint text-notice" : "bg-brand-tint text-brand"
              }`}
            >
              {item.value ? "Needs review" : "All clear"}
            </span>
          </Link>
        ))}
      </div>

      <Panel title="Marketplace totals">
        <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-5">
          {totals.map((item) => (
            <div key={item.label} className="bg-white p-4">
              <dt className="text-sm text-muted">{item.label}</dt>
              <dd className="mt-1 text-2xl font-semibold text-ink">{item.value ?? "–"}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </>
  );
}
