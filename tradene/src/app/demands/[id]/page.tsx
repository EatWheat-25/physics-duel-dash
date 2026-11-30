import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DemandBuyer, DemandPrice } from "@/components/demand-card";
import { OfferPanel } from "@/components/offer-panel";
import { ReportButton } from "@/components/report-button";
import { formatDate, formatQuantity, formatRs, formatTargetPrice, getDemand } from "@/lib/demands";

export async function generateMetadata(props: PageProps<"/demands/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const demand = await getDemand(id);
  if (!demand) return { title: "Demand" };
  return {
    title: `Buying: ${demand.title}`,
    description: `A buyer${demand.city ? ` in ${demand.city}` : ""} wants to buy ${demand.title}. Send them an offer on Tradene.`,
  };
}

// The header is sent immediately; the demand follows once the address is read.
export default function DemandPage(props: PageProps<"/demands/[id]">) {
  return (
    <Suspense fallback={<SiteHeader />}>
      <DemandPageBody params={props.params} />
    </Suspense>
  );
}

async function DemandPageBody({ params }: { params: PageProps<"/demands/[id]">["params"] }) {
  const { id } = await params;
  const demand = await getDemand(id);
  if (!demand) notFound();

  const quantity = formatQuantity(demand.quantity, demand.unit);
  const price = formatTargetPrice(demand);
  const rows: [string, React.ReactNode][] = [
    ["Quantity", quantity ? `${quantity}${demand.repeat === "monthly" ? " every month" : ""}` : "Not given"],
    ["How often", demand.repeat === "monthly" ? "Every month" : "One time"],
    ["Buyer's price", price ?? <DemandPrice demand={{ ...demand, budget: null }} />],
    [
      "Budget",
      demand.budget !== null ? formatRs(demand.budget) : demand.showPrice ? "Not given" : "Kept private",
    ],
    ["Deliver to", demand.city ?? "Not given"],
    ["Needed by", demand.neededBy ? formatDate(demand.neededBy) : "Not given"],
    ["Posted", formatDate(demand.createdAt)],
    ["Open until", formatDate(demand.expiresAt)],
  ];

  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-6">
          <nav className="text-sm text-muted">
            <Link href="/demands" className="hover:text-ink">
              Demands
            </Link>
            <span className="mx-2">/</span>
            <span className="text-body">{demand.title}</span>
          </nav>

          <div className="mt-4 grid items-start gap-6 lg:grid-cols-[1fr_380px]">
            <article className="rounded-2xl border border-line bg-white p-6 shadow-card">
              <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white">
                Buying
              </span>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink">{demand.title}</h1>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <DemandBuyer demand={demand} size="lg" />
                {demand.buyer && (
                  <Link href={`/company/${demand.buyer.slug}`} className="text-sm text-muted hover:text-ink">
                    View company
                  </Link>
                )}
              </div>

              <dl className="mt-6 divide-y divide-line rounded-xl border border-line">
                {rows.map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[130px_1fr] gap-3 px-4 py-3 text-sm">
                    <dt className="text-muted">{label}</dt>
                    <dd className="text-ink">{value}</dd>
                  </div>
                ))}
              </dl>

              {demand.details && (
                <div className="mt-6">
                  <h2 className="font-semibold text-ink">Details</h2>
                  <p className="mt-2 whitespace-pre-wrap text-body">{demand.details}</p>
                </div>
              )}

              <p className="mt-6 text-sm text-muted">
                {demand.offers === 0
                  ? "No offers yet. Be the first."
                  : `${demand.offers} ${demand.offers === 1 ? "company has" : "companies have"} sent an offer.`}
              </p>
            </article>

            <div className="lg:sticky lg:top-24">
              <OfferPanel demandId={demand.id} title={demand.title} unit={demand.unit} />
              <div className="mt-3 text-center">
                <ReportButton target="demand" targetId={demand.id} />
              </div>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
