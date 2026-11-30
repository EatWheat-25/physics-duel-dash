"use client";

// The quick way to list a product: photos, a name and a description written
// however the seller likes. The chemical and specification are picked out of
// the text with fixed rules (see parse-listing), shown back for a quick check,
// and saved. Anything that was not recognised still goes live under "Other"
// for Tradene staff to sort.

import { useEffect, useMemo, useRef, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { MAX_PHOTOS } from "@/lib/types";
import { shrinkImage } from "@/lib/shrink-image";
import {
  UNSORTED_CAS,
  parseListing,
  type ParseChemical,
  type SpecKey,
} from "@/lib/parse-listing";
import { formatMoq, formatPacks, isDensity, parseGravity, type MoqUnit, type PackOption } from "@/lib/supply";
import type { DocumentKind } from "@/lib/types";
import {
  NewDocuments,
  PackingSection,
  readDocuments,
  uploadDocuments,
  uploadFile,
  uploadProblem,
} from "./product-extras";
import { Notice, inputClass, primaryButtonClass, secondaryButtonClass } from "./form";

const SPEC_LABELS: Record<SpecKey, string> = {
  purity: "Purity",
  gravity: "Gravity",
  density: "Density",
  flash_point: "Flash point",
  water_content: "Water content",
  distillation_range: "Distillation range",
  grade: "Grade",
  packaging: "Packaging",
  moq: "Minimum order",
  origin: "Origin",
};
const SPEC_KEYS = Object.keys(SPEC_LABELS) as SpecKey[];

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

type Unit = "kg" | "MT" | "litre";

function slugify(name: string) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "product"}-${Math.random().toString(36).slice(2, 6)}`;
}

export function QuickPost({
  companyId,
  chemicals,
  categories,
  onCancel,
  onSaved,
}: {
  companyId: string;
  chemicals: ParseChemical[];
  categories: { id: string; name: string }[];
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  // What the seller changed by hand wins over what was read from the text.
  const [chemicalChoice, setChemicalChoice] = useState<string | undefined>();
  const [categoryChoice, setCategoryChoice] = useState<string | undefined>();
  const [specEdits, setSpecEdits] = useState<Partial<Record<SpecKey, string>>>({});
  const [removed, setRemoved] = useState<SpecKey[]>([]);
  const [priceEdit, setPriceEdit] = useState<string | undefined>();
  const [unitEdit, setUnitEdit] = useState<Unit | undefined>();
  const [photos, setPhotos] = useState<{ file: File; preview: string }[]>([]);
  const [packs, setPacks] = useState<PackOption[]>([]);
  const [moqQuantity, setMoqQuantity] = useState("");
  const [moqUnit, setMoqUnit] = useState<MoqUnit>("drum");
  const [documents, setDocuments] = useState<DocumentKind[]>([]);
  const [saving, setSaving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");

  const parsed = useMemo(
    () => parseListing(title, description, chemicals),
    [title, description, chemicals],
  );

  const unsorted = chemicals.find((c) => c.cas === UNSORTED_CAS);
  const otherCategory = categories.find((c) => c.name === "Other");
  const sortable = chemicals
    .filter((c) => c.cas !== UNSORTED_CAS)
    .sort((a, b) => a.name.localeCompare(b.name));

  const chemicalId = chemicalChoice ?? parsed.chemicalId ?? "";
  const chemical = chemicals.find((c) => c.id === chemicalId);
  const categoryId =
    categoryChoice ?? chemical?.category_id ?? otherCategory?.id ?? categories[0]?.id ?? "";

  const specValue = (key: SpecKey) =>
    removed.includes(key) ? "" : (specEdits[key] ?? parsed.specs[key] ?? "");
  const shownSpecs = SPEC_KEYS.filter(
    (key) => !removed.includes(key) && (key in specEdits || parsed.specs[key]),
  );
  const price = priceEdit ?? (parsed.price === null ? "" : String(parsed.price));
  const unit: Unit = unitEdit ?? parsed.priceUnit ?? "kg";
  const hasText = title.trim() !== "" || description.trim() !== "";
  // Details the seller can add by hand. Packing and minimum order have their own section.
  const addableSpecs = SPEC_KEYS.filter(
    (key) => key !== "packaging" && key !== "moq" && !shownSpecs.includes(key),
  );

  // Free the in-browser photo previews when the form closes.
  const previewsRef = useRef(photos);
  useEffect(() => {
    previewsRef.current = photos;
  }, [photos]);
  useEffect(() => () => previewsRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  async function addPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    const room = MAX_PHOTOS - photos.length;
    const chosen = Array.from(files).slice(0, Math.max(room, 0));
    if (files.length > room) setError(`You can add up to ${MAX_PHOTOS} photos.`);
    else setError("");
    setPreparing(true);
    const picked: { file: File; preview: string }[] = [];
    for (const original of chosen) {
      try {
        // Any phone photo works: big ones are shrunk, odd formats converted.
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
    setPhotos((current) => [...current, ...picked]);
    setPreparing(false);
  }


  function removePhoto(preview: string) {
    URL.revokeObjectURL(preview);
    setPhotos(photos.filter((p) => p.preview !== preview));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    const name = title.trim();
    if (!name) {
      setError("Give the product a name.");
      return;
    }
    const finalChemical = chemicalId || unsorted?.id;
    if (!finalChemical || !categoryId) {
      setError("Choose which chemical this is.");
      return;
    }
    const priceValue = price.trim() === "" ? null : Number(price.replace(/,/g, ""));
    if (priceValue !== null && !(priceValue > 0)) {
      setError("Enter a price above zero, or leave it empty to share it on enquiry.");
      return;
    }
    const moqNumber = moqQuantity.trim() === "" ? null : Number(moqQuantity.replace(/,/g, ""));
    if (moqNumber !== null && !(moqNumber > 0)) {
      setError("The minimum order must be a number above zero, like 2. Leave it empty if there is none.");
      return;
    }
    const docs = await readDocuments(new FormData(event.currentTarget), documents);
    if ("error" in docs) {
      setError(docs.error);
      return;
    }

    setSaving(true);
    setError("");
    // The id is chosen here: the visibility rule cannot see a row while it
    // is being inserted, so reading it back after saving is refused.
    const listingId = crypto.randomUUID();
    const specs = Object.fromEntries(
      SPEC_KEYS.map((key) => [key, specValue(key).trim() || null]),
    );
    // Gravity is stored as a number; a density typed as 720 is really a gravity.
    const gravity = parseGravity(specs.gravity) ?? parseGravity(specs.density);
    if (specs.density && !isDensity(specs.density)) specs.density = null;
    specs.gravity = gravity === null ? null : String(gravity);
    // Packing and minimum order chosen below win over what was read from the text.
    if (packs.length > 0) specs.packaging = formatPacks(packs);
    if (moqNumber !== null) specs.moq = formatMoq(moqNumber, moqUnit);
    const saved = await db.from("listings").insert({
      id: listingId,
      slug: slugify(name),
      company_id: companyId,
      chemical_id: finalChemical,
      category_id: categoryId,
      title: name,
      description: description.trim() || null,
      ...specs,
      price: priceValue,
      price_unit: unit,
      sample_available: parsed.sample,
      status: "active",
      pack_options: packs,
      moq_quantity: moqNumber,
      moq_unit: moqNumber === null ? null : moqUnit,
    });
    if (saved.error) {
      setError(`We could not post the product. ${saved.error.message}`);
      setSaving(false);
      return;
    }

    const uploaded: string[] = [];
    const failed: string[] = [];
    for (const { file } of photos) {
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const path = `${companyId}/${listingId}/${crypto.randomUUID()}.${extension}`;
      const stored = await uploadFile(db, "listing-images", path, file);
      if (stored.error) failed.push(`photo ${file.name} (${uploadProblem(stored.error.message)})`);
      else uploaded.push(path);
    }
    if (uploaded.length > 0) {
      const updated = await db.from("listings").update({ images: uploaded }).eq("id", listingId);
      if (updated.error) failed.push("saving the photo list");
    }
    failed.push(...(await uploadDocuments(db, companyId, listingId, docs.files)));
    if (failed.length > 0) {
      setError(
        `The product is posted, but these failed: ${failed.join(", ")}. Use Edit to add them again.`,
      );
      setSaving(false);
      return;
    }
    await onSaved();
  }

  return (
    <form
      onSubmit={submit}
      className="mt-6 max-w-3xl space-y-6 rounded-2xl border border-line bg-white p-5 sm:p-6"
    >
      <div>
        <h3 className="text-lg font-semibold text-ink">Post a product</h3>
        <p className="mt-1 text-sm text-muted">
          Start with the name, like &ldquo;MTT 780 gravity&rdquo;. We pick out the chemical,
          gravity and purity from it; add price, packing and anything missing below.
        </p>
      </div>

      {/* Photos */}
      <div>
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {photos.map((photo, index) => (
            <li
              key={photo.preview}
              className="relative aspect-square overflow-hidden rounded-xl bg-surface"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
              <img src={photo.preview} alt="" className="h-full w-full object-cover" />
              {index === 0 && (
                <span className="absolute left-1 top-1 rounded-full bg-white px-1.5 text-[10px] font-medium text-ink">
                  Cover
                </span>
              )}
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => removePhoto(photo.preview)}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm text-ink"
              >
                ×
              </button>
            </li>
          ))}
          {photos.length < MAX_PHOTOS && (
            <li>
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line-strong text-xs text-muted hover:border-ink hover:text-ink">
                <span className="text-2xl leading-none">{preparing ? "…" : "+"}</span>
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
            </li>
          )}
        </ul>
      </div>

      <div className="space-y-3">
        <label className="block">
          <span className="text-sm font-medium text-ink">Product name</span>
          <input
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Toluene 99.9%"
            className={`${inputClass} mt-1.5`}
          />
        </label>
      </div>

      {/* The product's details, filled in from what was typed */}
      {hasText && (
        <div className="rounded-xl bg-surface p-4">
          <p className="text-sm font-semibold text-ink">Product details</p>
          <p className="mt-0.5 text-xs text-muted">
            Filled in from what you typed. Fix anything wrong, add what is missing. Empty is fine.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="text-muted">Chemical</span>
              <select
                value={chemicalId}
                onChange={(e) => setChemicalChoice(e.target.value)}
                className={`${inputClass} mt-1`}
              >
                <option value="">Not sure (Tradene will sort it)</option>
                {sortable.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-muted">
                {chemicalChoice !== undefined
                  ? "Chosen by you"
                  : parsed.matchedBy === "cas"
                    ? "Found from the CAS number"
                    : parsed.matchedBy === "name"
                      ? "Found from the name"
                      : parsed.matchedBy === "spelling"
                        ? "Closest match to how it is spelled"
                        : "Not recognised. It will still be posted."}
              </span>
            </label>
            <label className="block text-sm">
              <span className="text-muted">Category</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryChoice(e.target.value)}
                className={`${inputClass} mt-1`}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            {shownSpecs.map((key) => (
              <label key={key} className="block text-sm">
                <span className="text-muted">{SPEC_LABELS[key]}</span>
                <span className="mt-1 flex gap-2">
                  <input
                    value={specValue(key)}
                    onChange={(e) => setSpecEdits({ ...specEdits, [key]: e.target.value })}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${SPEC_LABELS[key]}`}
                    onClick={() => setRemoved([...removed, key])}
                    className="h-11 w-11 shrink-0 rounded-md border border-line-strong bg-white text-muted hover:text-ink"
                  >
                    ×
                  </button>
                </span>
              </label>
            ))}

            <div className="grid grid-cols-[1fr_96px] gap-2 text-sm">
              <label className="block">
                <span className="text-muted">Price (Rs)</span>
                <input
                  inputMode="decimal"
                  value={price}
                  onChange={(e) => setPriceEdit(e.target.value)}
                  placeholder="On enquiry"
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="block">
                <span className="text-muted">Per</span>
                <select
                  value={unit}
                  onChange={(e) => setUnitEdit(e.target.value as Unit)}
                  className={`${inputClass} mt-1`}
                >
                  <option value="kg">kg</option>
                  <option value="litre">litre</option>
                  <option value="MT">MT</option>
                </select>
              </label>
            </div>
          </div>

          {addableSpecs.length > 0 && (
            <select
              aria-label="Add a detail"
              value=""
              onChange={(e) => {
                const key = e.target.value as SpecKey;
                if (!key) return;
                setRemoved(removed.filter((k) => k !== key));
                setSpecEdits({ ...specEdits, [key]: specEdits[key] ?? "" });
              }}
              className={`${inputClass} mt-3 sm:max-w-xs`}
            >
              <option value="">+ Add a detail (gravity, purity…)</option>
              {addableSpecs.map((key) => (
                <option key={key} value={key}>
                  {SPEC_LABELS[key]}
                </option>
              ))}
            </select>
          )}

          {parsed.sample && (
            <p className="mt-3 text-xs text-muted">Marked as: samples available.</p>
          )}
        </div>
      )}

      <PackingSection
        packs={packs}
        onPacks={setPacks}
        moqQuantity={moqQuantity}
        onMoqQuantity={setMoqQuantity}
        moqUnit={moqUnit}
        onMoqUnit={setMoqUnit}
        oldPackaging=""
        oldMoq=""
      />

      <div className="border-t border-line pt-6">
        <h3 className="text-base font-semibold text-ink">Documents (optional)</h3>
        <p className="mt-1 text-sm text-muted">
          A COA builds trust with buyers. Black out customer names, NTNs, LC, invoice and
          container numbers first: signed-in buyers can open these files.
        </p>
        <NewDocuments chosen={documents} onChange={setDocuments} />
      </div>

      <div className="border-t border-line pt-6">
        <label className="block">
          <span className="text-base font-semibold text-ink">
            Additional details <span className="text-sm font-normal text-muted">(optional)</span>
          </span>
          <span className="mt-1 block text-sm text-muted">
            Anything else buyers should know. Specs typed here, like &ldquo;gravity 720&rdquo;
            or &ldquo;Rs 310/kg&rdquo;, are added to the details above.
          </span>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={"Imported from Korea, COA available.\nDelivery across Lahore."}
            className={`${inputClass} mt-2 h-auto py-2.5`}
          />
        </label>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <button type="submit" disabled={saving || preparing} className={primaryButtonClass}>
          {saving ? "Posting…" : "Post product"}
        </button>
        <button type="button" onClick={onCancel} className={secondaryButtonClass}>
          Cancel
        </button>
      </div>
    </form>
  );
}
