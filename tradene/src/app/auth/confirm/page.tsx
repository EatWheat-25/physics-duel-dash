import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ConfirmSignIn } from "@/components/confirm-sign-in";

export const metadata: Metadata = {
  title: "Signing you in",
  robots: { index: false },
};

// Where the link in the sign-in email lands. It works in any browser or on
// any device, not only the one that asked for the email.
export default function ConfirmPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-sm px-4 py-16">
        <ConfirmSignIn />
      </main>
      <SiteFooter />
    </>
  );
}
