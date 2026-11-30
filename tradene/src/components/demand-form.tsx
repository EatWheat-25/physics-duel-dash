"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { cities } from "@/lib/types";
import { demandUnits, type DemandUnit } from "@/lib/demand-format";
import { Field, Notice, inputClass, primaryButtonClass, secondaryButtonClass } from "./form";

/** The narrow unit picker beside a number box (inputClass without full width). */
const unitSelectClass = `${inputClass.replace("w-full", "")} w-28 shrink-0`;

type Draft = {
  title: string;
  quantity: string;
  unit: DemandUnit;
  targetPrice: string;
  budget: string;
  showPrice: boolean;
  city: string;
  neededBy: string;
  repeat: "once" | "monthly";
  details: string;
};

const empty: Draft = {
  title: "",
  quantity: "",
  unit: "kg",
  targetPrice: "",
  budget: "",
  showPrice: true,
  city: "",
  neededBy: "",
  repeat: "once",
  details: "",
};

/** "1,200" or "1200.5" to a number; blank to null; anything else to NaN. */
function amount(text: string) {
  const cleaned = text.replace(/[,\s]/g, "");
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : NaN;
}

/**
 * Posting a demand, or changing one (?edit=<id>). The buyer chooses whether
 * sellers see their price and budget.
 */
export function DemandForm() {
  const router = useRouter();
  const editId = useSearchParams().get("edit");
  const [me, setMe] = useState<string | null | undefined>(undefined);
  const [draft, setDraft] = useState<Draft>(empty);
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const db = browserSupabase();
    if (!db) {
      Promise.resolve().then(() => setMe(null));
      return;
    }
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      setMe(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Changing an existing demand: fill the form with it.
  useEffect(() => {
    const db = browserSupabase();
    if (!db || !me || !editId) return;
    db.from("demands")
      .select("*")
      .eq("id", editId)
      .maybeSingle()
      .then(({ data }) => {
        setLoadingEdit(false);
        if (!data) {
          setError("We could not find that demand in your account.");
          return;
        }
        setDraft({
          title: data.title,
          quantity: data.quantity?.toString() ?? "",
          unit: data.unit,
          targetPrice: data.target_price?.toString() ?? "",
          budget: data.budget?.toString() ?? "",
          showPrice: data.show_price,
          city: data.city ?? "",
          neededBy: data.needed_by ?? "",
          repeat: data.repeat,
          details: data.details ?? "",
        });
      });
  }, [me, editId]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db || !me) return;

    const quantity = amount(draft.quantity);
    const targetPrice = amount(draft.targetPrice);
    const budget = amount(draft.budget);
    if (draft.title.trim().length < 2) return setError("Say what you want to buy.");
    if (Number.isNaN(quantity)) return setError("The quantity must be a number, like 500.");
    if (Number.isNaN(targetPrice)) return setError("The price must be a number of rupees, like 120.");
    if (Number.isNaN(budget)) return setError("The budget must be a number of rupees, like 600000.");

    const row = {
      title: draft.title.trim(),
      details: draft.details.trim() || null,
      quantity,
      unit: draft.unit,
      target_price: targetPrice,
      budget,
      show_price: draft.showPrice,
      city: draft.city.trim() || null,
      needed_by: draft.neededBy || null,
      repeat: draft.repeat,
    };

    setSaving(true);
    setError("");
    const result = editId
      ? await db.from("demands").update(row).eq("id", editId).select("id").single()
      : await db.from("demands").insert(row).select("id").single();
    setSaving(false);
    if (result.error) {
      setError(`Your demand was not saved. ${result.error.message}`);
      return;
    }
    router.push(`/demands/${result.data.id}`);
  }

  if (me === undefined || loadingEdit) {
    return <p className="text-sm text-muted">Loading…</p>;
  }
  if (me === null) {
    return (
      <div className="rounded-xl border border-line bg-white p-8 text-center shadow-card">
        <p className="text-body">Sign in to post what you want to buy.</p>
        <Link href="/sign-in" className={`mt-4 ${primaryButtonClass}`}>
          Sign in
        </Link>
      </div>
    );
  }

  const hasPrice = Boolean(draft.targetPrice.trim() || draft.budget.trim());

  return (
    <form onSubmit={save} className="space-y-6 rounded-xl border border-line bg-white p-5 shadow-card sm:p-7">
      <Field label="What do you want to buy?" htmlFor="title" hint="For example: Steam coal, 5800 GCV">
        <input
          id="title"
          value={draft.title}
          onChange={(e) => set("title", e.target.value)}
          maxLength={120}
          required
          className={inputClass}
        />
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Quantity" htmlFor="quantity">
          <div className="flex gap-2">
            <input
              id="quantity"
              inputMode="decimal"
              value={draft.quantity}
              onChange={(e) => set("quantity", e.target.value)}
              placeholder="500"
              className={`${inputClass} min-w-0 flex-1`}
            />
            <select
              aria-label="Unit"
              value={draft.unit}
              onChange={(e) => set("unit", e.target.value as DemandUnit)}
              className={unitSelectClass}
            >
              {demandUnits.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </Field>
        <Field label="How often" htmlFor="repeat">
          <select
            id="repeat"
            value={draft.repeat}
            onChange={(e) => set("repeat", e.target.value as Draft["repeat"])}
            className={inputClass}
          >
            <option value="once">One time</option>
            <option value="monthly">Every month</option>
          </select>
        </Field>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label={`Your price (Rs per ${draft.unit})`} htmlFor="price" hint="Optional">
          <input
            id="price"
            inputMode="decimal"
            value={draft.targetPrice}
            onChange={(e) => set("targetPrice", e.target.value)}
            placeholder="120"
            className={inputClass}
          />
        </Field>
        <Field label="Total budget (Rs)" htmlFor="budget" hint="Optional">
          <input
            id="budget"
            inputMode="decimal"
            value={draft.budget}
            onChange={(e) => set("budget", e.target.value)}
            placeholder="600,000"
            className={inputClass}
          />
        </Field>
      </div>

      {/* Price privacy */}
      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-medium text-ink">Who can see your price and budget?</legend>
        <div className="mt-1 grid gap-2 sm:grid-cols-2">
          {[
            { value: true, title: "Everyone", text: "Sellers see your price and can match it." },
            { value: false, title: "Only me", text: "Sellers see what you want, and send their own price." },
          ].map((option) => (
            <label
              key={String(option.value)}
              className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${
                draft.showPrice === option.value ? "border-ink bg-surface" : "border-line hover:bg-surface"
              }`}
            >
              <input
                type="radio"
                name="show-price"
                checked={draft.showPrice === option.value}
                onChange={() => set("showPrice", option.value)}
                className="mt-1 accent-current"
              />
              <span>
                <span className="block text-sm font-medium text-ink">{option.title}</span>
                <span className="block text-sm text-muted">{option.text}</span>
              </span>
            </label>
          ))}
        </div>
        {!hasPrice && (
          <p className="mt-2 text-xs text-muted">You have not given a price or budget, so there is nothing to hide yet.</p>
        )}
      </fieldset>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Delivery city" htmlFor="city">
          <input
            id="city"
            list="demand-cities"
            value={draft.city}
            onChange={(e) => set("city", e.target.value)}
            maxLength={60}
            placeholder="Lahore"
            className={inputClass}
          />
          <datalist id="demand-cities">
            {cities.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Needed by" htmlFor="needed-by" hint="Optional">
          <input
            id="needed-by"
            type="date"
            value={draft.neededBy}
            onChange={(e) => set("neededBy", e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>

      <Field
        label="Details"
        htmlFor="details"
        hint="Grade, specification, packaging, delivery and payment terms. Optional."
      >
        <textarea
          id="details"
          value={draft.details}
          onChange={(e) => set("details", e.target.value)}
          rows={5}
          maxLength={2000}
          className={`${inputClass} h-auto py-2.5`}
        />
      </Field>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={saving} className={primaryButtonClass}>
          {saving ? "Saving…" : editId ? "Save changes" : "Post demand"}
        </button>
        <Link href={editId ? "/account" : "/demands"} className={secondaryButtonClass}>
          Cancel
        </Link>
        <p className="w-full text-xs text-muted">
          Your demand stays up for 30 days. Sellers reply with offers in your Messages.
        </p>
      </div>
    </form>
  );
}
