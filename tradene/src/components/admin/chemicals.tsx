"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";
import {
  Panel,
  StatusPill,
  TableState,
  must,
  smallInputClass,
  smallPrimaryClass,
  tableClass,
  tdClass,
  thClass,
  useLoad,
} from "./shared";

type Tier = "open" | "restricted" | "banned";

type Chemical = {
  id: string;
  name: string;
  cas: string;
  synonyms: string[];
  tier: Tier;
  required_license_type_id: string | null;
};

type LicenceType = { id: string; name: string };

const tiers: Tier[] = ["open", "restricted", "banned"];

async function loadChemicals(db: SupabaseClient, search: string) {
  let query = db
    .from("chemicals")
    .select("id, name, cas, synonyms, tier, required_license_type_id")
    .order("name")
    .limit(200);
  const term = search.trim().replace(/[%,()]/g, "");
  if (term) query = query.or(`name.ilike.%${term}%,cas.ilike.%${term}%`);
  const [chemicals, types] = await Promise.all([
    query,
    db.from("license_types").select("id, name").order("name"),
  ]);
  return {
    chemicals: must(chemicals) as Chemical[],
    types: must(types) as LicenceType[],
  };
}

export function Chemicals() {
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const { data, error, reload } = useLoad((db) => loadChemicals(db, applied), applied);
  // Unsaved edits per chemical id.
  const [edits, setEdits] = useState<Record<string, { tier: Tier; licence: string }>>({});
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const types = data?.types ?? [];

  async function save(chemical: Chemical) {
    const db = browserSupabase();
    const edit = edits[chemical.id];
    if (!db || !edit) return;
    if (edit.tier === "restricted" && !edit.licence) {
      setActionError(`Choose the licence required for ${chemical.name}.`);
      return;
    }
    setBusy(true);
    setActionError("");
    const { error: failure } = await db
      .from("chemicals")
      .update({
        tier: edit.tier,
        required_license_type_id: edit.tier === "restricted" ? edit.licence : null,
      })
      .eq("id", chemical.id);
    if (failure) {
      setActionError(`Could not update ${chemical.name}. ${failure.message}`);
    } else {
      setEdits((current) => {
        const next = { ...current };
        delete next[chemical.id];
        return next;
      });
    }
    setBusy(false);
    reload();
  }

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    const tier = text("tier") as Tier;
    if (tier === "restricted" && !text("licence")) {
      setActionError("Choose the licence a restricted chemical requires.");
      return;
    }
    setBusy(true);
    setActionError("");
    const { error: failure } = await db.from("chemicals").insert({
      name: text("name"),
      cas: text("cas"),
      synonyms: text("synonyms")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      tier,
      required_license_type_id: tier === "restricted" ? text("licence") : null,
    });
    if (failure) {
      setActionError(
        failure.code === "23505"
          ? "A chemical with that CAS number already exists."
          : `Could not add the chemical. ${failure.message}`,
      );
    } else {
      formElement.reset();
    }
    setBusy(false);
    reload();
  }

  return (
    <Panel
      title="Chemicals"
      description="Open: anyone can see and list. Restricted: only holders of the required licence. Banned: nobody."
      actions={
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setApplied(search);
          }}
          className="flex gap-2"
        >
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name or CAS number"
            aria-label="Search chemicals"
            className={`w-52 ${smallInputClass}`}
          />
          <button type="submit" className={smallPrimaryClass}>
            Search
          </button>
        </form>
      }
    >
      {actionError && <p className="px-4 pt-3 text-sm text-danger">{actionError}</p>}
      <TableState
        loading={data === null && !error}
        error={error}
        empty={data?.chemicals.length === 0 && "No chemicals match."}
      />
      {data && data.chemicals.length > 0 && (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>Chemical</th>
                <th className={thClass}>CAS</th>
                <th className={thClass}>Current</th>
                <th className={thClass}>Tier</th>
                <th className={thClass}>Required licence</th>
                <th className={thClass} />
              </tr>
            </thead>
            <tbody>
              {data.chemicals.map((chemical) => {
                const edit = edits[chemical.id];
                const tier = edit?.tier ?? chemical.tier;
                const licence = edit?.licence ?? chemical.required_license_type_id ?? "";
                const change = (next: Partial<{ tier: Tier; licence: string }>) =>
                  setEdits({ ...edits, [chemical.id]: { tier, licence, ...next } });
                return (
                  <tr key={chemical.id}>
                    <td className={tdClass}>
                      <p className="font-medium text-ink">{chemical.name}</p>
                      {chemical.synonyms.length > 0 && (
                        <p className="text-muted">{chemical.synonyms.join(", ")}</p>
                      )}
                    </td>
                    <td className={`${tdClass} whitespace-nowrap font-mono text-[13px]`}>
                      {chemical.cas}
                    </td>
                    <td className={tdClass}>
                      <StatusPill value={chemical.tier} />
                    </td>
                    <td className={tdClass}>
                      <select
                        aria-label={`Tier for ${chemical.name}`}
                        value={tier}
                        onChange={(event) => change({ tier: event.target.value as Tier })}
                        className={`capitalize ${smallInputClass}`}
                      >
                        {tiers.map((option) => (
                          <option key={option}>{option}</option>
                        ))}
                      </select>
                    </td>
                    <td className={tdClass}>
                      {tier === "restricted" ? (
                        <select
                          aria-label={`Licence required for ${chemical.name}`}
                          value={licence}
                          onChange={(event) => change({ licence: event.target.value })}
                          className={`max-w-56 ${smallInputClass}`}
                        >
                          <option value="">Choose a licence</option>
                          {types.map((type) => (
                            <option key={type.id} value={type.id}>
                              {type.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className={`${tdClass} text-right`}>
                      {edit && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => save(chemical)}
                          className={smallPrimaryClass}
                        >
                          Save
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <form onSubmit={add} className="flex flex-wrap items-end gap-3 bg-surface px-4 py-4">
        <p className="w-full text-sm font-medium text-ink">Add a chemical</p>
        <label className="text-sm">
          <span className="block text-muted">Name</span>
          <input name="name" required maxLength={160} className={`mt-1 w-56 ${smallInputClass}`} />
        </label>
        <label className="text-sm">
          <span className="block text-muted">CAS number</span>
          <input
            name="cas"
            required
            pattern="[0-9]{2,7}-[0-9]{2}-[0-9]"
            title="A CAS number such as 1310-73-2"
            className={`mt-1 w-36 font-mono ${smallInputClass}`}
          />
        </label>
        <label className="text-sm">
          <span className="block text-muted">Other names (comma separated)</span>
          <input name="synonyms" className={`mt-1 w-64 ${smallInputClass}`} />
        </label>
        <label className="text-sm">
          <span className="block text-muted">Tier</span>
          <select name="tier" defaultValue="open" className={`mt-1 capitalize ${smallInputClass}`}>
            {tiers.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-muted">Licence (if restricted)</span>
          <select name="licence" defaultValue="" className={`mt-1 max-w-56 ${smallInputClass}`}>
            <option value="">None</option>
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={busy} className={smallPrimaryClass}>
          Add chemical
        </button>
      </form>
    </Panel>
  );
}
