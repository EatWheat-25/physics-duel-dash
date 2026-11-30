"use client";

// Listings whose chemical could not be recognised from the seller's text.
// Staff pick the right chemical; optionally the spelling the seller used is
// remembered so the next post written the same way is sorted automatically.

import Link from "next/link";
import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";
import { UNSORTED_CAS } from "@/lib/parse-listing";
import {
  Panel,
  TableState,
  dateLabel,
  must,
  smallInputClass,
  smallPrimaryClass,
  tableClass,
  tdClass,
  thClass,
  useLoad,
} from "./shared";

type Chemical = {
  id: string;
  name: string;
  cas: string;
  synonyms: string[];
  category_id: string | null;
};

type Row = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  updated_at: string;
  company: { name: string } | null;
};

async function load(db: SupabaseClient) {
  const [rows, chemicals] = await Promise.all([
    db
      .from("listings")
      .select(
        "id, slug, title, description, updated_at, company:companies(name), chemical:chemicals!inner(cas)",
      )
      .eq("chemical.cas", UNSORTED_CAS)
      .neq("status", "removed")
      .order("updated_at", { ascending: false })
      .limit(200),
    db.from("chemicals").select("id, name, cas, synonyms, category_id").order("name"),
  ]);
  return {
    rows: must(rows) as unknown as Row[],
    chemicals: (must(chemicals) as Chemical[]).filter((c) => c.cas !== UNSORTED_CAS),
  };
}

export function Unsorted() {
  const { data, error, reload } = useLoad(load);

  return (
    <Panel
      title="Unsorted listings"
      description="Posts whose chemical was not recognised from the seller's text. They are live under Other. Pick the chemical to file them properly."
    >
      <TableState
        loading={data === null && !error}
        error={error}
        empty={data?.rows.length === 0 && "Nothing to sort. Every listing has a chemical."}
      />
      {data && data.rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>Seller wrote</th>
                <th className={thClass}>Seller</th>
                <th className={thClass}>Posted</th>
                <th className={thClass}>File as</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <SortRow key={row.id} row={row} chemicals={data.chemicals} onDone={reload} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function SortRow({
  row,
  chemicals,
  onDone,
}: {
  row: Row;
  chemicals: Chemical[];
  onDone: () => void;
}) {
  const [chemicalId, setChemicalId] = useState("");
  const [spelling, setSpelling] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function save() {
    const db = browserSupabase();
    const chemical = chemicals.find((c) => c.id === chemicalId);
    if (!db || !chemical) return;
    setBusy(true);
    setFailure("");
    const update: Record<string, string> = { chemical_id: chemical.id };
    if (chemical.category_id) update.category_id = chemical.category_id;
    const moved = await db.from("listings").update(update).eq("id", row.id);
    if (moved.error) {
      setFailure(moved.error.message);
      setBusy(false);
      return;
    }
    const word = spelling.trim();
    const known = [chemical.name, ...chemical.synonyms].map((s) => s.toLowerCase());
    if (word && !known.includes(word.toLowerCase())) {
      const learned = await db
        .from("chemicals")
        .update({ synonyms: [...chemical.synonyms, word] })
        .eq("id", chemical.id);
      if (learned.error) setFailure(`Filed, but the spelling was not saved. ${learned.error.message}`);
    }
    setBusy(false);
    onDone();
  }

  return (
    <tr>
      <td className={tdClass}>
        <Link
          href={`/listing/${row.slug}`}
          target="_blank"
          className="font-medium text-ink hover:underline"
        >
          {row.title}
        </Link>
        {row.description && (
          <p className="mt-0.5 line-clamp-2 max-w-sm text-muted">{row.description}</p>
        )}
      </td>
      <td className={tdClass}>{row.company?.name ?? "—"}</td>
      <td className={`${tdClass} whitespace-nowrap`}>{dateLabel(row.updated_at)}</td>
      <td className={tdClass}>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={chemicalId}
            onChange={(e) => setChemicalId(e.target.value)}
            className={`${smallInputClass} w-56`}
            aria-label={`Chemical for ${row.title}`}
          >
            <option value="">Choose chemical</option>
            {chemicals.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            value={spelling}
            onChange={(e) => setSpelling(e.target.value)}
            placeholder="Remember spelling (optional)"
            aria-label="Spelling to remember"
            className={`${smallInputClass} w-52`}
          />
          <button
            type="button"
            disabled={!chemicalId || busy}
            onClick={save}
            className={smallPrimaryClass}
          >
            {busy ? "Saving…" : "File"}
          </button>
        </div>
        {failure && <p className="mt-1 text-xs text-danger">{failure}</p>}
      </td>
    </tr>
  );
}
