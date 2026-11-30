"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";
import { Notice, primaryButtonClass } from "./form";
import { safeNext } from "@/lib/claim";

const TYPES: EmailOtpType[] = ["email", "magiclink", "signup", "invite", "recovery", "email_change"];


/**
 * Finishes signing in from the emailed link (?token_hash=…&type=…). The
 * link carries everything needed, so it works when opened in the Gmail app
 * or on another device.
 */
export function ConfirmSignIn() {
  const router = useRouter();
  const [problem, setProblem] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenHash = params.get("token_hash");
    const type = params.get("type") as EmailOtpType | null;
    const next = safeNext(params.get("next"));
    const db = browserSupabase();

    if (!db || !tokenHash || !type || !TYPES.includes(type)) {
      Promise.resolve().then(() =>
        setProblem("This sign-in link is not complete. Ask for a new one."),
      );
      return;
    }
    db.auth.verifyOtp({ token_hash: tokenHash, type }).then(({ error }) => {
      if (!error) {
        router.replace(next);
        return;
      }
      setProblem(
        /expired|invalid/i.test(error.message)
          ? "This sign-in link has expired or was already used. Ask for a new one; each link works once."
          : `We could not sign you in. ${error.message}`,
      );
    });
  }, [router]);

  if (!problem) {
    return <p className="text-center text-sm text-muted">Signing you in…</p>;
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">That link did not work</h1>
      <Notice tone="error">{problem}</Notice>
      <Link href="/sign-in" className={`w-full ${primaryButtonClass}`}>
        Get a new sign-in email
      </Link>
    </div>
  );
}
