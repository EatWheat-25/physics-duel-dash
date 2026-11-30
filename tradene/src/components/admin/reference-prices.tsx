"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";
import {
  Panel,
  TableState,
  dateLabel,
  must,
  smallDangerClass,
  smallInputClass,
  smallPrimaryClass,
  tableClass,
  tdClass,
  thClass,
  useLoad,
} from "./shared";

type Entry = {
  id: string;
  price: number;
  currency: string;
  unit: string;
  market: string;
  source: string;
  observed_on: string;
  chemical: { name: string; cas: string } | null;
};

type ChemicalOption = { id: string; name: string; cas: string };

const currencies = ["USD", "PKR", "CNY", "EUR"];
const units = ["MT", "kg"];

async function load(db: SupabaseClient) {
  const [entries, chemicals] = await Promise.all([
    db
      .from("reference_prices")
      .select("id, price, currency, unit, market, source, observed_on, chemical:chemicals(name, cas)")
      .order("observed_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200),
    db.from("chemicals").select("id, name, cas").order("name").limit(1000),
  ]);
  return {
    entries: must(entries) as unknown as Entry[],
    chemicals: must(chemicals) as ChemicalOption[],
  };
}

export function ReferencePrices({ adminId }: { adminId: string }) {
  const { data, error, reload } = useLoad(load);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    setBusy(true);
    setActionError("");
    const { error: failure } = await db.from("reference_prices").insert({
      chemical_id: text("chemical"),
      price: Number(text("price")),
      currency: text("currency"),
      unit: text("unit"),
      market: text("market"),
      source: text("source"),
      observed_on: text("observed_on"),
      created_by: adminId,
    });
    if (failure) {
      setActionError(`Could not save the price. ${failure.message}`);
    } else {
      // Keep the chemical, basis and source so a weekly run of entries is quick.
      const price = formElement.elements.namedItem("price");
      if (price instanceof HTMLInputElement) price.value = "";
    }
    setBusy(false);
    reload();
  }

  async function remove(entry: Entry) {
    const db = browserSupabase();
    if (!db) return;
    setBusy(true);
    setActionError("");
    const { error: failure } = await db.from("reference_prices").delete().eq("id", entry.id);
    if (failure) setActionError(`Could not delete the entry. ${failure.message}`);
    setBusy(false);
    reload();
  }

  return (
    <Panel
      title="International reference prices"
      description="Shown on the public Market pages beside Tradene's own listing prices, with the source you give. The public site can take a few minutes to catch up."
    >
      <form onSubmit={add} className="flex flex-wrap items-end gap-3 border-b border-line bg-surface px-4 py-4">
        <label className="text-sm">
          <span className="block text-muted">Chemical</span>
          <select name="chemical" required defaultValue="" className={`mt-1 w-64 ${smallInputClass}`}>
            <option value="" disabled>
              Choose a chemical
            </option>
            {(data?.chemicals ?? []).map((chemical) => (
              <option key={chemical.id} value={chemical.id}>
                {chemical.name} ({chemical.cas})
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-muted">Price</span>
          <input
            name="price"
            type="number"
            required
            min="0.01"
            step="0.01"
            className={`mt-1 w-28 ${smallInputClass}`}
          />
        </label>
        <label className="text-sm">
          <span className="block text-muted">Currency</span>
          <select name="currency" defaultValue="USD" className={`mt-1 ${smallInputClass}`}>
            {currencies.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-muted">Per</span>
          <select name="unit" defaultValue="MT" className={`mt-1 ${smallInputClass}`}>
            {units.map((unit) => (
              <option key={unit}>{unit}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-muted">Basis</span>
          <input
            name="market"
            required
            maxLength={60}
            placeholder="FOB China"
            className={`mt-1 w-40 ${smallInputClass}`}
          />
        </label>
        <label className="text-sm">
          <span className="block text-muted">Source</span>
          <input
            name="source"
            required
            maxLength={120}
            placeholder="Where the figure came from"
            className={`mt-1 w-56 ${smallInputClass}`}
          />
        </label>
        <label className="text-sm">
          <span className="block text-muted">Date</span>
          <input name="observed_on" type="date" required className={`mt-1 ${smallInputClass}`} />
        </label>
        <button type="submit" disabled={busy} className={smallPrimaryClass}>
          Add price
        </button>
        {actionError && <p className="w-full text-sm text-danger">{actionError}</p>}
      </form>

      <TableState
        loading={data === null && !error}
        error={error}
        empty={data?.entries.length === 0 && "No reference prices entered yet."}
      />
      {data && data.entries.length > 0 && (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>Date</th>
                <th className={thClass}>Chemical</th>
                <th className={thClass}>Price</th>
                <th className={thClass}>Basis</th>
                <th className={thClass}>Source</th>
                <th className={thClass} />
              </tr>
            </thead>
            <tbody>
              {data.entries.map((entry) => (
                <tr key={entry.id}>
                  <td className={`${tdClass} whitespace-nowrap`}>{dateLabel(entry.observed_on)}</td>
                  <td className={tdClass}>
                    <p className="font-medium text-ink">{entry.chemical?.name ?? "—"}</p>
                    <p className="font-mono text-xs text-muted">CAS {entry.chemical?.cas ?? "—"}</p>
                  </td>
                  <td className={`${tdClass} whitespace-nowrap`}>
                    {entry.currency} {Number(entry.price).toLocaleString("en-US")} / {entry.unit}
                  </td>
                  <td className={tdClass}>{entry.market}</td>
                  <td className={tdClass}>{entry.source}</td>
                  <td className={`${tdClass} text-right`}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => remove(entry)}
                      className={smallDangerClass}
                    >
                      Delete
                    </button>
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
