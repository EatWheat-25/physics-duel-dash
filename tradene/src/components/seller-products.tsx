"use client";

// The seller's own products: add or edit a listing with its specification
// and certificates, and hide, show or delete existing ones. Everything goes
// straight to the database as the signed-in person, so the access rules
// decide what they may change (only their own company's listings).

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";
import { MAX_PHOTOS, photoUrl, type DocumentKind } from "@/lib/types";
import { UNSORTED_CAS } from "@/lib/parse-listing";
import { QuickPost } from "./quick-post";
import {
  DOCUMENT_KINDS,
  MAX_FILE_BYTES,
  PackingSection,
  fileInputClass,
  uploadFile,
  uploadProblem,
} from "./product-extras";
import { shrinkImage } from "@/lib/shrink-image";
import {
  MOQ_UNITS,
  formatMoq,
  formatPacks,
  isDensity,
  parseGravity,
  readPacks,
  type MoqUnit,
  type PackOption,
} from "@/lib/supply";
import {
  Field,
  Notice,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "./form";

type Option = { id: string; name: string };
type ChemicalOption = Option & {
  cas: string;
  synonyms: string[];
  category_id: string | null;
};

type OwnListing = {
  id: string;
  slug: string;
  title: string;
  status: "draft" | "active" | "removed";
  chemical_id: string;
  category_id: string;
  price: number | null;
  price_unit: "kg" | "MT" | "litre";
  sample_available: boolean;
  purity: string | null;
  density: string | null;
  flash_point: string | null;
  water_content: string | null;
  distillation_range: string | null;
  grade: string | null;
  form: string | null;
  packaging: string | null;
  moq: string | null;
  // From migration 0018; missing until it has run.
  gravity?: number | null;
  pack_options?: unknown;
  moq_quantity?: number | null;
  moq_unit?: string | null;
  origin: string | null;
  description: string | null;
  images: string[];
  updated_at: string;
  documents: { kind: DocumentKind; storage_path: string | null }[];
};

// "*" so columns added later (gravity, packing, minimum order) are read when
// they exist and simply missing before their migration has run.
const OWN_LISTING_COLUMNS = `
  *,
  documents:listing_documents(kind, storage_path)
`;

/** Gravity to show: the saved one, or worked out from the density. */
function gravityOf(listing: OwnListing) {
  return listing.gravity ?? parseGravity(listing.density);
}

function packingOf(listing: OwnListing) {
  return formatPacks(readPacks(listing.pack_options)) || (listing.packaging ?? "");
}

function moqOf(listing: OwnListing) {
  return formatMoq(listing.moq_quantity ?? null, listing.moq_unit ?? null) || (listing.moq ?? "");
}

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      chemicals: ChemicalOption[];
      categories: Option[];
      listings: OwnListing[];
    };

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

async function load(db: SupabaseClient, companyId: string): Promise<State> {
  const [chemicals, categories, listings] = await Promise.all([
    db
      .from("chemicals")
      .select("id, name, cas, synonyms, category_id")
      .order("name"),
    db.from("categories").select("id, name").order("position"),
    db
      .from("listings")
      .select(OWN_LISTING_COLUMNS)
      .eq("company_id", companyId)
      .order("updated_at", { ascending: false }),
  ]);
  const failure = chemicals.error ?? categories.error ?? listings.error;
  if (failure) return { status: "error", message: failure.message };
  return {
    status: "ready",
    chemicals: chemicals.data ?? [],
    categories: categories.data ?? [],
    listings: (listings.data ?? []) as unknown as OwnListing[],
  };
}

function slugify(name: string) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "product"}-${suffix}`;
}

export function SellerProducts({ companyId }: { companyId: string }) {
  const [state, setState] = useState<State>({ status: "loading" });
  // null: no form open; "new": adding a product; otherwise the one being edited.
  const [editing, setEditing] = useState<null | "new" | OwnListing>(null);

  const refresh = useCallback(async () => {
    const db = browserSupabase();
    if (!db) return;
    setState(await load(db, companyId));
  }, [companyId]);

  useEffect(() => {
    const db = browserSupabase();
    if (!db) return;
    let cancelled = false;
    load(db, companyId).then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">Your products</h2>
          <p className="mt-1 max-w-xl text-sm text-body">
            Products you list appear in search within a few minutes. Buyers
            contact you through Tradene messages.
          </p>
        </div>
        {state.status === "ready" && editing === null && (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className={primaryButtonClass}
          >
            Add product
          </button>
        )}
      </div>

      {state.status === "loading" && (
        <p className="mt-5 text-sm text-muted">Loading your products…</p>
      )}
      {state.status === "error" && (
        <div className="mt-5">
          <Notice tone="error">
            We could not load your products. {state.message}
          </Notice>
        </div>
      )}
      {state.status === "ready" && (
        <>
          {editing === "new" && (
            <QuickPost
              companyId={companyId}
              chemicals={state.chemicals}
              categories={state.categories}
              onCancel={() => setEditing(null)}
              onSaved={async () => {
                setEditing(null);
                await refresh();
              }}
            />
          )}
          {editing !== null && editing !== "new" && (
            <ProductForm
              key={editing.id}
              companyId={companyId}
              chemicals={state.chemicals}
              categories={state.categories}
              listing={editing}
              onCancel={() => setEditing(null)}
              onSaved={async () => {
                setEditing(null);
                await refresh();
              }}
            />
          )}
          <ProductList
            companyId={companyId}
            listings={state.listings}
            onChange={refresh}
            onEdit={(listing) => {
              setEditing(listing);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function ProductList({
  companyId,
  listings,
  onChange,
  onEdit,
}: {
  companyId: string;
  listings: OwnListing[];
  onChange: () => Promise<void>;
  onEdit: (listing: OwnListing) => void;
}) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function setStatus(listing: OwnListing, status: "draft" | "active") {
    const db = browserSupabase();
    if (!db) return;
    setBusy(listing.id);
    setError("");
    const { error: failure } = await db
      .from("listings")
      .update({ status })
      .eq("id", listing.id);
    if (failure)
      setError(`We could not update ${listing.title}. ${failure.message}`);
    await onChange();
    setBusy("");
  }

  async function remove(listing: OwnListing) {
    if (!window.confirm(`Delete "${listing.title}"? This cannot be undone.`))
      return;
    const db = browserSupabase();
    if (!db) return;
    setBusy(listing.id);
    setError("");
    const paths = listing.documents
      .map((d) => d.storage_path)
      .filter((p): p is string => Boolean(p));
    const { error: failure } = await db
      .from("listings")
      .delete()
      .eq("id", listing.id);
    if (failure) {
      setError(`We could not delete ${listing.title}. ${failure.message}`);
    } else if (paths.length > 0) {
      await db.storage.from("listing-documents").remove(paths);
    }
    await onChange();
    setBusy("");
  }

  if (listings.length === 0) {
    return (
      <p className="mt-5 max-w-2xl rounded-2xl bg-surface px-4 py-10 text-center text-sm text-muted">
        You have not listed any products yet. Tap{" "}
        <strong className="text-ink">Add product</strong> to post your first
        one.
      </p>
    );
  }

  return (
    <div className="mt-6 space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
        {listings.map((listing) => (
          <OwnProductCard
            key={listing.id}
            companyId={companyId}
            listing={listing}
            busy={busy === listing.id}
            onEdit={() => onEdit(listing)}
            onToggle={() =>
              setStatus(
                listing,
                listing.status === "active" ? "draft" : "active",
              )
            }
            onDelete={() => remove(listing)}
            onChange={onChange}
            onError={setError}
          />
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------

// The specs shown on each card. Tapping one edits it right there; missing
// ones show as "+ Add" so gaps are easy to spot and fill.
type QuickKey =
  "purity" | "gravity" | "flash_point" | "packaging" | "moq" | "price";

const QUICK_FIELDS: { key: QuickKey; label: string; placeholder: string }[] = [
  { key: "price", label: "Price", placeholder: "310" },
  { key: "purity", label: "Purity", placeholder: "99.9%" },
  { key: "gravity", label: "Gravity", placeholder: "720" },
  { key: "flash_point", label: "Flash point", placeholder: "36 °C" },
  { key: "packaging", label: "Packing", placeholder: "180 kg drum" },
  { key: "moq", label: "Min. order", placeholder: "1 drum" },
];

function quickValue(listing: OwnListing, key: QuickKey) {
  if (key === "gravity") return String(gravityOf(listing) ?? "");
  if (key === "packaging") return packingOf(listing);
  if (key === "moq") return moqOf(listing);
  if (key !== "price") return listing[key] ?? "";
  return listing.price === null
    ? ""
    : `Rs ${Number(listing.price).toLocaleString("en-PK")}/${listing.price_unit}`;
}

function OwnProductCard({
  companyId,
  listing,
  busy,
  onEdit,
  onToggle,
  onDelete,
  onChange,
  onError,
}: {
  companyId: string;
  listing: OwnListing;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  onChange: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [field, setField] = useState<QuickKey | null>(null);
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState(listing.price_unit);
  const [saving, setSaving] = useState(false);
  const removed = listing.status === "removed";
  const cover = listing.images[0];

  function open(key: QuickKey) {
    if (removed) return;
    // Packing and minimum order have their own choices in the full editor.
    if (key === "packaging" || key === "moq") {
      onEdit();
      return;
    }
    setField(key);
    setValue(
      key === "price"
        ? listing.price === null
          ? ""
          : String(listing.price)
        : quickValue(listing, key),
    );
    setUnit(listing.price_unit);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db || !field) return;
    const text = value.trim();
    let change: Record<string, unknown>;
    if (field === "price") {
      const price = text === "" ? null : Number(text.replace(/,/g, ""));
      if (price !== null && !(price > 0)) {
        onError(
          "Enter a price above zero, or leave it empty to share it on enquiry.",
        );
        return;
      }
      change = { price, price_unit: unit };
    } else if (field === "gravity") {
      const gravity = text === "" ? null : parseGravity(text);
      if (text !== "" && gravity === null) {
        onError("Gravity is a number like 720. You can also type the density, like 0.720.");
        return;
      }
      change = { gravity };
    } else {
      change = { [field]: text || null };
    }
    setSaving(true);
    onError("");
    const { error } = await db
      .from("listings")
      .update(change)
      .eq("id", listing.id);
    if (error)
      onError(`We could not update ${listing.title}. ${error.message}`);
    await onChange();
    setSaving(false);
    setField(null);
  }

  async function addPhoto(files: FileList | null) {
    const original = files?.[0];
    const db = browserSupabase();
    if (!original || !db) return;
    setSaving(true);
    onError("");
    try {
      const file = await shrinkImage(original);
      const extension =
        file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const path = `${companyId}/${listing.id}/${crypto.randomUUID()}.${extension}`;
      const stored = await uploadFile(db, "listing-images", path, file);
      if (stored.error) throw new Error(uploadProblem(stored.error.message));
      const updated = await db
        .from("listings")
        .update({ images: [...listing.images, path] })
        .eq("id", listing.id);
      if (updated.error) throw new Error(updated.error.message);
      await onChange();
    } catch (failure) {
      onError(
        `The photo could not be added. ${failure instanceof Error ? failure.message : ""}`,
      );
    }
    setSaving(false);
  }

  const statusPill = {
    active: "bg-white text-black",
    draft: "bg-black text-white",
    removed: "bg-danger text-white",
  }[listing.status];
  const statusText = {
    active: "Live",
    draft: "Hidden",
    removed: "Removed by Tradene",
  }[listing.status];

  return (
    <li className={`flex flex-col ${busy || saving ? "opacity-60" : ""}`}>
      {/* Photo: tap to add one when there is none */}
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-surface">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- seller photos from storage
          <img
            src={photoUrl(cover)}
            alt={listing.title}
            className={`h-full w-full object-cover ${listing.status === "draft" ? "grayscale" : ""}`}
          />
        ) : (
          <label className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 text-sm text-muted hover:text-black">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-current text-xl">
              +
            </span>
            Add photo
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={removed || saving}
              onChange={(e) => {
                addPhoto(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
        <span
          className={`absolute left-2.5 top-2.5 rounded-full px-2 py-0.5 text-[11px] font-medium shadow-sm ${statusPill}`}
        >
          {statusText}
        </span>
        {listing.documents.length > 0 && (
          <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-black shadow-sm">
            {listing.documents.map((d) => d.kind).join(" · ")}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-0.5 pt-2.5">
        <p className="line-clamp-2 text-sm font-medium leading-snug text-black">
          {listing.title}
        </p>

        {/* Specs: tap to edit, dashed ones are missing */}
        {field ? (
          <form
            onSubmit={save}
            className="mt-2 space-y-2 rounded-xl bg-surface p-2.5"
          >
            <label
              htmlFor={`${listing.id}-${field}`}
              className="block text-xs font-medium text-ink"
            >
              {QUICK_FIELDS.find((f) => f.key === field)?.label}
              {field === "price" && " (Rs)"}
            </label>
            <div className="flex gap-1.5">
              <input
                id={`${listing.id}-${field}`}
                autoFocus
                value={value}
                inputMode={field === "price" ? "decimal" : undefined}
                maxLength={80}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setField(null)}
                placeholder={
                  QUICK_FIELDS.find((f) => f.key === field)?.placeholder
                }
                className="h-9 min-w-0 flex-1 rounded-lg border border-line-strong bg-white px-2.5 text-sm text-ink focus:border-black focus:outline-none"
              />
              {field === "price" && (
                <select
                  aria-label="Price per"
                  value={unit}
                  onChange={(e) =>
                    setUnit(e.target.value as OwnListing["price_unit"])
                  }
                  className="h-9 rounded-lg border border-line-strong bg-white px-1.5 text-sm"
                >
                  <option value="kg">/kg</option>
                  <option value="litre">/litre</option>
                  <option value="MT">/MT</option>
                </select>
              )}
            </div>
            <div className="flex gap-1.5">
              <button
                type="submit"
                disabled={saving}
                className="h-8 flex-1 rounded-full bg-black text-xs font-medium text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                onClick={() => setField(null)}
                className="h-8 flex-1 rounded-full border border-line-strong text-xs font-medium text-ink hover:border-black"
              >
                Cancel
              </button>
            </div>
            <p className="text-[11px] text-muted">
              Leave empty and save to remove it.
            </p>
          </form>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {/* Filled details first, then the missing ones to add. */}
            {[...QUICK_FIELDS]
              .sort(
                (x, y) =>
                  Number(!quickValue(listing, x.key)) -
                  Number(!quickValue(listing, y.key)),
              )
              .map(({ key, label }) => {
                const shown = quickValue(listing, key);
                return (
                  <li key={key}>
                    <button
                      type="button"
                      disabled={removed}
                      onClick={() => open(key)}
                      title={
                        shown
                          ? `Change ${label.toLowerCase()}`
                          : `Add ${label.toLowerCase()}`
                      }
                      className={
                        shown
                          ? "rounded-full bg-brand-tint px-2.5 py-1 text-left text-xs text-ink hover:bg-surface-hover"
                          : "rounded-full border border-dashed border-line-strong px-2.5 py-1 text-xs text-muted hover:border-black hover:text-black"
                      }
                    >
                      {shown ? (
                        <>
                          <span className="text-muted">{label} </span>
                          {shown}
                        </>
                      ) : (
                        `+ ${label}`
                      )}
                    </button>
                  </li>
                );
              })}
          </ul>
        )}

        {/* Actions */}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-xs font-medium">
          {!removed && (
            <button
              type="button"
              disabled={busy}
              onClick={onEdit}
              className="text-black underline-offset-2 hover:underline"
            >
              Edit all
            </button>
          )}
          {listing.status === "active" && (
            <Link
              href={`/listing/${listing.slug}`}
              className="text-black underline-offset-2 hover:underline"
            >
              View
            </Link>
          )}
          {!removed && (
            <button
              type="button"
              disabled={busy}
              onClick={onToggle}
              className="text-black underline-offset-2 hover:underline"
            >
              {listing.status === "active" ? "Hide" : "Show"}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onDelete}
            className="text-danger underline-offset-2 hover:underline"
          >
            Delete
          </button>
        </div>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------

// Optional details a seller can add one at a time. Only what they choose to
// add is shown, so a new seller starts with a short form.
type DetailKey =
  | "purity"
  | "gravity"
  | "density"
  | "flash_point"
  | "water_content"
  | "distillation_range"
  | "grade"
  | "form"
  | "origin"
  | "description";

const DETAILS: {
  key: DetailKey;
  label: string;
  placeholder: string;
  group: string;
}[] = [
  {
    key: "purity",
    label: "Purity",
    placeholder: "99.9% min",
    group: "Specification",
  },
  {
    key: "gravity",
    label: "Gravity",
    placeholder: "720",
    group: "Specification",
  },
  {
    key: "density",
    label: "Density (g/cm³)",
    placeholder: "0.720",
    group: "Specification",
  },
  {
    key: "flash_point",
    label: "Flash point",
    placeholder: "36 °C (Abel)",
    group: "Specification",
  },
  {
    key: "water_content",
    label: "Water content",
    placeholder: "0.05% max",
    group: "Specification",
  },
  {
    key: "distillation_range",
    label: "Distillation range",
    placeholder: "IBP 149 °C – FBP 210 °C",
    group: "Specification",
  },
  {
    key: "grade",
    label: "Grade",
    placeholder: "Industrial",
    group: "Specification",
  },
  {
    key: "form",
    label: "Appearance",
    placeholder: "Clear colourless liquid",
    group: "Specification",
  },
  {
    key: "origin",
    label: "Origin",
    placeholder: "South Korea",
    group: "Supply",
  },
  {
    key: "description",
    label: "Additional details",
    placeholder: "Uses, where it is stocked, delivery options.",
    group: "Supply",
  },
];

function ProductForm({
  companyId,
  chemicals,
  categories,
  listing,
  onCancel,
  onSaved,
}: {
  companyId: string;
  chemicals: ChemicalOption[];
  categories: Option[];
  /** The product being edited. Missing when adding a new one. */
  listing?: OwnListing;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  // When editing, start with the details the product already has.
  const [initialDetails] = useState<DetailKey[]>(() =>
    listing
      ? DETAILS.filter(({ key }) =>
          key === "gravity" ? gravityOf(listing) : key === "density" ? isDensity(listing.density) : listing[key],
        ).map(({ key }) => key)
      : // Gravity is what buyers look for first, so it is offered from the start.
        ["gravity"],
  );
  const [saving, setSaving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState(listing?.title ?? "");
  const [details, setDetails] = useState<DetailKey[]>(initialDetails);
  // Packing and minimum order. Older products may only have free text, kept
  // until the seller picks something here.
  const [packs, setPacks] = useState<PackOption[]>(() => readPacks(listing?.pack_options));
  const [moqQuantity, setMoqQuantity] = useState(
    listing?.moq_quantity ? String(listing.moq_quantity) : "",
  );
  const [moqUnit, setMoqUnit] = useState<MoqUnit>(
    (MOQ_UNITS as readonly string[]).includes(listing?.moq_unit ?? "")
      ? (listing!.moq_unit as MoqUnit)
      : "drum",
  );
  // Documents already uploaded, the ones the seller chose to remove, and new uploads.
  const existing = listing?.documents ?? [];
  const [removedDocuments, setRemovedDocuments] = useState<DocumentKind[]>([]);
  const [documents, setDocuments] = useState<DocumentKind[]>([]);
  // Photos already saved (storage paths) and new ones picked in this form.
  const [keptPhotos, setKeptPhotos] = useState<string[]>(listing?.images ?? []);
  const [newPhotos, setNewPhotos] = useState<{ file: File; preview: string }[]>(
    [],
  );
  const photoCount = keptPhotos.length + newPhotos.length;

  // Free the in-browser previews when the form closes.
  const previewsRef = useRef(newPhotos);
  useEffect(() => {
    previewsRef.current = newPhotos;
  }, [newPhotos]);
  useEffect(
    () => () =>
      previewsRef.current.forEach((p) => URL.revokeObjectURL(p.preview)),
    [],
  );

  async function addPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    const room = MAX_PHOTOS - photoCount;
    const chosen = Array.from(files).slice(0, Math.max(room, 0));
    if (files.length > room)
      setError(`You can add up to ${MAX_PHOTOS} photos.`);
    else setError("");
    setPreparing(true);
    const picked: { file: File; preview: string }[] = [];
    for (const original of chosen) {
      try {
        // Any phone photo works: big ones are shrunk, odd formats converted.
        const file = await shrinkImage(original);
        if (file.size > MAX_PHOTO_BYTES) {
          setError(
            `${original.name} is still too large after shrinking. Try another photo.`,
          );
          continue;
        }
        picked.push({ file, preview: URL.createObjectURL(file) });
      } catch {
        setError(
          `${original.name} could not be opened. Try a JPG or PNG photo.`,
        );
      }
    }
    setNewPhotos((current) => [...current, ...picked]);
    setPreparing(false);
  }

  function removeNewPhoto(preview: string) {
    URL.revokeObjectURL(preview);
    setNewPhotos(newPhotos.filter((p) => p.preview !== preview));
  }

  const keptDocuments = existing.filter(
    (d) => !removedDocuments.includes(d.kind),
  );
  const unusedDetails = DETAILS.filter((d) => !details.includes(d.key));
  const unusedDocuments = DOCUMENT_KINDS.filter(
    (d) =>
      !documents.includes(d.kind) &&
      !keptDocuments.some((k) => k.kind === d.kind),
  );

  function pickChemical(id: string) {
    const chemical = chemicals.find((c) => c.id === id);
    if (chemical && !title) setTitle(chemical.name);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim() || null;

    const files: { kind: DocumentKind; file: File }[] = [];
    for (const kind of documents) {
      const file = form.get(`doc-${kind}`);
      if (!(file instanceof File) || file.size === 0) continue;
      if (file.type.startsWith("image/")) {
        // Photos of certificates are shrunk but kept sharp enough to read.
        try {
          files.push({ kind, file: await shrinkImage(file, 2400) });
        } catch {
          setError(
            `The ${kind} photo could not be opened. Upload a JPG, PNG or PDF.`,
          );
          return;
        }
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(
          `The ${kind} file is larger than 10 MB. Upload a smaller scan.`,
        );
        return;
      }
      files.push({ kind, file });
    }

    const priceText = text("price");
    const price = priceText === null ? null : Number(priceText);
    if (price !== null && !(price > 0)) {
      setError(
        "Enter a price above zero, or leave it empty to share it on enquiry.",
      );
      return;
    }

    // Gravity: typed as 720, or as a density (0.720), or worked out from the
    // density box. A "density" of 720 is really a gravity.
    const gravityText = text("gravity");
    let densityText = text("density");
    let gravity = gravityText === null ? null : parseGravity(gravityText);
    if (gravityText !== null && gravity === null) {
      setError("Gravity is a number like 720. You can also type the density, like 0.720.");
      return;
    }
    if (densityText !== null && !isDensity(densityText)) {
      gravity ??= parseGravity(densityText);
      densityText = null;
    }
    gravity ??= parseGravity(densityText);

    const moqNumber = moqQuantity.trim() === "" ? null : Number(moqQuantity.replace(/,/g, ""));
    if (moqNumber !== null && !(moqNumber > 0)) {
      setError("The minimum order must be a number above zero, like 2. Leave it empty if there is none.");
      return;
    }
    const supply: Record<string, unknown> = {
      pack_options: packs,
      moq_quantity: moqNumber,
      moq_unit: moqNumber === null ? null : moqUnit,
    };
    // Keep the old free-text packing and minimum order until the seller
    // replaces them here; then store the new ones as text too.
    if (packs.length > 0 || !listing?.packaging) supply.packaging = formatPacks(packs) || null;
    if (moqNumber !== null || !listing?.moq) supply.moq = formatMoq(moqNumber, moqUnit) || null;

    setSaving(true);
    setError("");
    const productTitle = title.trim();
    const fields = {
      chemical_id: text("chemical"),
      category_id: text("category"),
      title: productTitle,
      // Details the seller did not add (or removed) are left empty.
      ...Object.fromEntries(DETAILS.map(({ key }) => [key, text(key)])),
      gravity,
      density: densityText,
      ...supply,
      price,
      price_unit: text("price_unit") ?? "kg",
      sample_available: form.get("sample") === "on",
    };

    // The id is chosen here rather than read back after saving: the rule
    // that decides who may see a listing cannot see a row while it is still
    // being inserted, so asking for it back is refused.
    const listingId = listing?.id ?? crypto.randomUUID();
    const saved = listing
      ? await db.from("listings").update(fields).eq("id", listing.id)
      : await db.from("listings").insert({
          ...fields,
          id: listingId,
          slug: slugify(productTitle),
          company_id: companyId,
          status: "active",
        });
    if (saved.error) {
      setError(`We could not save the product. ${saved.error.message}`);
      setSaving(false);
      return;
    }

    const failed: string[] = [];
    for (const kind of removedDocuments) {
      const old = existing.find((d) => d.kind === kind);
      const deleted = await db
        .from("listing_documents")
        .delete()
        .eq("listing_id", listingId)
        .eq("kind", kind);
      if (deleted.error) {
        failed.push(`removing ${kind} (${deleted.error.message})`);
      } else if (old?.storage_path) {
        await db.storage.from("listing-documents").remove([old.storage_path]);
      }
    }
    for (const { kind, file } of files) {
      const extension = file.name.includes(".")
        ? file.name.split(".").pop()
        : "pdf";
      const path = `${companyId}/${listingId}/${kind}-${crypto.randomUUID()}.${extension}`;
      const stored = await uploadFile(db, "listing-documents", path, file);
      const recorded = stored.error
        ? stored
        : await db
            .from("listing_documents")
            .insert({ listing_id: listingId, kind, storage_path: path });
      if (recorded.error)
        failed.push(`${kind} (${uploadProblem(recorded.error.message)})`);
    }

    // Photos: upload the new ones, then save the final list in order.
    const uploadedPhotos: string[] = [];
    for (const { file } of newPhotos) {
      const extension =
        file.type.split("/")[1] === "jpeg" ? "jpg" : file.type.split("/")[1];
      const path = `${companyId}/${listingId}/${crypto.randomUUID()}.${extension}`;
      const stored = await uploadFile(db, "listing-images", path, file);
      if (stored.error)
        failed.push(`photo ${file.name} (${uploadProblem(stored.error.message)})`);
      else uploadedPhotos.push(path);
    }
    const previousPhotos = listing?.images ?? [];
    const photos = [...keptPhotos, ...uploadedPhotos];
    if (photos.join("|") !== previousPhotos.join("|")) {
      const updated = await db
        .from("listings")
        .update({ images: photos })
        .eq("id", listingId);
      if (updated.error) {
        failed.push(`photos (${updated.error.message})`);
      } else {
        const dropped = previousPhotos.filter((p) => !keptPhotos.includes(p));
        if (dropped.length > 0)
          await db.storage.from("listing-images").remove(dropped);
      }
    }

    if (failed.length > 0) {
      setError(
        `The product was saved, but these changes failed: ${failed.join(", ")}. Edit the product and try again.`,
      );
      setSaving(false);
      return;
    }
    await onSaved();
  }

  const removeButtonClass =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-line-strong text-lg text-muted hover:bg-surface hover:text-ink";

  return (
    <form
      onSubmit={submit}
      className="mt-6 max-w-3xl space-y-8 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6"
    >
      {listing && (
        <h3 className="text-base font-semibold text-ink">
          Edit {listing.title}
        </h3>
      )}

      {/* The only required part */}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Chemical"
          htmlFor="chemical"
          hint="Not in the list? Message Tradene support to add it."
        >
          <select
            id="chemical"
            name="chemical"
            required
            defaultValue={listing?.chemical_id ?? ""}
            onChange={(e) => pickChemical(e.target.value)}
            className={inputClass}
          >
            <option value="" disabled>
              Choose one
            </option>
            {chemicals.map((c) => (
              <option key={c.id} value={c.id}>
                {c.cas === UNSORTED_CAS
                  ? "Not sure yet (Tradene will sort it)"
                  : `${c.name} (CAS ${c.cas})`}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Category" htmlFor="category">
          <select
            id="category"
            name="category"
            required
            defaultValue={listing?.category_id ?? ""}
            className={inputClass}
          >
            <option value="" disabled>
              Choose one
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field
            label="Product name"
            htmlFor="title"
            hint='As buyers should see it, e.g. "IPA 99.9%".'
          >
            <input
              id="title"
              name="title"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="grid grid-cols-[1fr_110px] gap-3 sm:col-span-2 sm:max-w-sm">
          <Field
            label="Price (Rs, optional)"
            htmlFor="price"
            hint="Leave empty to share it on enquiry."
          >
            <input
              id="price"
              name="price"
              type="number"
              min="0.01"
              step="0.01"
              defaultValue={listing?.price ?? ""}
              className={inputClass}
            />
          </Field>
          <Field label="Per" htmlFor="price_unit">
            <select
              id="price_unit"
              name="price_unit"
              defaultValue={listing?.price_unit ?? "kg"}
              className={inputClass}
            >
              <option value="kg">kg</option>
              <option value="litre">litre</option>
              <option value="MT">MT</option>
            </select>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
          <input
            type="checkbox"
            name="sample"
            defaultChecked={listing?.sample_available ?? false}
            className="h-4 w-4 accent-brand"
          />
          I can send buyers a sample
        </label>
      </div>

      {/* Optional photos */}
      <div className="border-t border-line pt-6">
        <h3 className="text-base font-semibold text-ink">Photos (optional)</h3>
        <p className="mt-1 text-sm text-muted">
          Up to {MAX_PHOTOS} photos, such as your drums, labels or stock. The
          first one is shown on your product card. JPG, PNG or WebP, up to 5 MB
          each.
        </p>

        {photoCount > 0 && (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ...keptPhotos.map((path) => ({
                key: path,
                src: photoUrl(path),
                saved: true,
              })),
              ...newPhotos.map((p) => ({
                key: p.preview,
                src: p.preview,
                saved: false,
              })),
            ].map((photo, index) => (
              <li
                key={photo.key}
                className="relative aspect-square overflow-hidden rounded-md border border-line bg-surface"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- previews and storage photos of any size */}
                <img
                  src={photo.src}
                  alt=""
                  className="h-full w-full object-cover"
                />
                {index === 0 && (
                  <span className="absolute left-1.5 top-1.5 bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-body">
                    Cover
                  </span>
                )}
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() =>
                    photo.saved
                      ? setKeptPhotos(keptPhotos.filter((p) => p !== photo.key))
                      : removeNewPhoto(photo.key)
                  }
                  className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center bg-white/90 text-base text-ink shadow hover:bg-white"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}

        {photoCount < MAX_PHOTOS && (
          <label className={`${secondaryButtonClass} mt-4 cursor-pointer`}>
            {preparing ? "Preparing photos…" : "+ Add photos"}
            <input
              type="file"
              multiple
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                addPhotos(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>

      {/* Optional details, added one at a time */}
      <div className="border-t border-line pt-6">
        <h3 className="text-base font-semibold text-ink">
          Specifications (optional)
        </h3>
        <p className="mt-1 text-sm text-muted">
          Add only what you know. Buyers contact sellers who show gravity,
          purity or flash point far more often. Gravity is the whole number
          (720); if you only know the density (0.720), type that and we show
          the gravity.
        </p>

        {details.length > 0 && (
          <div className="mt-4 space-y-4">
            {details.map((key) => {
              const detail = DETAILS.find((d) => d.key === key)!;
              return (
                <Field key={key} label={detail.label} htmlFor={key}>
                  <div className="flex gap-2">
                    {key === "description" ? (
                      <textarea
                        id={key}
                        name={key}
                        rows={3}
                        maxLength={600}
                        autoFocus={!initialDetails.includes(key)}
                        defaultValue={listing?.[key] ?? ""}
                        placeholder={detail.placeholder}
                        className={`${inputClass} h-auto py-2.5`}
                      />
                    ) : (
                      <input
                        id={key}
                        name={key}
                        maxLength={80}
                        inputMode={key === "gravity" ? "decimal" : undefined}
                        autoFocus={!initialDetails.includes(key)}
                        defaultValue={
                          !listing
                            ? ""
                            : key === "gravity"
                              ? (gravityOf(listing) ?? "")
                              : key === "density"
                                ? isDensity(listing.density)
                                  ? (listing.density ?? "")
                                  : ""
                                : (listing[key] ?? "")
                        }
                        placeholder={detail.placeholder}
                        className={inputClass}
                      />
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${detail.label}`}
                      onClick={() =>
                        setDetails(details.filter((d) => d !== key))
                      }
                      className={removeButtonClass}
                    >
                      ×
                    </button>
                  </div>
                </Field>
              );
            })}
          </div>
        )}

        {unusedDetails.length > 0 && (
          <select
            aria-label="Add a specification"
            value=""
            onChange={(e) => {
              if (e.target.value)
                setDetails([...details, e.target.value as DetailKey]);
            }}
            className={`${inputClass} mt-4 sm:max-w-xs`}
          >
            <option value="">+ Add a specification</option>
            {["Specification", "Supply"].map((group) => (
              <optgroup
                key={group}
                label={group === "Supply" ? "Supply details" : "Specifications"}
              >
                {unusedDetails
                  .filter((d) => d.group === group)
                  .map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        )}
      </div>

      <PackingSection
        packs={packs}
        onPacks={setPacks}
        moqQuantity={moqQuantity}
        onMoqQuantity={setMoqQuantity}
        moqUnit={moqUnit}
        onMoqUnit={setMoqUnit}
        oldPackaging={listing?.packaging && readPacks(listing.pack_options).length === 0 ? listing.packaging : ""}
        oldMoq={listing?.moq && !listing.moq_quantity ? listing.moq : ""}
      />

      {/* Optional documents */}
      <div className="border-t border-line pt-6">
        <h3 className="text-base font-semibold text-ink">
          Documents (optional)
        </h3>
        <p className="mt-1 text-sm text-muted">
          A COA builds trust with buyers. Black out customer names, NTNs, LC,
          invoice and container numbers first: signed-in buyers can open these
          files.
        </p>

        {keptDocuments.length > 0 && (
          <ul className="mt-4 overflow-hidden rounded-md border border-line">
            {keptDocuments.map(({ kind }) => (
              <li
                key={kind}
                className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-sm last:border-b-0"
              >
                <span className="text-ink">
                  {DOCUMENT_KINDS.find((d) => d.kind === kind)?.label}
                  <span className="text-muted"> · uploaded</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setRemovedDocuments([...removedDocuments, kind])
                  }
                  className="font-medium text-danger hover:underline"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {removedDocuments.length > 0 && (
          <p className="mt-2 text-sm text-muted">
            {removedDocuments.join(", ")} will be removed when you save.{" "}
            <button
              type="button"
              onClick={() => setRemovedDocuments([])}
              className="font-medium text-brand hover:underline"
            >
              Undo
            </button>
          </p>
        )}

        {documents.length > 0 && (
          <div className="mt-4 space-y-4">
            {documents.map((kind) => {
              const doc = DOCUMENT_KINDS.find((d) => d.kind === kind)!;
              return (
                <Field
                  key={kind}
                  label={doc.label}
                  htmlFor={`doc-${kind}`}
                  hint="PDF, JPG or PNG, up to 10 MB."
                >
                  <div className="flex items-center gap-2">
                    <input
                      id={`doc-${kind}`}
                      name={`doc-${kind}`}
                      type="file"
                      required
                      accept="application/pdf,image/*"
                      className={fileInputClass}
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${doc.label}`}
                      onClick={() =>
                        setDocuments(documents.filter((d) => d !== kind))
                      }
                      className={removeButtonClass}
                    >
                      ×
                    </button>
                  </div>
                </Field>
              );
            })}
          </div>
        )}

        {unusedDocuments.length > 0 && (
          <select
            aria-label="Add a document"
            value=""
            onChange={(e) => {
              if (e.target.value)
                setDocuments([...documents, e.target.value as DocumentKind]);
            }}
            className={`${inputClass} mt-4 sm:max-w-xs`}
          >
            <option value="">+ Add a document</option>
            {unusedDocuments.map((d) => (
              <option key={d.kind} value={d.kind}>
                {d.label}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="space-y-3 border-t border-line pt-6">
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={saving || preparing}
            className={primaryButtonClass}
          >
            {saving ? "Saving…" : listing ? "Save changes" : "Publish product"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className={secondaryButtonClass}
          >
            Cancel
          </button>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </form>
  );
}
