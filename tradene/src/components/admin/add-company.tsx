"use client";

import { useCallback, useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { cities } from "@/lib/types";
import { normalizeWhatsapp, whatsappLink } from "@/lib/whatsapp";
import { BusinessTypePicker, slugify } from "../business-type-picker";
import { SellerProducts } from "../seller-products";
import { uploadFile } from "../product-extras";
import { shrinkImage } from "@/lib/shrink-image";
import {
  COMPANY_COLUMNS,
  CompanyDetails,
  CompanySummary,
  Licences,
  type CompanyRecord,
  type LicenceRecord,
  type LicenceType,
} from "../company-tools";
import { smallButtonClass, smallInputClass, smallPrimaryClass } from "./shared";

// Companies set up by staff for a business that is not on Tradene yet. They
// have no owner until someone opens the claim link and signs in.

/** Form for a new company with no owner. Calls onCreated with its id. */
export function AddCompany({
  onCreated,
  onCancel,
}: {
  onCreated: (id: string) => void;
  onCancel: () => void;
}) {
  const [types, setTypes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [logo, setLogo] = useState<{ file: File; preview: string } | null>(null);

  useEffect(() => () => {
    if (logo) URL.revokeObjectURL(logo.preview);
  }, [logo]);

  async function pickLogo(files: FileList | null) {
    const original = files?.[0];
    if (!original) return;
    setError("");
    try {
      const file = await shrinkImage(original, 512);
      if (file.size > 2 * 1024 * 1024) {
        setError("The logo is still too large. Try a smaller picture.");
        return;
      }
      setLogo({ file, preview: URL.createObjectURL(file) });
    } catch {
      setError("That picture could not be opened. Try a JPG or PNG.");
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    if (types.length === 0) {
      setError("Choose at least one business type.");
      return;
    }
    const year = Number(text("established_year"));
    const phone = text("whatsapp");
    const whatsapp = phone ? normalizeWhatsapp(phone) : null;
    if (phone && !whatsapp) {
      setError("That WhatsApp number does not look right. Try 0300 1234567.");
      return;
    }
    setSaving(true);
    setError("");
    const id = crypto.randomUUID();
    const { error: failure } = await db.from("companies").insert({
      id,
      owner_id: null,
      slug: slugify(text("name")),
      name: text("name"),
      role: types[0],
      roles: types,
      city: text("city"),
      area: text("area") || null,
      whatsapp,
      established_year: year || null,
      ntn: text("ntn") || null,
      about: text("about") || null,
    });
    if (failure) {
      setError(`Could not add the company. ${failure.message}`);
      setSaving(false);
      return;
    }
    // The logo goes up once the company exists. If it fails, the company is
    // still added and the logo can be added again on its page.
    if (logo) {
      const extension = logo.file.type === "image/jpeg" ? "jpg" : logo.file.type.split("/")[1];
      const path = `${id}/${crypto.randomUUID()}.${extension}`;
      const stored = await uploadFile(db, "company-logos", path, logo.file);
      if (!stored.error) await db.from("companies").update({ logo: path }).eq("id", id);
    }
    setSaving(false);
    onCreated(id);
  }

  return (
    <form onSubmit={submit} className="space-y-4 border-b border-line bg-surface px-4 py-5">
      <div>
        <p className="font-semibold text-ink">Add a company for someone</p>
        <p className="mt-0.5 text-sm text-muted">
          For a business that is not on Tradene yet. Next you can add its products and licences,
          then send the owner a claim link so it becomes theirs.
        </p>
      </div>
      <div className="flex items-center gap-4">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview
          <img src={logo.preview} alt="" className="h-16 w-16 rounded-2xl border border-line object-cover" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-dashed border-line-strong text-xs text-muted">
            Logo
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 text-sm font-medium">
          <label className="cursor-pointer text-ink underline-offset-2 hover:underline">
            {logo ? "Change logo" : "+ Add logo (optional)"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                pickLogo(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {logo && (
            <button type="button" onClick={() => setLogo(null)} className="text-danger underline-offset-2 hover:underline">
              Remove
            </button>
          )}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm sm:col-span-2">
          <span className="text-muted">Company name</span>
          <input name="name" required maxLength={120} className={`mt-1 w-full ${smallInputClass}`} />
        </label>
        <div className="text-sm sm:col-span-2">
          <span className="text-muted">Business type</span>
          <div className="mt-1.5">
            <BusinessTypePicker
              selected={types}
              onToggle={(type) =>
                setTypes(types.includes(type) ? types.filter((t) => t !== type) : [...types, type])
              }
            />
          </div>
        </div>
        <label className="text-sm">
          <span className="text-muted">City</span>
          <select name="city" required defaultValue="" className={`mt-1 w-full ${smallInputClass}`}>
            <option value="" disabled>
              Choose one
            </option>
            {cities.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="text-muted">Area (optional)</span>
          <input name="area" maxLength={120} className={`mt-1 w-full ${smallInputClass}`} />
        </label>
        <label className="text-sm">
          <span className="text-muted">Owner&rsquo;s WhatsApp (optional)</span>
          <input
            name="whatsapp"
            inputMode="tel"
            placeholder="0300 1234567"
            className={`mt-1 w-full ${smallInputClass}`}
          />
        </label>
        <label className="text-sm">
          <span className="text-muted">Year established (optional)</span>
          <input
            name="established_year"
            type="number"
            min={1900}
            max={new Date().getFullYear()}
            className={`mt-1 w-full ${smallInputClass}`}
          />
        </label>
        <label className="text-sm">
          <span className="text-muted">NTN (optional, never shown publicly)</span>
          <input name="ntn" maxLength={30} className={`mt-1 w-full ${smallInputClass}`} />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="text-muted">About the company (optional)</span>
          <textarea
            name="about"
            rows={3}
            maxLength={600}
            className={`mt-1 h-auto w-full py-2 ${smallInputClass}`}
          />
        </label>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={smallPrimaryClass}>
          {saving ? "Adding…" : "Add company"}
        </button>
        <button type="button" onClick={onCancel} className={smallButtonClass}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * For a company with no owner: the same company page the owner gets on
 * "My account" (logo, business type, WhatsApp, details, products and
 * licences), plus the claim link that hands it over.
 */
export function GuestCompanyTools({ companyId, onChange }: { companyId: string; onChange: () => void }) {
  const [company, setCompany] = useState<CompanyRecord | null>(null);
  const [licenceTypes, setLicenceTypes] = useState<LicenceType[]>([]);
  const [licences, setLicences] = useState<LicenceRecord[]>([]);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    const db = browserSupabase();
    if (!db) return;
    const [found, types, held] = await Promise.all([
      db.from("companies").select(COMPANY_COLUMNS).eq("id", companyId).maybeSingle(),
      db.from("license_types").select("id, name").order("name"),
      db
        .from("company_licenses")
        .select("id, license_number, status, expires_on, type:license_types(name)")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false }),
    ]);
    const failure = found.error ?? types.error ?? held.error;
    if (failure) {
      setLoadError(`Could not load this company. ${failure.message}`);
      return;
    }
    setLoadError("");
    setCompany(found.data as CompanyRecord | null);
    setLicenceTypes(types.data ?? []);
    setLicences((held.data ?? []) as unknown as LicenceRecord[]);
  }, [companyId]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Saves made here also refresh the list of companies above.
  const changed = useCallback(async () => {
    await load();
    onChange();
  }, [load, onChange]);

  if (loadError) return <p className="mt-5 text-sm text-danger">{loadError}</p>;
  if (!company) return <p className="mt-5 text-sm text-muted">Loading company…</p>;

  return (
    <div className="mt-5 space-y-8 rounded-xl border border-line bg-white p-4 sm:p-6">
      {/* Only this company reloads, so "Given to" stays on screen; the list
          shows the new owner next time it loads. */}
      <ClaimLink company={company} onGiven={load} />
      <CompanySummary company={company} onChange={changed} />
      <CompanyDetails company={company} onChange={changed} />
      <SellerProducts companyId={company.id} />
      {licenceTypes.length > 0 && (
        <Licences company={company} types={licenceTypes} licences={licences} onChange={changed} />
      )}
    </div>
  );
}

/** Makes the link that hands the company over to its owner. */
function ClaimLink({
  company,
  onGiven,
}: {
  company: { id: string; name: string; whatsapp: string | null };
  onGiven: () => Promise<void>;
}) {
  const [link, setLink] = useState("");
  const [email, setEmail] = useState("");
  const [giving, setGiving] = useState(false);
  const [given, setGiven] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function makeLink() {
    const db = browserSupabase();
    if (!db) return;
    setBusy(true);
    setError("");
    setCopied(false);
    const { data, error: failure } = await db.rpc("create_claim_link", { target_company: company.id });
    setBusy(false);
    if (failure || typeof data !== "string") {
      setError(
        failure && /function|schema cache/i.test(failure.message)
          ? "Claim links are not switched on yet. Run 0020_company_claims.sql in Supabase."
          : `Could not make a link. ${failure?.message ?? ""}`,
      );
      return;
    }
    setLink(`${window.location.origin}/claim/${data}`);
  }

  // Hands the company straight to someone who already signed in on Tradene.
  async function give(event: React.FormEvent) {
    event.preventDefault();
    const to = email.trim();
    const db = browserSupabase();
    if (!db || !to) return;
    if (!window.confirm(`Give ${company.name} to ${to}? They become its owner straight away.`)) return;
    setGiving(true);
    setError("");
    const { error: failure } = await db.rpc("give_company", { target_company: company.id, owner_email: to });
    setGiving(false);
    if (failure) {
      setError(
        /function|schema cache/i.test(failure.message)
          ? "Giving by email is not switched on yet. Run 0024_give_company.sql in Supabase."
          : failure.message,
      );
      return;
    }
    setGiven(to);
    await onGiven();
  }

  if (given) {
    return (
      <section className="rounded-lg border border-line bg-surface p-4">
        <p className="text-sm font-semibold text-ink">Given to {given}</p>
        <p className="mt-0.5 text-sm text-muted">
          {company.name} is theirs now. Next time they open My account on Tradene, it is there with
          all its products.
        </p>
      </section>
    );
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError("Could not copy. Select the link and copy it by hand.");
    }
  }

  const message = `Assalam o Alaikum! We have set up ${company.name} on Tradene, Pakistan's chemical marketplace, with your products listed. Open this link and sign in with Google or your email to take over your company page. The link works once and expires in 30 days:\n${link}`;

  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <p className="text-sm font-semibold text-ink">Not claimed yet</p>
      <p className="mt-0.5 text-sm text-muted">
        Nobody owns this company. Set it up below exactly as the owner would, then send them a
        claim link. The first person to open it and sign in becomes the owner. Messages from
        buyers wait for them.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={makeLink} disabled={busy} className={smallPrimaryClass}>
          {busy ? "Making…" : link ? "Make a new link" : "Make claim link"}
        </button>
      </div>

      {link && (
        <div className="mt-3 space-y-2">
          <input
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Claim link"
            className={`w-full font-mono text-xs ${smallInputClass}`}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copy} className={smallButtonClass}>
              {copied ? "Copied" : "Copy link"}
            </button>
            {company.whatsapp && (
              <a
                href={whatsappLink(company.whatsapp, message)}
                target="_blank"
                rel="noopener noreferrer"
                className={smallButtonClass}
              >
                Send on WhatsApp
              </a>
            )}
          </div>
          <p className="text-xs text-muted">
            Works once and expires in 30 days. Copy it now: it cannot be shown again, but you can
            always make a new one, which cancels this one. Only send it to the owner.
          </p>
        </div>
      )}

      <form onSubmit={give} className="mt-5 border-t border-line pt-4">
        <p className="text-sm font-semibold text-ink">Or give it to someone already on Tradene</p>
        <p className="mt-0.5 text-sm text-muted">
          If the owner has already signed in on Tradene, type the email they signed in with. The
          company becomes theirs straight away; they don&rsquo;t need a link.
        </p>
        <div className="mt-3 flex max-w-md gap-2">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@gmail.com"
            aria-label="Owner's email"
            className={`min-w-0 flex-1 ${smallInputClass}`}
          />
          <button type="submit" disabled={giving || !email.trim()} className={smallPrimaryClass}>
            {giving ? "Giving…" : "Give company"}
          </button>
        </div>
      </form>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </section>
  );
}
