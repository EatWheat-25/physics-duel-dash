import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { MarketTable } from "@/components/market-table";
import { getMarketBoard, longDate } from "@/lib/market";

export const metadata: Metadata = {
  title: "Chemical market prices in Pakistan",
  description:
    "Current price ranges for industrial chemicals in Pakistan, based on supplier listings on Tradene, with international reference prices.",
};

export default async function MarketPage() {
  const rows = await getMarketBoard();
  const priced = rows.filter((row) => row.current);
  const supplierQuotes = priced.reduce((sum, row) => sum + (row.current?.suppliers ?? 0), 0);
  const latestDay = rows
    .flatMap((row) => row.points.map((p) => p.day))
    .sort()
    .at(-1);

  const tiles = [
    { label: "Chemicals with prices", value: String(priced.length) },
    { label: "Supplier price quotes", value: String(supplierQuotes) },
    { label: "Last price change", value: latestDay ? longDate(latestDay) : "—" },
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
            <span className="text-body">Market prices</span>
          </nav>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink">
            Chemical market prices
          </h1>
          <p className="mt-1.5 max-w-2xl text-body">
            What chemicals are selling for in Pakistan right now, taken from the
            prices suppliers show on Tradene. Choose a chemical to see its price
            history and international reference prices.
          </p>

          <dl className="mt-5 grid gap-3 sm:grid-cols-3">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-xl border border-line bg-white shadow-card p-4">
                <dt className="text-sm text-muted">{tile.label}</dt>
                <dd className="mt-1 text-2xl font-semibold text-ink">{tile.value}</dd>
              </div>
            ))}
          </dl>

          <section className="mt-5 overflow-hidden rounded-xl border border-line bg-white shadow-card">
            {rows.length > 0 ? (
              <MarketTable rows={rows} />
            ) : (
              <p className="px-6 py-14 text-center text-sm text-muted">
                No prices to show yet. They appear here as suppliers list products
                with a visible price.
              </p>
            )}
          </section>

          <p className="mt-4 max-w-3xl text-sm text-muted">
            Averages cover suppliers who show their price, converted to rupees per
            kilogram. Listings priced per litre and sellers who keep prices
            private are not included. International reference prices are entered
            by Tradene with their source; they are a guide, not an offer.
          </p>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
