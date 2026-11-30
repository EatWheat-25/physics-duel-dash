"use client";

import { businessTypes } from "@/lib/types";

/** "Friends Chemicals" → "friends-chemicals-x7k2", unique enough for a company address. */
export function slugify(name: string) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "company"}-${suffix}`;
}

/** Buttons to choose one or more business types (Importer, Trader…). */
export function BusinessTypePicker({
  selected,
  disabled = false,
  onToggle,
}: {
  selected: string[];
  disabled?: boolean;
  onToggle: (type: string) => void;
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {businessTypes.map((type) => {
        const on = selected.includes(type);
        return (
          <li key={type}>
            <button
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => onToggle(type)}
              className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium disabled:opacity-50 ${
                on
                  ? "bg-black text-white hover:bg-brand-dark"
                  : "border border-line-strong text-ink hover:border-black"
              }`}
            >
              {on && <span aria-hidden="true">✓</span>}
              {type}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
