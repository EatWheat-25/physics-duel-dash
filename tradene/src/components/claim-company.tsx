"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { claimProblem, savePendingClaim } from "@/lib/claim";
import { Notice, primaryButtonClass } from "./form";
import { SignInForm } from "./sign-in-form";

type Company = { name: string; city: string; products: number };

type State =
  | { step: "loading" }
  | { step: "invalid" }
  | { step: "ready"; company: Company; signedIn: boolean; email: string }
  | { step: "claiming"; company: Company }
  | { step: "error"; company: Company; message: string };

/**
 * Takes over a company Tradene staff set up. Signed in: one button. Signed
 * out: sign in here first; the claim then finishes on the account page.
 */
export function ClaimCompany() {
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "loading" });
  const [code, setCode] = useState("");

  useEffect(() => {
    const db = browserSupabase();
    const found = decodeURIComponent(window.location.pathname.split("/").pop() ?? "");
    if (!db || !found) {
      Promise.resolve().then(() => setState({ step: "invalid" }));
      return;
    }
    let cancelled = false;
    let company: Company | null = null;
    let session: { email: string } | null | undefined;

    // Shows the Claim button as soon as both the company and the sign-in
    // are known, and again whenever someone signs in on this page.
    function show() {
      if (cancelled || !company || session === undefined) return;
      // Signed out: keep the code so the claim finishes after signing in.
      if (!session) savePendingClaim(found);
      const ready = company;
      setState((current) =>
        current.step === "claiming" || current.step === "error"
          ? current
          : { step: "ready", company: ready, signedIn: Boolean(session), email: session?.email ?? "" },
      );
    }

    db.rpc("claim_preview", { code: found }).then((preview) => {
      if (cancelled) return;
      const row = (preview.data as { name: string; city: string; products: number }[] | null)?.[0];
      if (preview.error || !row) {
        savePendingClaim(null);
        setState({ step: "invalid" });
        return;
      }
      setCode(found);
      company = { name: row.name, city: row.city, products: Number(row.products) };
      show();
    });
    const { data } = db.auth.onAuthStateChange((_event, current) => {
      session = current ? { email: current.user.email ?? "" } : null;
      show();
    });
    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, []);

  async function claim(company: Company) {
    const db = browserSupabase();
    if (!db) return;
    setState({ step: "claiming", company });
    const { error } = await db.rpc("claim_company", { code });
    if (error) {
      setState({ step: "error", company, message: claimProblem(error.message) });
      return;
    }
    savePendingClaim(null);
    router.replace("/account");
  }

  if (state.step === "loading") return <p className="text-sm text-muted">Checking your link…</p>;

  if (state.step === "invalid") {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">This link does not work</h1>
        <p className="mt-2 text-sm text-body">
          It may have expired, been used already, or been replaced by a newer link. Ask the person
          who sent it for a new one.
        </p>
        <Link href="/" className={`mt-6 ${primaryButtonClass}`}>
          Go to Tradene
        </Link>
      </div>
    );
  }

  const { company } = state;
  return (
    <div>
      <p className="text-sm font-medium text-muted">Your company on Tradene</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">{company.name}</h1>
      <p className="mt-1 text-sm text-body">
        {company.city}
        {company.products > 0 &&
          ` · ${company.products} ${company.products === 1 ? "product" : "products"} already listed`}
      </p>
      <p className="mt-4 text-sm text-body">
        Tradene set up this company page for you. Claim it to edit your details and products and to
        answer buyers. It&rsquo;s free.
      </p>

      {state.step === "ready" && state.signedIn ? (
        <div className="mt-6 space-y-3">
          <button type="button" onClick={() => claim(company)} className={`w-full ${primaryButtonClass}`}>
            Claim {company.name}
          </button>
          <p className="text-xs text-muted">
            Signed in as {state.email}. This company will belong to this account.
          </p>
        </div>
      ) : state.step === "claiming" ? (
        <button type="button" disabled className={`mt-6 w-full ${primaryButtonClass}`}>
          Claiming…
        </button>
      ) : state.step === "error" ? (
        <div className="mt-6">
          <Notice tone="error">{state.message}</Notice>
        </div>
      ) : (
        <div className="mt-6 border-t border-line pt-2">
          <p className="mt-4 text-sm font-medium text-ink">Sign in to claim it</p>
          <SignInForm />
        </div>
      )}
    </div>
  );
}
