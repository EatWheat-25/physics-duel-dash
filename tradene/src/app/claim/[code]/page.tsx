import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ClaimCompany } from "@/components/claim-company";

export const metadata: Metadata = {
  title: "Claim your company",
  robots: { index: false },
};

// Where a claim link from Tradene staff lands. The code is read in the
// browser, so the page itself is the same for everyone.
export default function ClaimPage() {
  return (
    <>
      <SiteHeader showSearch={false} />
      <main className="mx-auto w-full max-w-sm px-4 py-16">
        <ClaimCompany />
      </main>
      <SiteFooter />
    </>
  );
}
