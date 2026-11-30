"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";
import { businessTypeLabel } from "@/lib/types";
import {
  Filters,
  Panel,
  StatusPill,
  TableState,
  dateLabel,
  must,
  smallButtonClass,
  smallDangerClass,
  smallPrimaryClass,
  tableClass,
  tdClass,
  thClass,
  useLoad,
} from "./shared";
import { AddCompany, GuestCompanyTools } from "./add-company";

type Verification = "pending" | "approved" | "rejected";

type CompanyRow = {
  id: string;
  slug: string;
  name: string;
  role: string;
  roles: string[] | null;
  city: string;
  area: string | null;
  ntn: string | null;
  about: string | null;
  established_year: number | null;
  verification: Verification;
  created_at: string;
  owner_id: string | null;
  whatsapp: string | null;
  ownerEmail: string;
  documents: { id: string; label: string; file_name: string; storage_path: string }[];
};

const filters = ["pending", "approved", "rejected", "unclaimed", "all"] as const;

async function loadCompanies(db: SupabaseClient, filter: (typeof filters)[number]) {
  let query = db
    .from("companies")
    .select(
      "id, slug, name, role, roles, city, area, ntn, about, established_year, verification, created_at, owner_id, whatsapp, documents:company_documents(id, label, file_name, storage_path)",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (filter === "unclaimed") query = query.is("owner_id", null);
  else if (filter !== "all") query = query.eq("verification", filter);
  const rows = must(await query) as unknown as Omit<CompanyRow, "ownerEmail">[];

  const ownerIds = rows.map((r) => r.owner_id).filter((id): id is string => Boolean(id));
  const emails = new Map<string, string>();
  if (ownerIds.length > 0) {
    const profiles = must(
      await db.from("profiles").select("id, email").in("id", ownerIds),
    ) as { id: string; email: string | null }[];
    for (const p of profiles) emails.set(p.id, p.email ?? "");
  }
  return rows.map((row) => ({
    ...row,
    ownerEmail: row.owner_id ? (emails.get(row.owner_id) ?? "") : "",
  }));
}

export function Companies() {
  const [filter, setFilter] = useState<(typeof filters)[number]>("pending");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [adding, setAdding] = useState(false);
  const { data, error, reload } = useLoad((db) => loadCompanies(db, filter), filter);

  async function setVerification(company: CompanyRow, next: Verification) {
    const db = browserSupabase();
    if (!db) return;
    setBusy(true);
    setActionError("");
    const { error: failure } = await db
      .from("companies")
      .update({ verification: next })
      .eq("id", company.id);
    if (failure) setActionError(`Could not update ${company.name}. ${failure.message}`);
    setBusy(false);
    reload();
  }

  async function viewDocument(path: string) {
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
      title="Companies"
      description="Check registration documents, then approve or reject. Add a company for a business that is not on Tradene yet."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Filters options={filters} value={filter} onChange={setFilter} />
          {!adding && (
            <button type="button" onClick={() => setAdding(true)} className={smallPrimaryClass}>
              Add company
            </button>
          )}
        </div>
      }
    >
      {adding && (
        <AddCompany
          onCancel={() => setAdding(false)}
          onCreated={(id) => {
            setAdding(false);
            setOpen(id);
            if (filter === "unclaimed") reload();
            else setFilter("unclaimed");
          }}
        />
      )}
      {actionError && <p className="px-4 pt-3 text-sm text-danger">{actionError}</p>}
      <TableState
        loading={data === null && !error}
        error={error}
        empty={
          data?.length === 0 &&
          (filter === "unclaimed"
            ? "No unclaimed companies. Use Add company to set one up for someone."
            : `No ${filter === "all" ? "" : filter} companies.`)
        }
      />
      {data && data.length > 0 && (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>Company</th>
                <th className={thClass}>Type</th>
                <th className={thClass}>City</th>
                <th className={thClass}>Registered</th>
                <th className={thClass}>Documents</th>
                <th className={thClass}>Status</th>
                <th className={thClass} />
              </tr>
            </thead>
            <tbody>
              {data.map((company) => (
                <Fragment key={company.id}>
                  <tr>
                    <td className={tdClass}>
                      <p className="font-medium text-ink">{company.name}</p>
                      <p className="text-muted">{company.ownerEmail || (company.owner_id ? "No email" : "Not claimed yet")}</p>
                    </td>
                    <td className={tdClass}>{businessTypeLabel(company)}</td>
                    <td className={tdClass}>{company.city}</td>
                    <td className={`${tdClass} whitespace-nowrap`}>
                      {dateLabel(company.created_at)}
                    </td>
                    <td className={tdClass}>{company.documents.length}</td>
                    <td className={tdClass}>
                      <StatusPill value={company.verification} />
                    </td>
                    <td className={`${tdClass} text-right`}>
                      <button
                        type="button"
                        onClick={() => setOpen(open === company.id ? null : company.id)}
                        className={smallButtonClass}
                      >
                        {open === company.id ? "Close" : "Review"}
                      </button>
                    </td>
                  </tr>
                  {open === company.id && (
                    <tr>
                      <td colSpan={7} className="border-b border-line bg-surface px-4 py-4">
                        <div className="grid gap-5 lg:grid-cols-[1fr_1fr_auto]">
                          <dl className="space-y-1.5 text-sm">
                            <Detail label="NTN" value={company.ntn} />
                            <Detail label="Area" value={company.area} />
                            <Detail
                              label="Established"
                              value={company.established_year?.toString() ?? null}
                            />
                            <Detail label="About" value={company.about} />
                            <div className="pt-1">
                              <Link
                                href={`/company/${company.slug}`}
                                target="_blank"
                                className="font-medium text-brand hover:underline"
                              >
                                Open public profile
                              </Link>
                            </div>
                          </dl>

                          <div className="text-sm">
                            <p className="font-medium text-ink">Uploaded documents</p>
                            {company.documents.length === 0 ? (
                              <p className="mt-1.5 text-muted">Nothing uploaded yet.</p>
                            ) : (
                              <ul className="mt-1.5 space-y-1.5">
                                {company.documents.map((document) => (
                                  <li key={document.id} className="flex items-center gap-3">
                                    <button
                                      type="button"
                                      onClick={() => viewDocument(document.storage_path)}
                                      className="font-medium text-brand hover:underline"
                                    >
                                      View
                                    </button>
                                    <span className="min-w-0 truncate text-body">
                                      {document.label}
                                      <span className="text-muted"> · {document.file_name}</span>
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="flex flex-wrap items-start gap-2 lg:flex-col">
                            {company.verification !== "approved" && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setVerification(company, "approved")}
                                className={smallPrimaryClass}
                              >
                                Approve
                              </button>
                            )}
                            {company.verification !== "rejected" && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setVerification(company, "rejected")}
                                className={smallDangerClass}
                              >
                                Reject
                              </button>
                            )}
                            {company.verification !== "pending" && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setVerification(company, "pending")}
                                className={smallButtonClass}
                              >
                                Back to pending
                              </button>
                            )}
                          </div>
                        </div>
                        {!company.owner_id && <GuestCompanyTools companyId={company.id} onChange={reload} />}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex gap-3">
      <dt className="w-24 shrink-0 text-muted">{label}</dt>
      <dd className="text-ink">{value || "—"}</dd>
    </div>
  );
}
