"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { Logo } from "../site-header";
import { Notice, primaryButtonClass } from "../form";
import { BOT_CHECK_SITE_KEY, BotCheck } from "../bot-check";
import { ADMIN_EMAIL } from "@/lib/features";
import { Overview } from "./overview";
import { Companies } from "./companies";
import { Licences } from "./licences";
import { Chemicals } from "./chemicals";
import { Listings } from "./listings";
import { Unsorted } from "./unsorted";
import { AuditLog } from "./audit-log";
import { ReferencePrices } from "./reference-prices";
import { Reports } from "./reports";

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "reports", label: "Reports" },
  { id: "companies", label: "Companies" },
  { id: "licences", label: "Licences" },
  { id: "chemicals", label: "Chemicals" },
  { id: "listings", label: "Listings" },
  { id: "unsorted", label: "Unsorted" },
  { id: "market", label: "Market prices" },
  { id: "audit", label: "Audit log" },
] as const;

type TabId = (typeof tabs)[number]["id"];

type Access =
  | { status: "checking" }
  | { status: "signed-out" }
  | { status: "denied"; email: string }
  | { status: "admin"; email: string; userId: string };

export function AdminApp() {
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("tab");
  const tab: TabId = tabs.some((t) => t.id === requested) ? (requested as TabId) : "overview";

  const [access, setAccess] = useState<Access>({ status: "checking" });
  const [userId, setUserId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    const db = browserSupabase();
    if (!db) {
      Promise.resolve().then(() => setUserId(null));
      return;
    }
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // The database decides who is staff. This check only picks which screen to
  // show; every admin query is enforced again by the access rules.
  useEffect(() => {
    const db = browserSupabase();
    if (!db || userId === undefined) return;
    if (userId === null) {
      Promise.resolve().then(() => setAccess({ status: "signed-out" }));
      return;
    }
    let cancelled = false;
    (async () => {
      const [{ data: auth }, level, profile] = await Promise.all([
        db.auth.getSession(),
        db.auth.mfa.getAuthenticatorAssuranceLevel(),
        db.from("profiles").select("is_admin").eq("id", userId).maybeSingle(),
      ]);
      if (cancelled) return;
      const email = (auth.session?.user.email ?? "").toLowerCase();
      if (email !== ADMIN_EMAIL || !profile.data?.is_admin) {
        setAccess({ status: "denied", email });
        return;
      }
      // The admin account without the phone code yet: finish signing in.
      if (level.data?.currentLevel !== "aal2") {
        router.replace("/admin/login");
        return;
      }
      setAccess({ status: "admin", email, userId });
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, router]);

  useEffect(() => {
    if (access.status === "signed-out") router.replace("/admin/login");
  }, [access.status, router]);

  if (access.status === "checking" || access.status === "signed-out") {
    return <p className="p-8 text-sm text-muted">Checking access…</p>;
  }

  if (access.status === "denied") {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="text-xl font-semibold text-ink">This area is for Tradene staff</h1>
        <p className="mt-2 text-body">
          {access.email ? `${access.email} does not` : "This account does not"} have
          admin access.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className={primaryButtonClass}>
            Go to the site
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
          <Logo />
          <span className="rounded-sm bg-ink px-1.5 py-0.5 text-xs font-medium text-white">
            Admin
          </span>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-muted sm:inline">{access.email}</span>
            <Link href="/" className="font-medium text-body hover:text-brand">
              View site
            </Link>
            <button
              type="button"
              onClick={() => browserSupabase()?.auth.signOut()}
              className="font-medium text-body hover:text-brand"
            >
              Sign out
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 [scrollbar-width:none]">
          {tabs.map((item) => (
            <Link
              key={item.id}
              href={`/admin?tab=${item.id}`}
              aria-current={item.id === tab ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${
                item.id === tab
                  ? "border-brand text-brand"
                  : "border-transparent text-body hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6">
        {tab === "overview" && <Overview />}
        {tab === "reports" && <Reports adminId={access.userId} />}
        {tab === "companies" && <Companies />}
        {tab === "licences" && <Licences adminId={access.userId} />}
        {tab === "chemicals" && <Chemicals />}
        {tab === "listings" && <Listings />}
        {tab === "unsorted" && <Unsorted />}
        {tab === "market" && <ReferencePrices adminId={access.userId} />}
        {tab === "audit" && <AuditLog />}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------

type LoginStep =
  | { step: "checking" }
  | { step: "email" }
  | { step: "code"; email: string }
  | { step: "enroll"; factorId: string; qr: string; secret: string }
  | { step: "verify"; factorId: string }
  | { step: "wrong-account"; email: string };

/**
 * Staff sign-in, in two steps: a code emailed to the admin address, then a
 * code from the authenticator app on the admin's phone. The first time, the
 * app is set up by scanning a QR code. No password.
 */
export function AdminLogin() {
  const router = useRouter();
  const [state, setState] = useState<LoginStep>({ step: "checking" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [botToken, setBotToken] = useState("");
  const [botReset, setBotReset] = useState(0);

  // Works out the next step from the current session. Only called on arrival
  // and after each step, never on every sign-in event: setting up the app
  // twice would leave a stray factor behind.
  const nextStep = useCallback(async () => {
    const db = browserSupabase();
    if (!db) {
      setState({ step: "email" });
      return;
    }
    const { data: auth } = await db.auth.getSession();
    const session = auth.session;
    if (!session) {
      setState({ step: "email" });
      return;
    }
    const email = (session.user.email ?? "").toLowerCase();
    if (email !== ADMIN_EMAIL) {
      setState({ step: "wrong-account", email });
      return;
    }
    const level = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (level.data?.currentLevel === "aal2") {
      router.replace("/admin");
      return;
    }
    const factors = await db.auth.mfa.listFactors();
    if (factors.error) {
      setError(`Could not check the authenticator. ${factors.error.message}`);
      setState({ step: "email" });
      return;
    }
    const ready = factors.data.totp[0];
    if (ready) {
      setState({ step: "verify", factorId: ready.id });
      return;
    }
    // Clear any half-finished setup, then start a fresh one.
    for (const factor of factors.data.all) {
      if (factor.factor_type === "totp" && factor.status !== "verified") {
        await db.auth.mfa.unenroll({ factorId: factor.id });
      }
    }
    const enrolled = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "Tradene admin" });
    if (enrolled.error || enrolled.data.type !== "totp") {
      setError(
        `Could not set up the authenticator. ${enrolled.error?.message ?? ""} Check that TOTP is enabled in Supabase (Authentication -> Multi-Factor).`,
      );
      setState({ step: "email" });
      return;
    }
    setState({
      step: "enroll",
      factorId: enrolled.data.id,
      qr: enrolled.data.totp.qr_code,
      secret: enrolled.data.totp.secret,
    });
  }, [router]);

  useEffect(() => {
    Promise.resolve().then(nextStep);
  }, [nextStep]);

  async function sendCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db) return;
    const email = String(new FormData(event.currentTarget).get("email")).trim().toLowerCase();
    if (email !== ADMIN_EMAIL) {
      setError("Only the Tradene admin email can sign in here.");
      return;
    }
    if (BOT_CHECK_SITE_KEY && !botToken) {
      setError("Checking you are not a robot. Wait a second and try again.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: failure } = await db.auth.signInWithOtp({
      email,
      // Only the admin address gets this far, so creating its account is fine.
      options: botToken ? { captchaToken: botToken } : undefined,
    });
    setBotReset((n) => n + 1);
    setBusy(false);
    if (failure) {
      setError(
        /captcha/i.test(failure.message)
          ? "The robot check did not pass. Wait a second and try again."
          : /rate limit|security purposes/i.test(failure.message)
            ? "A code was sent very recently. Wait a minute, then try again."
            : `Could not send the code. ${failure.message}`,
      );
      return;
    }
    setState({ step: "code", email });
  }

  async function checkEmailCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db || state.step !== "code") return;
    const token = String(new FormData(event.currentTarget).get("code")).replace(/\D/g, "");
    setBusy(true);
    setError("");
    const { error: failure } = await db.auth.verifyOtp({ email: state.email, token, type: "email" });
    setBusy(false);
    if (failure) {
      setError("That code is wrong or has expired. Check the latest email.");
      return;
    }
    await nextStep();
  }

  async function checkAppCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db || (state.step !== "verify" && state.step !== "enroll")) return;
    const code = String(new FormData(event.currentTarget).get("totp")).replace(/\D/g, "");
    setBusy(true);
    setError("");
    const { error: failure } = await db.auth.mfa.challengeAndVerify({ factorId: state.factorId, code });
    setBusy(false);
    if (failure) {
      setError("That code is wrong. Codes change every 30 seconds: use the one showing now.");
      return;
    }
    router.replace("/admin");
  }

  async function signOut() {
    await browserSupabase()?.auth.signOut();
    setError("");
    setState({ step: "email" });
  }

  const inputClass =
    "h-11 w-full rounded-md border border-line-strong bg-white px-3 text-ink focus:border-brand focus:outline-none";
  const codeInput = `${inputClass} text-center text-lg tracking-[0.3em]`;

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4">
      <div className="w-full max-w-sm rounded-xl border border-line bg-white shadow-card p-7">
        <div className="flex items-center gap-2">
          <Logo />
          <span className="rounded-sm bg-ink px-1.5 py-0.5 text-xs font-medium text-white">
            Admin
          </span>
        </div>
        <h1 className="mt-6 text-xl font-semibold tracking-tight text-ink">Staff sign in</h1>

        {state.step === "checking" && <p className="mt-5 text-sm text-muted">Checking…</p>}

        {state.step === "email" && (
          <form onSubmit={sendCode} className="mt-5 space-y-4">
            <p className="text-sm text-body">Step 1 of 2: we email a code to the admin address.</p>
            <div>
              <label htmlFor="email" className="text-sm font-medium text-ink">
                Admin email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="username"
                className={`mt-1.5 ${inputClass}`}
              />
            </div>
            <BotCheck onToken={setBotToken} resetKey={botReset} />
            <button type="submit" disabled={busy} className={`w-full ${primaryButtonClass}`}>
              {busy ? "Sending…" : "Email me a code"}
            </button>
          </form>
        )}

        {state.step === "code" && (
          <form onSubmit={checkEmailCode} className="mt-5 space-y-4">
            <p className="text-sm text-body">
              Step 1 of 2: type the code we sent to <strong>{state.email}</strong>.
            </p>
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={10}
              placeholder="123456"
              aria-label="Code from the email"
              className={codeInput}
            />
            <button type="submit" disabled={busy} className={`w-full ${primaryButtonClass}`}>
              {busy ? "Checking…" : "Continue"}
            </button>
          </form>
        )}

        {state.step === "enroll" && (
          <form onSubmit={checkAppCode} className="mt-5 space-y-4">
            <p className="text-sm text-body">
              Step 2 of 2, first time only: open Google Authenticator (or any authenticator app)
              on your phone, tap <strong>+</strong> and scan this code.
            </p>
            {/* Always black on white with a margin, also in dark mode: phones cannot read it otherwise. */}
            <div className="mx-auto w-fit rounded-lg p-4" style={{ background: "#ffffff" }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- QR code from Supabase as an SVG data URL */}
              <img
                src={state.qr}
                alt="QR code for the authenticator app"
                className="block h-52 w-52"
                style={{ background: "#ffffff", colorScheme: "light" }}
              />
            </div>
            <div className="rounded-md border border-line p-3 text-sm text-body">
              <p>
                Can&rsquo;t scan? In the app choose <strong>Enter a setup key</strong>: account{" "}
                <strong>Tradene</strong>, key below, type <strong>Time based</strong>.
              </p>
              <p className="mt-2 select-all break-all font-mono text-sm text-ink">{state.secret}</p>
            </div>
            <p className="text-sm text-body">Then type the 6-digit code the app shows.</p>
            <input
              name="totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              aria-label="Code from the authenticator app"
              className={codeInput}
            />
            <button type="submit" disabled={busy} className={`w-full ${primaryButtonClass}`}>
              {busy ? "Checking…" : "Finish setup"}
            </button>
          </form>
        )}

        {state.step === "verify" && (
          <form onSubmit={checkAppCode} className="mt-5 space-y-4">
            <p className="text-sm text-body">
              Step 2 of 2: type the 6-digit code from the authenticator app on your phone.
            </p>
            <input
              name="totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              placeholder="123456"
              aria-label="Code from the authenticator app"
              className={codeInput}
            />
            <button type="submit" disabled={busy} className={`w-full ${primaryButtonClass}`}>
              {busy ? "Checking…" : "Open admin"}
            </button>
          </form>
        )}

        {state.step === "wrong-account" && (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-body">
              You are signed in as <strong>{state.email}</strong>, which is not the admin account.
            </p>
            <button type="button" onClick={signOut} className={`w-full ${primaryButtonClass}`}>
              Sign out and use the admin email
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
      </div>
    </div>
  );
}
