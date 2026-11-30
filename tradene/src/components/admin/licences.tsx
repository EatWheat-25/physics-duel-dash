"use client";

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
  smallInputClass,
  smallPrimaryClass,
  tableClass,
  tdClass,
  thClass,
  useLoad,
} from "./shared";

type Status = "pending" | "approved" | "rejected";

type Submission = {
  id: string;
  license_number: string | null;
  document_path: string | null;
  status: Status;
  expires_on: string | null;
  created_at: string;
  company: { name: string; verification: string } | null;
  type: { name: string } | null;
};

type LicenceType = { id: string; code: string; name: string; issuing_authority: string | null };

const filters = ["pending", "approved", "rejected", "all"] as const;

async function loadSubmissions(db: SupabaseClient, filter: (typeof filters)[number]) {
  let query = db
    .from("company_licenses")
    .select(
      "id, license_number, document_path, status, expires_on, created_at, company:companies(name, verification), type:license_types(name)",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (filter !== "all") query = query.eq("status", filter);
  return must(await query) as unknown as Submission[];
}

async function loadTypes(db: SupabaseClient) {
  return must(
    await db.from("license_types").select("id, code, name, issuing_authority").order("name"),
  ) as LicenceType[];
}

export function Licences({ adminId }: { adminId: string }) {
  return (
    <>
      <Submissions adminId={adminId} />
      <Types />
    </>
  );
}

function Submissions({ adminId }: { adminId: string }) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("pending");
  const [expiry, setExpiry] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const { data, error, reload } = useLoad((db) => loadSubmissions(db, filter), filter);

  async function decide(submission: Submission, status: Status) {
    const db = browserSupabase();
    if (!db) return;
    const expiresOn = expiry[submission.id] ?? submission.expires_on ?? "";
    if (status === "approved" && !expiresOn) {
      setActionError("Set the licence's expiry date before approving it.");
      return;
    }
    setBusy(true);
    setActionError("");
    const { error: failure } = await db
      .from("company_licenses")
      .update({
        status,
        expires_on: expiresOn || null,
        reviewed_by: adminId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", submission.id);
    if (failure) setActionError(`Could not save the decision. ${failure.message}`);
    setBusy(false);
    reload();
  }

  async function view(path: string) {
    const db = browserSupabase();
    if (!db) return;
    const { data: signed, error: failure } = await db.storage
      .from("verification")
      .createSignedUrl(path, 120);
    if (failure || !signed) {
      setActionError(`Could not open that file. ${failure?.message ?? ""}`);
      return;
    }
    window.open(signed.signedUrl, "_blank", "noopener");
  }

  return (
    <Panel
      title="Licence submissions"
      description="An approved, unexpired licence from a verified company unlocks the chemicals that require it."
      actions={<Filters options={filters} value={filter} onChange={setFilter} />}
    >
      {actionError && <p className="px-4 pt-3 text-sm text-danger">{actionError}</p>}
      <TableState
        loading={data === null && !error}
        error={error}
        empty={data?.length === 0 && `No ${filter === "all" ? "" : filter} licence submissions.`}
      />
      {data && data.length > 0 && (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>Company</th>
                <th className={thClass}>Licence</th>
                <th className={thClass}>Number</th>
                <th className={thClass}>Submitted</th>
                <th className={thClass}>Expires</th>
                <th className={thClass}>Status</th>
                <th className={thClass} />
              </tr>
            </thead>
            <tbody>
              {data.map((submission) => (
                <tr key={submission.id}>
                  <td className={tdClass}>
                    <p className="font-medium text-ink">{submission.company?.name ?? "—"}</p>
                    {submission.company && submission.company.verification !== "approved" && (
                      <p className="text-xs text-notice">Company not verified yet</p>
                    )}
                  </td>
                  <td className={tdClass}>{submission.type?.name ?? "—"}</td>
                  <td className={`${tdClass} font-mono text-[13px]`}>
                    {submission.license_number || "—"}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap`}>
                    {dateLabel(submission.created_at)}
                  </td>
                  <td className={tdClass}>
                    <input
                      type="date"
                      aria-label="Expiry date"
                      value={expiry[submission.id] ?? submission.expires_on ?? ""}
                      onChange={(event) =>
                        setExpiry({ ...expiry, [submission.id]: event.target.value })
                      }
                      className={smallInputClass}
                    />
                  </td>
                  <td className={tdClass}>
                    <StatusPill value={submission.status} />
                  </td>
                  <td className={tdClass}>
                    <div className="flex flex-wrap justify-end gap-2">
                      {submission.document_path && (
                        <button
                          type="button"
                          onClick={() => view(submission.document_path as string)}
                          className={smallButtonClass}
                        >
                          View file
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => decide(submission, "approved")}
                        className={smallPrimaryClass}
                      >
                        {submission.status === "approved" ? "Save" : "Approve"}
                      </button>
                      {submission.status !== "rejected" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => decide(submission, "rejected")}
                          className={smallDangerClass}
                        >
                          Reject
                        </button>
                      )}
                    </div>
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

function Types() {
  const { data, error, reload } = useLoad(loadTypes);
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
    const { error: failure } = await db.from("license_types").insert({
      code: text("code").toUpperCase(),
      name: text("name"),
      issuing_authority: text("issuing_authority") || null,
    });
    if (failure) {
      setActionError(
        failure.code === "23505"
          ? "A licence type with that code already exists."
          : `Could not add the licence type. ${failure.message}`,
      );
    } else {
      formElement.reset();
    }
    setBusy(false);
    reload();
  }

  return (
    <Panel
      title="Licence types"
      description="The kinds of licence Tradene recognises. A restricted chemical is tied to one of these."
    >
      <TableState
        loading={data === null && !error}
        error={error}
        empty={data?.length === 0 && "No licence types yet. Add the first one below."}
      />
      {data && data.length > 0 && (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>Code</th>
                <th className={thClass}>Name</th>
                <th className={thClass}>Issuing authority</th>
              </tr>
            </thead>
            <tbody>
              {data.map((type) => (
                <tr key={type.id}>
                  <td className={`${tdClass} font-mono text-[13px]`}>{type.code}</td>
                  <td className={tdClass}>{type.name}</td>
                  <td className={tdClass}>{type.issuing_authority || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form onSubmit={add} className="flex flex-wrap items-end gap-3 bg-surface px-4 py-4">
        <label className="text-sm">
          <span className="block text-muted">Code</span>
          <input name="code" required maxLength={20} className={`mt-1 w-28 ${smallInputClass}`} />
        </label>
        <label className="text-sm">
          <span className="block text-muted">Name</span>
          <input name="name" required maxLength={120} className={`mt-1 w-64 ${smallInputClass}`} />
        </label>
        <label className="text-sm">
          <span className="block text-muted">Issuing authority</span>
          <input
            name="issuing_authority"
            maxLength={120}
            className={`mt-1 w-64 ${smallInputClass}`}
          />
        </label>
        <button type="submit" disabled={busy} className={smallPrimaryClass}>
          Add licence type
        </button>
        {actionError && <p className="w-full text-sm text-danger">{actionError}</p>}
      </form>
    </Panel>
  );
}
