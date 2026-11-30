import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DemandCard } from "@/components/demand-card";
import { primaryButtonClass } from "@/components/form";
import { getOpenDemands } from "@/lib/demands";

export const metadata: Metadata = {
  title: "Demands",
  description:
    "What buyers in Pakistan want to buy right now: chemicals, solvents, coal and more. Send an offer straight to the buyer.",
};

export default function DemandsPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-ink">Demands</h1>
              <p className="mt-1 max-w-xl text-body">
                What buyers want to buy right now. Have it? Open a demand and send your offer,
                with your price, photos and company details.
              </p>
            </div>
            <Link href="/demands/new" className={primaryButtonClass}>
              Post a demand
            </Link>
          </div>

          <HowItWorks />

          <Suspense fallback={<p className="mt-8 text-sm text-muted">Loading demands…</p>}>
            <DemandList />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

async function DemandList() {
  const demands = await getOpenDemands();
  if (demands.length === 0) {
    return (
      <div className="mt-8 rounded-2xl border border-line bg-white p-10 text-center shadow-card">
        <p className="font-medium text-ink">No demands yet.</p>
        <p className="mt-1 text-sm text-muted">
          Looking for something? Post a demand and let sellers come to you.
        </p>
        <Link href="/demands/new" className={`mt-5 ${primaryButtonClass}`}>
          Post a demand
        </Link>
      </div>
    );
  }
  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {demands.map((demand) => (
        <DemandCard key={demand.id} demand={demand} />
      ))}
    </div>
  );
}

const steps = [
  {
    title: "A buyer posts what they need",
    text: "The product, how much, and their price if they want to show it.",
  },
  {
    title: "Sellers send their rate",
    text: "With photos, a sample if they have one, and their company details.",
  },
  {
    title: "The buyer picks the best offer",
    text: "And talks to the seller directly in Messages or on WhatsApp.",
  },
];

/** What a demand is, in three steps, for people new to the idea. */
function HowItWorks() {
  return (
    <section aria-labelledby="how-demands-work" className="mt-6 rounded-2xl border border-line bg-white p-5">
      <h2 id="how-demands-work" className="text-sm font-semibold text-ink">
        How demands work
      </h2>
      <ol className="mt-3 grid gap-4 sm:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black text-sm font-semibold text-white">
              {i + 1}
            </span>
            <span>
              <span className="block text-sm font-medium text-ink">{step.title}</span>
              <span className="block text-sm text-muted">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
