import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DemandForm } from "@/components/demand-form";

export const metadata: Metadata = { title: "Post a demand", robots: { index: false } };

export default function NewDemandPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-surface">
        <div className="mx-auto max-w-2xl px-4 py-8">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Post a demand</h1>
          <p className="mt-1 text-body">
            Tell sellers what you want to buy. They will send you offers with their price,
            photos and company details.
          </p>
          <div className="mt-6">
            <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
              <DemandForm />
            </Suspense>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
