import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ListingPriceChart, ReferencePriceChart } from "@/components/market-charts";
import { Change } from "@/components/market-table";
import type { ChartPoint } from "@/components/price-chart";
import { ProductCard } from "@/components/product-card";
import { searchListings } from "@/lib/data";
import {
  formatReference,
  formatRupees,
  getMarketBoard,
  getMarketChemical,
  longDate,
  type ReferencePrice,
} from "@/lib/market";

export async function generateStaticParams() {
  const params = (await getMarketBoard()).map((row) => ({ cas: row.cas }));
  // The build needs at least one entry; this one simply renders "not found".
  return params.length > 0 ? params : [{ cas: "none" }];
}

export async function generateMetadata(
  props: PageProps<"/market/[cas]">,
): Promise<Metadata> {
  const { cas } = await props.params;
  const found = await getMarketChemical(cas);
  if (!found) return {};
  return {
    title: `${found.row.name} price in Pakistan (CAS ${cas})`,
    description: `Current price range and price history for ${found.row.name} from suppliers on Tradene.`,
  };
}

const cardClass = "rounded-xl border border-line bg-white shadow-card";

export default function MarketChemicalPage(props: PageProps<"/market/[cas]">) {
  return (
    <Suspense fallback={<SiteHeader />}>
      <Body params={props.params} />
    </Suspense>
  );
}

/** The basis (market, currency, unit) with the most entries is the one charted. */
function mainSeries(references: ReferencePrice[]) {
  const groups = new Map<string, ReferencePrice[]>();
  for (const reference of references) {
    const key = `${reference.market}|${reference.currency}|${reference.unit}`;
    groups.set(key, [...(groups.get(key) ?? []), reference]);
  }
  const largest = [...groups.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  return [...largest].sort((a, b) => a.observedOn.localeCompare(b.observedOn));
}

async function Body({ params }: { params: PageProps<"/market/[cas]">["params"] }) {
  const { cas } = await params;
  const found = await getMarketChemical(cas);
  if (!found) notFound();
  const { row, references, asOf } = found;

  const offers = (await searchListings({ q: cas })).filter((l) => l.cas === cas);

  const listingPoints: ChartPoint[] = row.points
    .filter((p) => p.average !== null)
    .map((p) => ({
      day: p.day,
      value: p.average as number,
      low: p.low,
      high: p.high,
      note: `${p.suppliers} ${p.suppliers === 1 ? "supplier" : "suppliers"}`,
    }));

  const series = mainSeries(references);
  const referencePoints: ChartPoint[] = series.map((r) => ({
    day: r.observedOn,
    value: r.price,
    note: r.source,
  }));

  const current = row.current;
  const tiles = [
    { label: "Average", value: current?.average != null ? formatRupees(current.average) : "—", unit: "per kg" },
    { label: "Lowest", value: current?.low != null ? formatRupees(current.low) : "—", unit: "per kg" },
    { label: "Highest", value: current?.high != null ? formatRupees(current.high) : "—", unit: "per kg" },
    { label: "Suppliers showing a price", value: String(current?.suppliers ?? 0), unit: "" },
  ];

  return (
    <>
      <SiteHeader />

      <main className="flex-1 bg-surface">
        <div className="mx-auto w-full max-w-7xl px-4 py-6">
          <nav className="text-sm text-muted" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">
              Home
            </Link>
            <span className="mx-2">/</span>
            <Link href="/market" className="hover:text-brand">
              Market prices
            </Link>
          </nav>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink">
                {row.name} price
              </h1>
              <p className="mt-1 text-sm text-muted">
                <span className="font-mono">CAS {row.cas}</span>
                <span className="mx-2">·</span>
                30-day change: <Change value={row.change30} />
              </p>
            </div>
            <Link
              href={`/search?q=${encodeURIComponent(row.cas)}`}
              className="rounded-full bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark"
            >
              See all offers
            </Link>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map((tile) => (
              <div key={tile.label} className={`${cardClass} p-4`}>
                <dt className="text-sm text-muted">{tile.label}</dt>
                <dd className="mt-1 text-2xl font-semibold text-ink">
                  {tile.value}
                  {tile.unit && tile.value !== "—" && (
                    <span className="ml-1 text-sm font-normal text-muted">{tile.unit}</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>

          {/* Listing prices */}
          <section className={`${cardClass} mt-5 p-5 sm:p-6`}>
            <h2 className="text-lg font-semibold text-ink">
              Average listed price on Tradene, Rs per kg
            </h2>
            <p className="mt-1 text-sm text-muted">
              The shaded band runs from the lowest to the highest listed price.
            </p>
            {listingPoints.length > 0 ? (
              <>
                <div className="mt-4">
                  <ListingPriceChart points={listingPoints} until={asOf} name={row.name} />
                </div>
                {listingPoints.length === 1 && (
                  <p className="mt-2 text-sm text-muted">
                    Price tracking for this chemical started on{" "}
                    {longDate(listingPoints[0].day)}. The line builds as prices change.
                  </p>
                )}
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer font-medium text-brand">
                    Show the data as a table
                  </summary>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full max-w-xl text-left">
                      <thead>
                        <tr className="text-xs uppercase tracking-wide text-muted">
                          <th className="border-b border-line py-2 pr-4 font-medium">From</th>
                          <th className="border-b border-line py-2 pr-4 text-right font-medium">Average</th>
                          <th className="border-b border-line py-2 pr-4 text-right font-medium">Low</th>
                          <th className="border-b border-line py-2 pr-4 text-right font-medium">High</th>
                          <th className="border-b border-line py-2 text-right font-medium">Suppliers</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...row.points].reverse().map((p) => (
                          <tr key={p.day}>
                            <td className="border-b border-line py-2 pr-4 text-body">{longDate(p.day)}</td>
                            <td className="border-b border-line py-2 pr-4 text-right text-ink">
                              {p.average !== null ? formatRupees(p.average) : "—"}
                            </td>
                            <td className="border-b border-line py-2 pr-4 text-right text-body">
                              {p.low !== null ? formatRupees(p.low) : "—"}
                            </td>
                            <td className="border-b border-line py-2 pr-4 text-right text-body">
                              {p.high !== null ? formatRupees(p.high) : "—"}
                            </td>
                            <td className="border-b border-line py-2 text-right text-body">{p.suppliers}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            ) : (
              <p className="mt-4 text-sm text-muted">
                No supplier is showing a price for this chemical at the moment.
              </p>
            )}
          </section>

          {/* International reference */}
          {references.length > 0 && (
            <section className={`${cardClass} mt-5 p-5 sm:p-6`}>
              <h2 className="text-lg font-semibold text-ink">International reference prices</h2>
              <p className="mt-1 text-sm text-muted">
                Entered by Tradene from the sources shown. A guide, not an offer.
              </p>
              {referencePoints.length >= 2 && (
                <div className="mt-4">
                  <p className="mb-2 text-sm font-medium text-ink">
                    {series[0].market}, {series[0].currency} per {series[0].unit}
                  </p>
                  <ReferencePriceChart
                    points={referencePoints}
                    currency={series[0].currency}
                    name={`${row.name}, ${series[0].market}`}
                  />
                </div>
              )}
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="text-xs uppercase tracking-wide text-muted">
                      <th className="border-b border-line py-2 pr-4 font-medium">Date</th>
                      <th className="border-b border-line py-2 pr-4 font-medium">Price</th>
                      <th className="border-b border-line py-2 pr-4 font-medium">Basis</th>
                      <th className="border-b border-line py-2 font-medium">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {references.slice(0, 12).map((reference) => (
                      <tr key={reference.id}>
                        <td className="whitespace-nowrap border-b border-line py-2 pr-4 text-body">
                          {longDate(reference.observedOn)}
                        </td>
                        <td className="whitespace-nowrap border-b border-line py-2 pr-4 font-medium text-ink">
                          {formatReference(reference)}
                        </td>
                        <td className="border-b border-line py-2 pr-4 text-body">{reference.market}</td>
                        <td className="border-b border-line py-2 text-body">{reference.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {offers.length > 0 && (
            <section className="pb-6 pt-8">
              <h2 className="text-xl font-semibold tracking-tight text-ink">
                Current offers for {row.name}
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {offers.slice(0, 10).map((listing) => (
                  <ProductCard key={listing.slug} listing={listing} />
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
