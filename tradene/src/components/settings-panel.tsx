"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { applyTheme, readTheme, type Theme } from "@/lib/theme";

const THEMES: { value: Theme; label: string; hint: string }[] = [
  { value: "light", label: "Light", hint: "White background" },
  { value: "dark", label: "Dark", hint: "Easier on the eyes at night" },
  { value: "system", label: "Same as device", hint: "Follows your phone or computer" },
];

/** A tiny drawing of the site in each theme, so the choice is easy to see. */
function ThemePreview({ theme }: { theme: Theme }) {
  const light = { bg: "#ffffff", fg: "#000000", tile: "#f0f0f0", text: "#d4d4d4" };
  const dark = { bg: "#111111", fg: "#f2f2f2", tile: "#262626", text: "#3b3b3b" };
  const half = (c: typeof light, clip?: string) => (
    <g clipPath={clip}>
      <rect width="120" height="76" fill={c.bg} />
      <rect x="10" y="10" width="22" height="7" rx="3.5" fill={c.fg} />
      <rect x="86" y="10" width="24" height="7" rx="3.5" fill={c.fg} />
      <rect x="10" y="26" width="30" height="30" rx="6" fill={c.tile} />
      <rect x="45" y="26" width="30" height="30" rx="6" fill={c.tile} />
      <rect x="80" y="26" width="30" height="30" rx="6" fill={c.tile} />
      <rect x="10" y="61" width="22" height="4" rx="2" fill={c.text} />
      <rect x="45" y="61" width="22" height="4" rx="2" fill={c.text} />
      <rect x="80" y="61" width="22" height="4" rx="2" fill={c.text} />
    </g>
  );
  return (
    <svg viewBox="0 0 120 76" className="w-full rounded-lg border border-line" aria-hidden="true">
      <defs>
        <clipPath id="right-half">
          <rect x="60" width="60" height="76" />
        </clipPath>
      </defs>
      {theme === "dark" ? half(dark) : half(light)}
      {theme === "system" && half(dark, "url(#right-half)")}
    </svg>
  );
}

/**
 * The switch for email alerts about new messages and offers. The emails
 * themselves are sent by the database (see 0015_email_alerts.sql).
 */
function EmailAlerts() {
  const [on, setOn] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const db = browserSupabase();
    if (!db) return;
    let cancelled = false;
    (async () => {
      const { data: auth } = await db.auth.getUser();
      if (!auth.user || cancelled) return;
      setEmail(auth.user.email ?? "");
      const { data } = await db.from("profiles").select("email_alerts").eq("id", auth.user.id).maybeSingle();
      if (!cancelled) setOn(data?.email_alerts ?? true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle() {
    const db = browserSupabase();
    if (!db || on === null) return;
    const next = !on;
    setSaving(true);
    setError("");
    const { data: auth } = await db.auth.getUser();
    const { error: saveError } = auth.user
      ? await db.from("profiles").update({ email_alerts: next }).eq("id", auth.user.id)
      : { error: new Error("Not signed in") };
    setSaving(false);
    if (saveError) {
      setError("Could not save. Please try again.");
      return;
    }
    setOn(next);
  }

  return (
    <section aria-labelledby="email-alerts" className="border-t border-line pt-8">
      <h2 id="email-alerts" className="text-lg font-semibold text-ink">
        Email alerts
      </h2>
      <div className="mt-4 flex items-start justify-between gap-4 rounded-2xl border border-line px-4 py-3.5">
        <div>
          <p className="text-sm font-medium text-ink">New messages and offers</p>
          <p className="mt-0.5 text-xs text-muted">
            {email ? <>Sent to {email}. </> : null}
            At most one email per conversation every 15 minutes, and only if you have not read the message.
          </p>
          {error && <p className="mt-1 text-xs text-danger">{error}</p>}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on === true}
          aria-label="Email alerts for new messages and offers"
          disabled={on === null || saving}
          onClick={toggle}
          className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
            on ? "bg-black" : "bg-line-strong"
          }`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
              on ? "translate-x-5" : ""
            }`}
          />
        </button>
      </div>
    </section>
  );
}

export function SettingsPanel() {
  // The page is drawn before the saved choice is known; it fills in on load.
  const [theme, setTheme] = useState<Theme | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the saved choice once
    setTheme(readTheme());
    const db = browserSupabase();
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_event, session) => setSignedIn(Boolean(session)));
    return () => data.subscription.unsubscribe();
  }, []);

  function choose(next: Theme) {
    setTheme(next);
    applyTheme(next);
  }

  return (
    <div className="space-y-10">
      <section aria-labelledby="appearance">
        <h2 id="appearance" className="text-lg font-semibold text-ink">
          Appearance
        </h2>
        <p className="mt-1 text-sm text-muted">Saved on this device.</p>
        <div role="radiogroup" aria-labelledby="appearance" className="mt-4 grid gap-3 sm:grid-cols-3">
          {THEMES.map(({ value, label, hint }) => {
            const on = theme === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${label}: ${hint}`}
                onClick={() => choose(value)}
                className={`flex flex-col gap-3 rounded-2xl border p-3 text-left ${
                  on ? "border-black ring-1 ring-black" : "border-line-strong hover:border-black"
                }`}
              >
                <ThemePreview theme={value} />
                <span className="flex items-start gap-2.5 px-1">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      on ? "border-black bg-black" : "border-line-strong"
                    }`}
                  >
                    {on && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-ink">{label}</span>
                    <span className="block text-xs text-muted">{hint}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {signedIn && <EmailAlerts />}

      <section aria-labelledby="account" className="border-t border-line pt-8">
        <h2 id="account" className="text-lg font-semibold text-ink">
          Account
        </h2>
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {signedIn ? (
            <>
              <li>
                <Link href="/account" className="flex items-center justify-between px-4 py-3.5 text-sm text-ink hover:bg-surface">
                  My account and products <span aria-hidden="true">›</span>
                </Link>
              </li>
              <li>
                <Link href="/messages" className="flex items-center justify-between px-4 py-3.5 text-sm text-ink hover:bg-surface">
                  Messages <span aria-hidden="true">›</span>
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => browserSupabase()?.auth.signOut()}
                  className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm text-danger hover:bg-surface"
                >
                  Sign out
                </button>
              </li>
            </>
          ) : (
            <li>
              <Link href="/sign-in" className="flex items-center justify-between px-4 py-3.5 text-sm text-ink hover:bg-surface">
                Sign in or create an account <span aria-hidden="true">›</span>
              </Link>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
