"use client";

// The parts of a company's page on "My account": logo, business type,
// WhatsApp, details and licences. The admin panel shows the same parts for
// companies that staff set up for someone (see admin/add-company.tsx).

import Link from "next/link";
import { useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { SHOW_VERIFICATION } from "@/lib/features";
import { cities } from "@/lib/types";
import { Field, Notice, inputClass, primaryButtonClass, secondaryButtonClass } from "./form";
import { CompanyLogo } from "./company-logo";
import { shrinkImage } from "@/lib/shrink-image";
import { formatWhatsapp, normalizeWhatsapp } from "@/lib/whatsapp";
import { BusinessTypePicker } from "./business-type-picker";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** The columns these parts need; select them with COMPANY_COLUMNS. */
export type CompanyRecord = {
  id: string;
  slug: string;
  name: string;
  role: string;
  roles: string[] | null;
  city: string;
  area: string | null;
  verification: "pending" | "approved" | "rejected";
  logo: string | null;
  whatsapp: string | null;
  about: string | null;
  ntn: string | null;
  established_year: number | null;
};

export const COMPANY_COLUMNS =
  "id, slug, name, role, roles, city, area, verification, logo, whatsapp, about, ntn, established_year";

export type LicenceType = { id: string; name: string };

export type LicenceRecord = {
  id: string;
  license_number: string | null;
  status: "pending" | "approved" | "rejected";
  expires_on: string | null;
  type: { name: string } | null;
};
// ---------------------------------------------------------------------------

export function CompanySummary({
  company,
  onChange,
}: {
  company: CompanyRecord;
  onChange: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [logoError, setLogoError] = useState("");

  // Replaces the logo: shrink, upload the new file, save it, drop the old one.
  async function uploadLogo(files: FileList | null) {
    const original = files?.[0];
    const db = browserSupabase();
    if (!original || !db) return;
    setBusy(true);
    setLogoError("");
    try {
      const file = await shrinkImage(original, 512);
      if (file.size > 2 * 1024 * 1024)
        throw new Error("The picture is still too large. Try a smaller one.");
      const extension =
        file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const path = `${company.id}/${crypto.randomUUID()}.${extension}`;
      const stored = await db.storage.from("company-logos").upload(path, file);
      if (stored.error) throw new Error(stored.error.message);
      const saved = await db
        .from("companies")
        .update({ logo: path })
        .eq("id", company.id);
      if (saved.error) throw new Error(saved.error.message);
      if (company.logo)
        await db.storage.from("company-logos").remove([company.logo]);
      await onChange();
    } catch (failure) {
      setLogoError(
        `The logo could not be saved. ${failure instanceof Error ? failure.message : ""}`,
      );
    }
    setBusy(false);
  }

  const types = company.roles?.length ? company.roles : [company.role];

  async function toggleType(type: string) {
    const next = types.includes(type)
      ? types.filter((t) => t !== type)
      : [...types, type];
    if (next.length === 0) {
      setLogoError("Keep at least one business type.");
      return;
    }
    const db = browserSupabase();
    if (!db) return;
    setBusy(true);
    setLogoError("");
    const { error } = await db
      .from("companies")
      .update({ roles: next })
      .eq("id", company.id);
    if (error)
      setLogoError(`The business type could not be saved. ${error.message}`);
    await onChange();
    setBusy(false);
  }

  async function removeLogo() {
    const db = browserSupabase();
    if (!db || !company.logo) return;
    setBusy(true);
    setLogoError("");
    const saved = await db
      .from("companies")
      .update({ logo: null })
      .eq("id", company.id);
    if (saved.error)
      setLogoError(`The logo could not be removed. ${saved.error.message}`);
    else await db.storage.from("company-logos").remove([company.logo]);
    await onChange();
    setBusy(false);
  }

  const status = {
    pending: {
      tone: "warning" as const,
      text: "Verification pending. Upload your registration documents below; our team reviews them and may arrange a site visit.",
    },
    approved: {
      tone: "info" as const,
      text: "Your company is verified.",
    },
    rejected: {
      tone: "error" as const,
      text: "Verification was not approved. Contact Tradene support to find out what is needed.",
    },
  }[company.verification];

  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-4">
          <div className={busy ? "opacity-50" : ""}>
            <CompanyLogo
              name={company.name}
              logo={company.logo}
              className="h-20 w-20 rounded-2xl text-3xl"
            />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-ink">{company.name}</h2>
            <p className="mt-0.5 text-sm text-muted">
              {[company.area, company.city].filter(Boolean).join(", ")}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm font-medium">
              <label className="cursor-pointer text-black underline-offset-2 hover:underline">
                {busy ? "Saving…" : company.logo ? "Change logo" : "+ Add logo"}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => {
                    uploadLogo(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
              {company.logo && !busy && (
                <button
                  type="button"
                  onClick={removeLogo}
                  className="text-danger underline-offset-2 hover:underline"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
        {company.verification !== "rejected" && (
          <Link
            href={`/company/${company.slug}`}
            className={secondaryButtonClass}
          >
            View public profile
          </Link>
        )}
      </div>
      <div className="mt-5">
        <p className="text-sm font-medium text-ink">Business type</p>
        <p className="mt-0.5 text-sm text-muted">
          Tap every one that fits. Changes save straight away.
        </p>
        <div className="mt-2.5">
          <BusinessTypePicker
            selected={types}
            disabled={busy}
            onToggle={toggleType}
          />
        </div>
      </div>
      <WhatsAppNumber company={company} onChange={onChange} />
      {logoError && (
        <div className="mt-4">
          <Notice tone="error">{logoError}</Notice>
        </div>
      )}
      {(SHOW_VERIFICATION || company.verification === "rejected") && (
        <div className="mt-4">
          <Notice tone={status.tone}>{status.text}</Notice>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

/** The seller's WhatsApp number, shown as a chat button on their products. */
function WhatsAppNumber({
  company,
  onChange,
}: {
  company: CompanyRecord;
  onChange: () => Promise<void>;
}) {
  const [value, setValue] = useState(
    company.whatsapp ? formatWhatsapp(company.whatsapp) : "",
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null);

  const typed = value.trim() ? normalizeWhatsapp(value) : null;
  const unchanged = (typed ?? null) === (company.whatsapp ?? null) && (value.trim() === "" || typed !== null);

  async function save(next: string | null) {
    const db = browserSupabase();
    if (!db) return;
    setBusy(true);
    setMessage(null);
    const { error } = await db
      .from("companies")
      .update({ whatsapp: next })
      .eq("id", company.id);
    if (error) setMessage({ tone: "error", text: `The number could not be saved. ${error.message}` });
    else {
      setValue(next ? formatWhatsapp(next) : "");
      setMessage({ tone: "info", text: next ? "Saved. Buyers can now chat with you on WhatsApp." : "Removed." });
      await onChange();
    }
    setBusy(false);
  }

  return (
    <form
      className="mt-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!value.trim()) return save(null);
        if (!typed) {
          setMessage({ tone: "error", text: "That doesn't look like a phone number. Try 0300 1234567." });
          return;
        }
        save(typed);
      }}
    >
      <label htmlFor="whatsapp" className="text-sm font-medium text-ink">
        WhatsApp number
      </label>
      <p className="mt-0.5 text-sm text-muted">
        Buyers see a &ldquo;Chat on WhatsApp&rdquo; button on your products. Leave empty to hide it.
      </p>
      <div className="mt-2.5 flex max-w-md gap-2">
        <input
          id="whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0300 1234567"
          value={value}
          disabled={busy}
          onChange={(e) => {
            setValue(e.target.value);
            setMessage(null);
          }}
          className="min-w-0 flex-1 rounded-full border border-line-strong bg-white px-4 py-2 text-sm text-ink placeholder:text-muted focus:border-black focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || unchanged}
          className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-40"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
      {message && (
        <div className="mt-2 max-w-md">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
    </form>
  );
}
// ---------------------------------------------------------------------------


/** Name, city, area, year, NTN and About, with an Edit button. */
export function CompanyDetails({
  company,
  onChange,
}: {
  company: CompanyRecord;
  onChange: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    const year = Number(text("established_year"));
    setSaving(true);
    setError("");
    // The web address (slug) stays the same, so links already shared keep working.
    const { error: failure } = await db
      .from("companies")
      .update({
        name: text("name"),
        city: text("city"),
        area: text("area") || null,
        established_year: year || null,
        ntn: text("ntn") || null,
        about: text("about") || null,
      })
      .eq("id", company.id);
    if (failure) {
      setError(`The details could not be saved. ${failure.message}`);
      setSaving(false);
      return;
    }
    await onChange();
    setSaving(false);
    setEditing(false);
  }

  if (!editing) {
    return (
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">Company details</h2>
          <button type="button" onClick={() => setEditing(true)} className={secondaryButtonClass}>
            Edit details
          </button>
        </div>
        <dl className="mt-4 grid max-w-2xl gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <Detail label="Company name" value={company.name} />
          <Detail label="City" value={company.city} />
          <Detail label="Area or industrial estate" value={company.area} />
          <Detail label="Year established" value={company.established_year?.toString() ?? null} />
          <Detail label="NTN (never shown publicly)" value={company.ntn} />
          <div className="sm:col-span-2">
            <Detail label="About the company" value={company.about} />
          </div>
        </dl>
      </section>
    );
  }

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">Company details</h2>
      <form onSubmit={submit} className="mt-4 grid max-w-2xl gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Company name" htmlFor="details-name">
            <input
              id="details-name"
              name="name"
              required
              maxLength={120}
              defaultValue={company.name}
              className={inputClass}
            />
          </Field>
        </div>
        <Field label="City" htmlFor="details-city">
          <select id="details-city" name="city" required defaultValue={company.city} className={inputClass}>
            {!(cities as readonly string[]).includes(company.city) && <option>{company.city}</option>}
            {cities.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </Field>
        <Field label="Area or industrial estate" htmlFor="details-area">
          <input
            id="details-area"
            name="area"
            maxLength={120}
            defaultValue={company.area ?? ""}
            className={inputClass}
          />
        </Field>
        <Field label="Year established" htmlFor="details-year">
          <input
            id="details-year"
            name="established_year"
            type="number"
            min={1900}
            max={new Date().getFullYear()}
            defaultValue={company.established_year ?? ""}
            className={inputClass}
          />
        </Field>
        <Field label="NTN" htmlFor="details-ntn" hint="Optional, and never shown publicly.">
          <input
            id="details-ntn"
            name="ntn"
            maxLength={30}
            defaultValue={company.ntn ?? ""}
            className={inputClass}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="About the company" htmlFor="details-about">
            <textarea
              id="details-about"
              name="about"
              rows={4}
              maxLength={600}
              defaultValue={company.about ?? ""}
              placeholder="What you make or trade, and who you supply."
              className={`${inputClass} h-auto py-2.5`}
            />
          </Field>
        </div>
        <div className="space-y-3 sm:col-span-2">
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className={primaryButtonClass}>
              {saving ? "Saving…" : "Save details"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setEditing(false);
                setError("");
              }}
              className={secondaryButtonClass}
            >
              Cancel
            </button>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
        </div>
      </form>
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line text-ink">{value || "—"}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function Licences({
  company,
  types,
  licences,
  onChange,
}: {
  company: CompanyRecord;
  types: LicenceType[];
  licences: LicenceRecord[];
  onChange: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Attach a scan of the licence.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("That file is larger than 10 MB. Upload a smaller scan.");
      return;
    }

    setSaving(true);
    setError("");
    const extension = file.name.includes(".")
      ? file.name.split(".").pop()
      : "bin";
    const path = `${company.id}/licence-${crypto.randomUUID()}.${extension}`;

    const stored = await db.storage.from("verification").upload(path, file);
    if (stored.error) {
      setError(`The upload failed. ${stored.error.message}`);
      setSaving(false);
      return;
    }
    const recorded = await db.from("company_licenses").insert({
      company_id: company.id,
      license_type_id: String(form.get("type")),
      license_number: String(form.get("number") ?? "").trim() || null,
      expires_on: String(form.get("expires_on") ?? "") || null,
      document_path: path,
    });
    if (recorded.error) {
      setError(`The licence could not be submitted. ${recorded.error.message}`);
      setSaving(false);
      return;
    }
    formElement.reset();
    await onChange();
    setSaving(false);
  }

  const statusText = {
    pending: "Under review",
    approved: "Approved",
    rejected: "Not approved",
  };
  const statusTone = {
    pending: "bg-notice-tint text-notice",
    approved: "bg-brand-tint text-brand",
    rejected: "bg-danger-tint text-danger",
  };

  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">Licences</h2>
      <p className="mt-1 max-w-xl text-sm text-body">
        Some chemicals can only be seen, bought or listed by licensed companies.
        Submit your licence here; access opens once our team approves it and
        your company is verified.
      </p>

      {licences.length > 0 && (
        <ul className="mt-5 max-w-2xl overflow-hidden rounded-md border border-line">
          {licences.map((licence) => (
            <li
              key={licence.id}
              className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 text-sm last:border-b-0"
            >
              <div className="min-w-0">
                <p className="text-ink">{licence.type?.name ?? "Licence"}</p>
                <p className="truncate text-muted">
                  {licence.license_number
                    ? `No. ${licence.license_number}`
                    : "No number given"}
                  {licence.expires_on &&
                    ` · expires ${new Date(
                      licence.expires_on,
                    ).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}`}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-sm px-1.5 py-0.5 text-xs font-medium ${statusTone[licence.status]}`}
              >
                {statusText[licence.status]}
              </span>
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={submit}
        className="mt-5 grid max-w-2xl gap-4 sm:grid-cols-2"
      >
        <Field label="Licence type" htmlFor="licence-type">
          <select
            id="licence-type"
            name="type"
            required
            defaultValue=""
            className={inputClass}
          >
            <option value="" disabled>
              Choose one
            </option>
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Licence number" htmlFor="licence-number">
          <input
            id="licence-number"
            name="number"
            maxLength={60}
            className={inputClass}
          />
        </Field>
        <Field label="Expiry date" htmlFor="licence-expiry">
          <input
            id="licence-expiry"
            name="expires_on"
            type="date"
            className={inputClass}
          />
        </Field>
        <Field
          label="Scan of the licence"
          htmlFor="licence-file"
          hint="PDF, JPG or PNG, up to 10 MB."
        >
          <input
            id="licence-file"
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
            disabled={saving}
            className={primaryButtonClass}
          >
            {saving ? "Submitting…" : "Submit licence"}
          </button>
          {error && <Notice tone="error">{error}</Notice>}
        </div>
      </form>
    </section>
  );
}
