"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";
import { SHOW_VERIFICATION } from "@/lib/features";
import { cities } from "@/lib/types";
import {
  Field,
  Notice,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "./form";
import { SellerProducts } from "./seller-products";
import { MyDemands } from "./my-demands";
import { claimProblem, readPendingClaim, savePendingClaim } from "@/lib/claim";
import { BusinessTypePicker, slugify } from "./business-type-picker";
import {
  COMPANY_COLUMNS,
  CompanyDetails,
  CompanySummary,
  Licences,
  type CompanyRecord,
  type LicenceRecord,
  type LicenceType,
} from "./company-tools";


type DocumentRecord = {
  id: string;
  label: string;
  file_name: string;
  storage_path: string;
  created_at: string;
};


type Account =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "signed-out" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      email: string;
      userId: string;
      company: CompanyRecord | null;
      documents: DocumentRecord[];
      licenceTypes: LicenceType[];
      licences: LicenceRecord[];
      /** The result of finishing a claim link opened before signing in. */
      claimNotice?: { tone: "info" | "error"; text: string };
    };

const documentLabels = [
  "NTN certificate",
  "SECP or chamber registration",
  "Other supporting document",
];
const MAX_FILE_BYTES = 10 * 1024 * 1024;

async function loadAccount(
  db: SupabaseClient,
  user: { id: string; email?: string },
): Promise<Account> {
  // A claim link was opened before signing in: finish taking over that company.
  let claimNotice: { tone: "info" | "error"; text: string } | undefined;
  const pending = readPendingClaim();
  if (pending) {
    savePendingClaim(null);
    const claimed = await db.rpc("claim_company", { code: pending });
    claimNotice = claimed.error
      ? { tone: "error", text: `We could not hand over the company. ${claimProblem(claimed.error.message)}` }
      : { tone: "info", text: "Welcome to Tradene. This company is now yours: check your details and products below." };
  }

  const company = await db
    .from("companies")
    .select(COMPANY_COLUMNS)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (company.error) return { status: "error", message: company.error.message };

  let documents: DocumentRecord[] = [];
  if (company.data) {
    const result = await db
      .from("company_documents")
      .select("id, label, file_name, storage_path, created_at")
      .eq("company_id", company.data.id)
      .order("created_at", { ascending: false });
    if (result.error) return { status: "error", message: result.error.message };
    documents = result.data;
  }

  const types = await db.from("license_types").select("id, name").order("name");
  if (types.error) return { status: "error", message: types.error.message };

  let licences: LicenceRecord[] = [];
  if (company.data) {
    const result = await db
      .from("company_licenses")
      .select(
        "id, license_number, status, expires_on, type:license_types(name)",
      )
      .eq("company_id", company.data.id)
      .order("created_at", { ascending: false });
    if (result.error) return { status: "error", message: result.error.message };
    licences = result.data as unknown as LicenceRecord[];
  }

  return {
    status: "ready",
    email: user.email ?? "",
    userId: user.id,
    company: company.data,
    documents,
    licenceTypes: types.data,
    licences,
    claimNotice,
  };
}

export function AccountDashboard() {
  const [account, setAccount] = useState<Account>({ status: "loading" });
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);

  // Keep track of who is signed in. Arriving from the emailed link also lands
  // here: the library finishes the sign-in and then reports the session.
  useEffect(() => {
    const db = browserSupabase();
    if (!db) {
      Promise.resolve().then(() => setAccount({ status: "unavailable" }));
      return;
    }
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setUser((current) =>
          current?.id === session.user.id
            ? current
            : { id: session.user.id, email: session.user.email },
        );
      } else {
        setUser(null);
        setAccount({ status: "signed-out" });
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    const db = browserSupabase();
    if (!db || !user) return;
    setAccount(await loadAccount(db, user));
  }, [user]);

  useEffect(() => {
    const db = browserSupabase();
    if (!db || !user) return;
    let cancelled = false;
    loadAccount(db, user).then((next) => {
      if (!cancelled) setAccount(next);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (account.status === "loading") {
    return <p className="text-sm text-muted">Loading your account…</p>;
  }
  if (account.status === "unavailable") {
    return (
      <Notice tone="warning">Accounts are not set up on this site yet.</Notice>
    );
  }
  if (account.status === "error") {
    return (
      <Notice tone="error">
        We could not load your account. {account.message}
      </Notice>
    );
  }
  if (account.status === "signed-out") {
    return (
      <div>
        <p className="text-body">Sign in to manage your company on Tradene.</p>
        <Link href="/sign-in" className={`mt-4 ${primaryButtonClass}`}>
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
        <p className="text-sm text-muted">
          Signed in as <span className="text-ink">{account.email}</span>
        </p>
        <button
          type="button"
          onClick={() => browserSupabase()?.auth.signOut()}
          className={secondaryButtonClass}
        >
          Sign out
        </button>
      </div>

      {account.claimNotice && <Notice tone={account.claimNotice.tone}>{account.claimNotice.text}</Notice>}

      {account.company ? (
        <>
          <CompanySummary company={account.company} onChange={refresh} />
          <CompanyDetails company={account.company} onChange={refresh} />
          {/* Anyone who does more than buy can list products. */}
          {(account.company.roles ?? [account.company.role]).some(
            (r) => r !== "Buyer",
          ) &&
            account.company.verification !== "rejected" && (
              <SellerProducts companyId={account.company.id} />
            )}
          {SHOW_VERIFICATION && (
            <Documents
              company={account.company}
              documents={account.documents}
              onChange={refresh}
            />
          )}
          {account.licenceTypes.length > 0 && (
            <Licences
              company={account.company}
              types={account.licenceTypes}
              licences={account.licences}
              onChange={refresh}
            />
          )}
        </>
      ) : (
        <CompanyForm userId={account.userId} onCreated={refresh} />
      )}

      <MyDemands />
    </div>
  );
}

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------


function CompanyForm({
  userId,
  onCreated,
}: {
  userId: string;
  onCreated: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [types, setTypes] = useState<string[]>([]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    if (types.length === 0) {
      setError("Choose at least one business type.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    const year = Number(text("established_year"));

    setSaving(true);
    setError("");
    const { error: failure } = await db.from("companies").insert({
      owner_id: userId,
      slug: slugify(text("name")),
      name: text("name"),
      role: types[0],
      roles: types,
      city: text("city"),
      area: text("area") || null,
      established_year: year || null,
      ntn: text("ntn") || null,
      about: text("about") || null,
    });
    if (failure) {
      setError(
        failure.code === "23505"
          ? "This account already has a company. Refresh the page to see it."
          : `We could not save your company. ${failure.message}`,
      );
      setSaving(false);
      return;
    }
    await onCreated();
  }

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">Set up your company</h2>
      <p className="mt-1 max-w-xl text-sm text-body">
        Buyers and sellers both need a company profile.
      </p>
      <div className="mt-4 max-w-xl">
        <Notice tone="info">
          Did Tradene send you a link for your company? Open that link again on this phone or
          computer and tap Claim. Your company and products are already there, so don&rsquo;t set
          it up again here.
        </Notice>
      </div>

      <form
        onSubmit={submit}
        className="mt-6 grid max-w-2xl gap-5 sm:grid-cols-2"
      >
        <div className="sm:col-span-2">
          <Field label="Company name" htmlFor="name">
            <input
              id="name"
              name="name"
              required
              maxLength={120}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <p className="text-sm font-medium text-ink">Business type</p>
          <p className="mt-0.5 text-sm text-muted">
            Choose every one that fits.
          </p>
          <div className="mt-2">
            <BusinessTypePicker
              selected={types}
              onToggle={(type) =>
                setTypes(
                  types.includes(type)
                    ? types.filter((t) => t !== type)
                    : [...types, type],
                )
              }
            />
          </div>
        </div>
        <Field label="City" htmlFor="city">
          <select
            id="city"
            name="city"
            required
            defaultValue=""
            className={inputClass}
          >
            <option value="" disabled>
              Choose one
            </option>
            {cities.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </Field>
        <Field label="Area or industrial estate" htmlFor="area">
          <input id="area" name="area" maxLength={120} className={inputClass} />
        </Field>
        <Field label="Year established" htmlFor="established_year">
          <input
            id="established_year"
            name="established_year"
            type="number"
            min={1900}
            max={new Date().getFullYear()}
            className={inputClass}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field
            label="NTN"
            htmlFor="ntn"
            hint="Your National Tax Number. Optional, and never shown publicly."
          >
            <input id="ntn" name="ntn" maxLength={30} className={inputClass} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="About the company" htmlFor="about">
            <textarea
              id="about"
              name="about"
              rows={4}
              maxLength={600}
              placeholder="What you make or trade, and who you supply."
              className={`${inputClass} h-auto py-2.5`}
            />
          </Field>
        </div>
        <div className="space-y-3 sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className={primaryButtonClass}
          >
            {saving ? "Saving…" : "Create company profile"}
          </button>
          {error && <Notice tone="error">{error}</Notice>}
        </div>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Documents({
  company,
  documents,
  onChange,
}: {
  company: CompanyRecord;
  documents: DocumentRecord[];
  onChange: () => Promise<void>;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Choose a file to upload.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("That file is larger than 10 MB. Upload a smaller scan.");
      return;
    }

    setUploading(true);
    setError("");
    const extension = file.name.includes(".")
      ? file.name.split(".").pop()
      : "bin";
    const path = `${company.id}/${crypto.randomUUID()}.${extension}`;

    const stored = await db.storage.from("verification").upload(path, file);
    if (stored.error) {
      setError(`The upload failed. ${stored.error.message}`);
      setUploading(false);
      return;
    }
    const recorded = await db.from("company_documents").insert({
      company_id: company.id,
      label: String(form.get("label")),
      file_name: file.name,
      storage_path: path,
    });
    if (recorded.error) {
      setError(
        `The file uploaded but could not be recorded. ${recorded.error.message}`,
      );
      setUploading(false);
      return;
    }
    formElement.reset();
    await onChange();
    setUploading(false);
  }

  async function view(document: DocumentRecord) {
    const db = browserSupabase();
    if (!db) return;
    const { data, error: failure } = await db.storage
      .from("verification")
      .createSignedUrl(document.storage_path, 60);
    if (failure || !data) {
      setError(`We could not open that file. ${failure?.message ?? ""}`);
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">Verification documents</h2>
      <p className="mt-1 max-w-xl text-sm text-body">
        Upload scans of your registration papers. Only you and the Tradene
        review team can see them.
      </p>

      {documents.length > 0 ? (
        <ul className="mt-5 max-w-2xl overflow-hidden rounded-md border border-line">
          {documents.map((document) => (
            <li
              key={document.id}
              className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 text-sm last:border-b-0"
            >
              <div className="min-w-0">
                <p className="text-ink">{document.label}</p>
                <p className="truncate text-muted">
                  {document.file_name} · uploaded{" "}
                  {new Date(document.created_at).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => view(document)}
                className="shrink-0 font-medium text-brand hover:underline"
              >
                View
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 max-w-2xl rounded-md border border-line px-4 py-6 text-center text-sm text-muted">
          No documents uploaded yet.
        </p>
      )}

      <form
        onSubmit={upload}
        className="mt-5 grid max-w-2xl gap-4 sm:grid-cols-2"
      >
        <Field label="Document type" htmlFor="label">
          <select id="label" name="label" className={inputClass}>
            {documentLabels.map((label) => (
              <option key={label}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="File" htmlFor="file" hint="PDF, JPG or PNG, up to 10 MB.">
          <input
            id="file"
            name="file"
            type="file"
            required
            accept="application/pdf,image/jpeg,image/png"
            className="block w-full text-sm text-body file:mr-3 file:h-11 file:rounded-md file:border file:border-solid file:border-line-strong file:bg-white file:px-4 file:font-medium file:text-ink"
          />
        </Field>
        <div className="space-y-3 sm:col-span-2">
          <button
            type="submit"
            disabled={uploading}
            className={primaryButtonClass}
          >
            {uploading ? "Uploading…" : "Upload document"}
          </button>
          {error && <Notice tone="error">{error}</Notice>}
        </div>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------

/** Tap-to-toggle bubbles for the kinds of business a company does. */
