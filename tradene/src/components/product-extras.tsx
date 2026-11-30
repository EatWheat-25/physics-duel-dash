"use client";

// Parts shared by "Post a product" and the full product editor: packing and
// minimum order, and the optional documents (COA, TDS, SDS).

import type { SupabaseClient } from "@supabase/supabase-js";
import { inputClass, Field } from "./form";
import { shrinkImage } from "@/lib/shrink-image";
import { reportError } from "@/lib/report-error";
import type { DocumentKind } from "@/lib/types";
import {
  MOQ_UNITS,
  PACK_INFO,
  PACK_TYPES,
  PACK_UNITS,
  type MoqUnit,
  type PackOption,
  type PackType,
  type PackUnit,
} from "@/lib/supply";

export const DOCUMENT_KINDS: { kind: DocumentKind; label: string }[] = [
  { kind: "COA", label: "Certificate of Analysis (COA)" },
  { kind: "TDS", label: "Technical Data Sheet (TDS)" },
  { kind: "SDS", label: "Safety Data Sheet (SDS)" },
];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const fileInputClass =
  "block w-full text-sm text-body file:mr-3 file:h-11 file:border file:border-solid file:rounded-md file:border-line-strong file:bg-white file:px-4 file:font-medium file:text-ink";
const removeButtonClass =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-line-strong text-lg text-muted hover:bg-surface hover:text-ink";

/**
 * Picks new documents to upload: choose COA, TDS or SDS, then a file for
 * each. The files are read from the form on submit (inputs "doc-COA" etc.).
 */
export function NewDocuments({
  chosen,
  onChange,
  exclude = [],
}: {
  chosen: DocumentKind[];
  onChange: (next: DocumentKind[]) => void;
  exclude?: DocumentKind[];
}) {
  const unused = DOCUMENT_KINDS.filter((d) => !chosen.includes(d.kind) && !exclude.includes(d.kind));
  return (
    <>
      {chosen.length > 0 && (
        <div className="mt-4 space-y-4">
          {chosen.map((kind) => {
            const doc = DOCUMENT_KINDS.find((d) => d.kind === kind)!;
            return (
              <Field key={kind} label={doc.label} htmlFor={`doc-${kind}`} hint="PDF, JPG or PNG, up to 10 MB.">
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
                    onClick={() => onChange(chosen.filter((d) => d !== kind))}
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
      {unused.length > 0 && (
        <select
          aria-label="Add a document"
          value=""
          onChange={(e) => {
            if (e.target.value) onChange([...chosen, e.target.value as DocumentKind]);
          }}
          className={`${inputClass} mt-4 sm:max-w-xs`}
        >
          <option value="">+ Add a document</option>
          {unused.map((d) => (
            <option key={d.kind} value={d.kind}>
              {d.label}
            </option>
          ))}
        </select>
      )}
    </>
  );
}

/** Reads the chosen document files from the form. Returns an error message instead when one is unusable. */
export async function readDocuments(
  form: FormData,
  kinds: DocumentKind[],
): Promise<{ files: { kind: DocumentKind; file: File }[] } | { error: string }> {
  const files: { kind: DocumentKind; file: File }[] = [];
  for (const kind of kinds) {
    const file = form.get(`doc-${kind}`);
    if (!(file instanceof File) || file.size === 0) continue;
    if (file.type.startsWith("image/")) {
      // Photos of certificates are shrunk but kept sharp enough to read.
      try {
        files.push({ kind, file: await shrinkImage(file, 2400) });
      } catch {
        return { error: `The ${kind} photo could not be opened. Upload a JPG, PNG or PDF.` };
      }
      continue;
    }
    if (file.size > MAX_FILE_BYTES) {
      return { error: `The ${kind} file is larger than 10 MB. Upload a smaller scan.` };
    }
    try {
      // Read now, so a file picked on a phone can't go missing before upload.
      files.push({ kind, file: new File([await file.arrayBuffer()], file.name, { type: file.type }) });
    } catch {
      return { error: `The ${kind} file could not be read. Pick it again.` };
    }
  }
  return { files };
}

/**
 * Uploads one file to storage, trying a second time if the first attempt
 * fails (phone connections drop). A failure is also sent to the error
 * alerts with the reason, so staff can see why.
 */
export async function uploadFile(db: SupabaseClient, bucket: string, path: string, file: File) {
  let stored = await db.storage.from(bucket).upload(path, file);
  if (stored.error) stored = await db.storage.from(bucket).upload(path, file);
  if (stored.error && !/already exists|Duplicate/i.test(stored.error.message)) {
    reportError(new Error(`Upload to ${bucket} failed: ${stored.error.message} (${file.type}, ${file.size} bytes)`));
    return stored;
  }
  return { data: stored.data, error: null };
}

/** Says why an upload failed, in words a seller understands. */
export function uploadProblem(message: string) {
  if (/maximum allowed size|too large|payload/i.test(message)) return "too large";
  if (/mime|type .* not supported|invalid.*type/i.test(message)) return "file type not accepted";
  if (/fetch|network|load failed|timeout/i.test(message)) return "connection dropped";
  if (/row-level security|policy|unauthori[sz]ed|jwt/i.test(message)) return "not allowed, try signing in again";
  return message;
}

/** Uploads documents for a product. Returns the ones that failed. */
export async function uploadDocuments(
  db: SupabaseClient,
  companyId: string,
  listingId: string,
  files: { kind: DocumentKind; file: File }[],
) {
  const failed: string[] = [];
  for (const { kind, file } of files) {
    const extension = file.name.includes(".") ? file.name.split(".").pop() : "pdf";
    const path = `${companyId}/${listingId}/${kind}-${crypto.randomUUID()}.${extension}`;
    const stored = await uploadFile(db, "listing-documents", path, file);
    const recorded = stored.error
      ? stored
      : await db.from("listing_documents").insert({ listing_id: listingId, kind, storage_path: path });
    if (recorded.error) failed.push(`${kind} (${uploadProblem(recorded.error.message)})`);
  }
  return failed;
}

// ---------------------------------------------------------------------------

const MOQ_LABELS: Record<MoqUnit, string> = {
  kg: "kg",
  MT: "MT (tonnes)",
  litre: "litres",
  bottle: "bottles",
  can: "cans",
  drum: "drums",
  tanker: "tankers",
};

/**
 * How the product is sold: which of bottle, can, drum and tanker the seller
 * offers and how much each holds, and the smallest order they accept.
 */
export function PackingSection({
  packs,
  onPacks,
  moqQuantity,
  onMoqQuantity,
  moqUnit,
  onMoqUnit,
  oldPackaging,
  oldMoq,
}: {
  packs: PackOption[];
  onPacks: (next: PackOption[]) => void;
  moqQuantity: string;
  onMoqQuantity: (next: string) => void;
  moqUnit: MoqUnit;
  onMoqUnit: (next: MoqUnit) => void;
  oldPackaging: string;
  oldMoq: string;
}) {
  const offered = (type: PackType) => packs.find((p) => p.type === type);

  function toggle(type: PackType) {
    if (offered(type)) {
      onPacks(packs.filter((p) => p.type !== type));
      return;
    }
    const info = PACK_INFO[type];
    const next = [...packs, { type, size: info.size, unit: info.unit }];
    onPacks(PACK_TYPES.filter((t) => next.some((p) => p.type === t)).map((t) => next.find((p) => p.type === t)!));
  }

  function change(type: PackType, patch: Partial<PackOption>) {
    onPacks(packs.map((p) => (p.type === type ? { ...p, ...patch } : p)));
  }

  const smallInput =
    "h-10 rounded-md border border-line-strong bg-white px-2.5 text-sm text-ink focus:border-brand focus:outline-none";

  return (
    <div className="border-t border-line pt-6">
      <h3 className="text-base font-semibold text-ink">Packing and minimum order</h3>
      <p className="mt-1 text-sm text-muted">
        Tick every way you sell it and how much each one holds. Buyers see this on your
        product card.
      </p>
      {oldPackaging && (
        <p className="mt-2 text-sm text-body">
          Now shown as &ldquo;{oldPackaging}&rdquo;. Tick below to replace it.
        </p>
      )}

      <ul className="mt-4 space-y-2">
        {PACK_TYPES.map((type) => {
          const info = PACK_INFO[type];
          const pack = offered(type);
          return (
            <li
              key={type}
              className={`rounded-xl border px-3 py-2.5 ${pack ? "border-black" : "border-line-strong"}`}
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="flex min-w-36 cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(pack)}
                    onChange={() => toggle(type)}
                    className="h-4 w-4 accent-current"
                  />
                  <span>
                    <span className="font-medium text-ink">{info.label}</span>
                    <span className="block text-xs text-muted">{info.hint}</span>
                  </span>
                </label>
                {pack && (
                  <div className="flex items-center gap-2">
                    <input
                      aria-label={`${info.label} size`}
                      inputMode="decimal"
                      value={pack.size ?? ""}
                      onChange={(e) => {
                        const value = Number(e.target.value.replace(/,/g, ""));
                        change(type, { size: e.target.value.trim() === "" || !(value > 0) ? null : value });
                      }}
                      placeholder={type === "tanker" ? "e.g. 40000" : "Size"}
                      className={`${smallInput} w-28`}
                    />
                    <select
                      aria-label={`${info.label} unit`}
                      value={pack.unit}
                      onChange={(e) => change(type, { unit: e.target.value as PackUnit })}
                      className={smallInput}
                    >
                      {PACK_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u === "litre" ? "litres" : u === "lb" ? "pounds" : "kg"}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-muted">
        Check the unit: drums are usually 215 litres, but some are sold by kg or pounds.
        The tanker size is optional.
      </p>

      <div className="mt-5">
        <label htmlFor="moq_quantity" className="text-sm font-medium text-ink">
          Minimum order <span className="font-normal text-muted">(optional)</span>
        </label>
        {oldMoq && (
          <p className="mt-1 text-sm text-body">Now shown as &ldquo;{oldMoq}&rdquo;. Fill in below to replace it.</p>
        )}
        <div className="mt-1.5 flex gap-2 sm:max-w-sm">
          <input
            id="moq_quantity"
            inputMode="decimal"
            value={moqQuantity}
            onChange={(e) => onMoqQuantity(e.target.value)}
            placeholder="2"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <select
            aria-label="Minimum order unit"
            value={moqUnit}
            onChange={(e) => onMoqUnit(e.target.value as MoqUnit)}
            className={`${inputClass.replace("w-full", "")} w-40 shrink-0`}
          >
            {MOQ_UNITS.map((u) => (
              <option key={u} value={u}>
                {MOQ_LABELS[u]}
              </option>
            ))}
          </select>
        </div>
        <p className="mt-1.5 text-sm text-muted">The smallest order you accept, e.g. 2 drums or 1 tanker.</p>
      </div>
    </div>
  );
}
