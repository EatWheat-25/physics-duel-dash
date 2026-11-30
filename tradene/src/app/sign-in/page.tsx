import Link from "next/link";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SignInForm } from "@/components/sign-in-form";
import { FromFriendsChemicals } from "@/components/friends-chemicals";
import { SHOW_FACEBOOK_SIGN_IN } from "@/lib/features";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <>
      <SiteHeader showSearch={false} />

      <main className="mx-auto w-full max-w-sm px-4 py-16">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Sign in to Tradene
        </h1>
        <FromFriendsChemicals className="mt-2" />
        <p className="mt-2 text-sm text-body">
          {SHOW_FACEBOOK_SIGN_IN ? "Continue with Google or Facebook" : "Continue with Google"}, or get a sign-in code by email. No password
          needed. New here? Your account is created the first time you sign in.
        </p>
        <SignInForm />
        <p className="mt-6 text-xs text-muted">
          By continuing you agree to our{" "}
          <Link href="/terms" className="text-ink underline underline-offset-2">
            Terms of Use
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-ink underline underline-offset-2">
            Privacy Policy
          </Link>
          .
        </p>
      </main>

      <SiteFooter />
    </>
  );
}
