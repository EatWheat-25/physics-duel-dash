"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { shrinkImage } from "@/lib/shrink-image";
import { businessTypeLabel, MAX_PHOTOS } from "@/lib/types";
import { demandUnits, type DemandUnit } from "@/lib/demand-format";
import { CompanyLogo } from "./company-logo";
import { Field, Notice, inputClass, primaryButtonClass, secondaryButtonClass } from "./form";

/** The narrow unit picker beside a number box (inputClass without full width). */
const unitSelectClass = `${inputClass.replace("w-full", "")} w-28 shrink-0`;

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

type MyCompany = {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  city: string;
  role: string;
  roles: string[] | null;
  verification: string;
};

type Who =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "owner" }
  | { state: "no-company" }
  | { state: "seller"; company: MyCompany };

const panelClass = "rounded-2xl border border-line bg-white p-5 shadow-card";

function amount(text: string) {
  const cleaned = text.replace(/[,\s]/g, "");
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : NaN;
}

/**
 * The right-hand panel on a demand: a seller sends an offer with their price,
 * photos and company details; the buyer who posted it manages it instead.
 */
export function OfferPanel({
  demandId,
  title,
  unit,
}: {
  demandId: string;
  title: string;
  unit: DemandUnit;
}) {
  const [who, setWho] = useState<Who>({ state: "loading" });

  useEffect(() => {
    const db = browserSupabase();
    if (!db) {
      Promise.resolve().then(() => setWho({ state: "signed-out" }));
      return;
    }
    let cancelled = false;
    const { data } = db.auth.onAuthStateChange(async (_event, session) => {
      const me = session?.user.id;
      if (!me) {
        if (!cancelled) setWho({ state: "signed-out" });
        return;
      }
      // Only the buyer who posted it can read the demand itself.
      const own = await db.from("demands").select("owner_id").eq("id", demandId).maybeSingle();
      if (cancelled) return;
      if (own.data && own.data.owner_id === me) {
        setWho({ state: "owner" });
        return;
      }
      const company = await db
        .from("companies")
        .select("id, name, slug, logo, city, role, roles, verification")
        .eq("owner_id", me)
        .neq("verification", "rejected")
        .order("created_at")
        .limit(1)
        .maybeSingle();
      if (cancelled) return;
      setWho(company.data ? { state: "seller", company: company.data } : { state: "no-company" });
    });
    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [demandId]);

  if (who.state === "loading") {
    return <div className={`${panelClass} text-sm text-muted`}>Loading…</div>;
  }

  if (who.state === "signed-out") {
    return (
      <div className={panelClass}>
        <p className="font-semibold text-ink">Have this product?</p>
        <p className="mt-1 text-sm text-body">
          Sign in to send the buyer your price, photos and company details.
        </p>
        <Link href="/sign-in" className={`mt-4 w-full ${primaryButtonClass}`}>
          Sign in to send an offer
        </Link>
      </div>
    );
  }

  if (who.state === "owner") {
    return <OwnerPanel demandId={demandId} />;
  }

  if (who.state === "no-company") {
    return (
      <div className={panelClass}>
        <p className="font-semibold text-ink">Have this product?</p>
        <p className="mt-1 text-sm text-body">
          Offers are sent from a company, so the buyer knows who you are. Set up your company
          first; it only takes a minute.
        </p>
        <Link href="/account" className={`mt-4 w-full ${primaryButtonClass}`}>
          Set up my company
        </Link>
      </div>
    );
  }

  return <OfferForm demandId={demandId} title={title} unit={unit} company={who.company} />;
}

/** What the buyer sees on their own demand. */
function OwnerPanel({ demandId }: { demandId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function close() {
    if (!window.confirm("Close this demand? Sellers will no longer see it. You can open it again from My account.")) return;
    const db = browserSupabase();
    if (!db) return;
    setBusy(true);
    setError("");
    const { error: failure } = await db.from("demands").update({ status: "closed" }).eq("id", demandId);
    if (failure) {
      setBusy(false);
      return setError(`That did not work. ${failure.message}`);
    }
    router.push("/account");
  }

  return (
    <div className={panelClass}>
      <p className="font-semibold text-ink">This is your demand</p>
      <p className="mt-1 text-sm text-body">
        Sellers can see it and send you offers. Offers arrive in your Messages.
      </p>
      <div className="mt-4 grid gap-2">
        <Link href="/messages" className={`w-full ${primaryButtonClass}`}>
          See offers in Messages
        </Link>
        <Link href={`/demands/new?edit=${demandId}`} className={`w-full ${secondaryButtonClass} h-11`}>
          Edit demand
        </Link>
        <button type="button" disabled={busy} onClick={close} className={`w-full ${secondaryButtonClass} h-11`}>
          Close demand (I found a seller)
        </button>
      </div>
      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
    </div>
  );
}

/** A seller's offer: price, what they can supply, photos and a note. */
function OfferForm({
  demandId,
  title,
  unit: demandUnit,
  company,
}: {
  demandId: string;
  title: string;
  unit: DemandUnit;
  company: MyCompany;
}) {
  const router = useRouter();
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState<DemandUnit>(demandUnit);
  const [quantity, setQuantity] = useState("");
  const [sample, setSample] = useState(true);
  const [note, setNote] = useState(
    `Hi, we saw your demand for ${title}. We can supply it. Please see our offer and photos, and let us know if you would like a sample.`,
  );
  const [photos, setPhotos] = useState<{ file: File; preview: string }[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  // Free the in-browser photo previews when the form goes away.
  const previews = useRef(photos);
  useEffect(() => {
    previews.current = photos;
  }, [photos]);
  useEffect(() => () => previews.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) setError(`You can send up to ${MAX_PHOTOS} photos.`);
    setPreparing(true);
    const picked: { file: File; preview: string }[] = [];
    for (const original of Array.from(files).slice(0, room)) {
      try {
        const file = await shrinkImage(original);
        if (file.size > MAX_PHOTO_BYTES) {
          setError(`${original.name} is still too large after shrinking. Try another photo.`);
          continue;
        }
        picked.push({ file, preview: URL.createObjectURL(file) });
      } catch {
        setError(`${original.name} could not be opened. Try a JPG or PNG photo.`);
      }
    }
    setPreparing(false);
    setPhotos((current) => [...current, ...picked]);
  }

  function removePhoto(preview: string) {
    URL.revokeObjectURL(preview);
    setPhotos((current) => current.filter((p) => p.preview !== preview));
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    const offerPrice = amount(price);
    const offerQuantity = amount(quantity);
    if (Number.isNaN(offerPrice)) return setError("The price must be a number of rupees, like 115.");
    if (Number.isNaN(offerQuantity)) return setError("The quantity must be a number, like 500.");

    setSending(true);
    setError("");

    const uploaded: string[] = [];
    for (const { file } of photos) {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${company.id}/${crypto.randomUUID()}.${ext}`;
      const stored = await db.storage.from("offer-images").upload(path, file);
      if (stored.error) {
        setSending(false);
        setError(`A photo could not be uploaded. ${stored.error.message}`);
        return;
      }
      uploaded.push(path);
    }

    const { data, error: failure } = await db.rpc("send_demand_offer", {
      target_demand: demandId,
      from_company: company.id,
      note: note.trim(),
      offer_price: offerPrice,
      offer_unit: unit,
      offer_quantity: offerQuantity,
      sample_available: sample,
      photos: uploaded,
    });
    if (failure) {
      setSending(false);
      setError(`Your offer was not sent. ${failure.message}`);
      return;
    }
    router.push(`/messages?c=${data}`);
  }

  return (
    <form onSubmit={send} className={`${panelClass} space-y-4`}>
      <div>
        <p className="font-semibold text-ink">Send an offer</p>
        <p className="mt-0.5 text-sm text-muted">The buyer gets it in their Messages.</p>
      </div>

      <Field label="Your price (Rs)" htmlFor="offer-price">
        <div className="flex gap-2">
          <input
            id="offer-price"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="115"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <select
            aria-label="Per"
            value={unit}
            onChange={(e) => setUnit(e.target.value as DemandUnit)}
            className={unitSelectClass}
          >
            {demandUnits.map((u) => (
              <option key={u} value={u}>
                per {u}
              </option>
            ))}
          </select>
        </div>
      </Field>

      <Field label={`Quantity you can supply (${unit})`} htmlFor="offer-quantity" hint="Optional">
        <input
          id="offer-quantity"
          inputMode="decimal"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          placeholder="500"
          className={inputClass}
        />
      </Field>

      <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={sample}
          onChange={(e) => setSample(e.target.checked)}
          className="h-4 w-4 accent-current"
        />
        I can send a sample
      </label>

      <div>
        <p className="text-sm font-medium text-ink">Photos</p>
        <p className="text-sm text-muted">Show the product, packing or test report. Up to {MAX_PHOTOS}.</p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {photos.map((photo) => (
            <div key={photo.preview} className="relative aspect-square overflow-hidden rounded-lg border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
              <img src={photo.preview} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => removePhoto(photo.preview)}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-sm text-[#fff]"
              >
                ×
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-line-strong text-xs text-muted hover:bg-surface">
              <span className="text-xl leading-none">+</span>
              {preparing ? "Preparing" : "Photo"}
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(e) => {
                  addPhotos(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
      </div>

      <Field label="Message" htmlFor="offer-note">
        <textarea
          id="offer-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={4}
          maxLength={4000}
          className={`${inputClass} h-auto py-2.5`}
        />
      </Field>

      {/* The company card that goes with the offer */}
      <div>
        <p className="text-sm font-medium text-ink">Sent with your company details</p>
        <div className="mt-2 flex items-center gap-3 rounded-xl bg-surface p-3">
          <CompanyLogo name={company.name} logo={company.logo} className="h-10 w-10 rounded-full text-base" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{company.name}</p>
            <p className="truncate text-xs text-muted">
              {businessTypeLabel(company)} · {company.city}
            </p>
          </div>
        </div>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <button type="submit" disabled={sending || preparing} className={`w-full ${primaryButtonClass}`}>
        {sending ? "Sending…" : "Send offer"}
      </button>
    </form>
  );
}
