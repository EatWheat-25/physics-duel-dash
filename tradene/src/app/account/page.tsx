import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AccountDashboard } from "@/components/account-dashboard";

export const metadata: Metadata = {
  title: "My account",
  robots: { index: false },
};

export default function AccountPage() {
  return (
    <>
      <SiteHeader />

      <main className="mx-auto w-full max-w-7xl px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">My account</h1>
        <div className="mt-6">
          <AccountDashboard />
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
