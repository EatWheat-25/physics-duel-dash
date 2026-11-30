import type { Metadata } from "next";
import Link from "next/link";
import { InfoHero, InfoPage } from "@/components/info-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "About Tradene",
  description:
    "Tradene is a marketplace for chemicals in Pakistan, run by Friends Chemicals, Lahore. Buyers find manufacturers, importers and traders and deal with them directly.",
};

const values = [
  {
    title: "Free, with no commission",
    body: "Listing products, posting demands and messaging sellers costs nothing. We take no cut of any deal.",
  },
  {
    title: "Buyers and sellers deal directly",
    body: "Tradene introduces you. Prices, samples, payment and delivery are agreed between you and the other company.",
  },
  {
    title: "Built for chemicals",
    body: "Search by name or CAS number, compare grade, purity, packaging and minimum order, and follow market prices.",
  },
  {
    title: "Careful with controlled chemicals",
    body: "Chemicals controlled by law can be limited to companies whose licences we have checked, and enquiries about them are recorded.",
  },
];

const steps = [
  {
    title: "Find it",
    body: "Search by chemical name or CAS number, browse by category, or post a demand and let sellers come to you.",
  },
  {
    title: "Talk to the seller",
    body: "Message the seller on Tradene or WhatsApp, ask for a quote and request a sample.",
  },
  {
    title: "Make the deal",
    body: "Agree price, payment and delivery directly with the seller, the way you already do business.",
  },
];

export default function AboutPage() {
  return (
    <InfoPage>
      <InfoHero eyebrow="About us" title="Chemical trading in Pakistan, made simpler">
        <p>
          Tradene is an online marketplace where manufacturers, importers and traders list
          their chemicals, and buyers across Pakistan find them and contact them directly.
        </p>
      </InfoHero>

      <section className="mx-auto max-w-4xl px-4 py-12">
        <div className="grid gap-10 md:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-ink">Who we are</h2>
          </div>
          <div className="space-y-4 text-body">
            <p>
              Tradene is run by <strong className="text-ink">{LEGAL.operator}</strong>, a
              chemical trading company based in {LEGAL.city}. We know the trade from the
              inside: the calls to check stock, the waiting for prices, and the time it
              takes to find a reliable supplier for an unusual grade.
            </p>
            <p>
              We built Tradene so that finding a chemical, comparing offers and reaching
              the right seller takes minutes instead of days, and so that smaller
              suppliers can be found as easily as large ones.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-4xl px-4 py-12">
          <h2 className="text-2xl font-bold tracking-tight text-ink">What we stand for</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {values.map((value) => (
              <li key={value.title} className="rounded-2xl border border-line bg-white p-5 dark:bg-surface">
                <h3 className="font-semibold text-ink">{value.title}</h3>
                <p className="mt-1.5 text-sm text-body">{value.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-12">
        <h2 className="text-2xl font-bold tracking-tight text-ink">How Tradene works</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="rounded-2xl border border-line p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                {index + 1}
              </span>
              <h3 className="mt-4 font-semibold text-ink">{step.title}</h3>
              <p className="mt-1.5 text-sm text-body">{step.body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm text-muted">
          Tradene does not buy, sell, store or deliver chemicals, and does not handle
          payments. Read the details in our <Link href="/terms" className="text-ink underline underline-offset-2">Terms of Use</Link>, or see the{" "}
          <Link href="/faq" className="text-ink underline underline-offset-2">questions people ask most</Link>.
        </p>
      </section>
    </InfoPage>
  );
}
