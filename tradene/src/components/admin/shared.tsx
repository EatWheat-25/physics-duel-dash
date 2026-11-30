"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";

/** Unwraps a Supabase result, turning a failed query into a thrown error. */
export function must<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

/**
 * Loads data for an admin section and lets the section reload it after a
 * change. `key` restarts the load when a filter changes.
 */
export function useLoad<T>(loader: (db: SupabaseClient) => Promise<T>, key = "") {
  const [state, setState] = useState<{ data: T | null; error: string }>({
    data: null,
    error: "",
  });
  const [version, setVersion] = useState(0);
  const run = useEffectEvent(loader);

  useEffect(() => {
    const db = browserSupabase();
    if (!db) return;
    let cancelled = false;
    run(db).then(
      (data) => {
        if (!cancelled) setState({ data, error: "" });
      },
      (failure: Error) => {
        if (!cancelled) setState({ data: null, error: failure.message });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, version]);

  return { ...state, reload: () => setVersion((v) => v + 1) };
}

export const tableClass = "w-full text-left text-sm";
export const thClass =
  "whitespace-nowrap border-b border-line bg-surface px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-muted";
export const tdClass = "border-b border-line px-4 py-3 align-top";
export const smallInputClass =
  "h-9 rounded-md border border-line-strong bg-white px-2.5 text-sm text-ink focus:border-brand focus:outline-none";
export const smallButtonClass =
  "inline-flex h-9 items-center rounded-md border border-line-strong bg-white px-3 text-sm font-medium text-ink hover:bg-surface disabled:opacity-50";
export const smallPrimaryClass =
  "inline-flex h-9 items-center rounded-md bg-brand px-3 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50";
export const smallDangerClass =
  "inline-flex h-9 items-center rounded-md border border-danger/40 bg-white px-3 text-sm font-medium text-danger hover:bg-danger-tint disabled:opacity-50";

const pillTones: Record<string, string> = {
  pending: "bg-notice-tint text-notice",
  draft: "bg-notice-tint text-notice",
  restricted: "bg-notice-tint text-notice",
  approved: "bg-brand-tint text-brand",
  active: "bg-brand-tint text-brand",
  open: "bg-brand-tint text-brand",
  rejected: "bg-danger-tint text-danger",
  removed: "bg-danger-tint text-danger",
  banned: "bg-danger-tint text-danger",
};

export function StatusPill({ value }: { value: string }) {
  return (
    <span
      className={`inline-block rounded-sm px-1.5 py-0.5 text-xs font-medium capitalize ${
        pillTones[value] ?? "bg-surface text-body"
      }`}
    >
      {value}
    </span>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <div>
          <h2 className="font-semibold text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function TableState({
  loading,
  error,
  empty,
}: {
  loading: boolean;
  error: string;
  empty: string | false;
}) {
  if (error) return <p className="px-4 py-6 text-sm text-danger">Could not load: {error}</p>;
  if (loading) return <p className="px-4 py-6 text-sm text-muted">Loading…</p>;
  if (empty) return <p className="px-4 py-8 text-center text-sm text-muted">{empty}</p>;
  return null;
}

export function dateLabel(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function Filters<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          aria-pressed={option === value}
          className={`rounded-full border px-3 py-1 text-sm capitalize ${
            option === value
              ? "border-brand bg-brand-tint font-medium text-brand"
              : "border-line-strong bg-white text-body hover:bg-surface"
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
