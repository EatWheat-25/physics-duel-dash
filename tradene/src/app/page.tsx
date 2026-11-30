import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ProductCard } from "@/components/product-card";
import { VerifiedBadge } from "@/components/badges";
import { MarketTable } from "@/components/market-table";
import { Suspense } from "react";
import { getSuppliers, searchListings } from "@/lib/data";
import { getOpenDemands } from "@/lib/demands";
import { DemandCardCompact } from "@/components/demand-card";
import { getMarketBoard } from "@/lib/market";
import { CompanyLogo } from "@/components/company-logo";
import { businessTypeLabel } from "@/lib/types";

function Panel({
  title,
  subtitle,
  href,
  linkLabel,
  className = "",
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  href?: string;
  linkLabel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`py-5 ${className || "border-t border-line"}`}>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-black sm:text-2xl">{title}</h2>
          {subtitle}
        </div>
        {href && (
          <Link href={href} className="shrink-0 rounded-full border border-line-strong px-3.5 py-1.5 text-sm font-medium text-black hover:border-black">
            {linkLabel}
          </Link>
        )}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function Home() {
  const [listings, suppliers, market] = await Promise.all([
    searchListings(),
    getSuppliers(),
    getMarketBoard(),
  ]);
  const marketRows = market.filter((row) => row.current).slice(0, 6);

  return (
    <>
      <SiteHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-4">
        <Panel
          title="Demands"
          subtitle={
            <p className="mt-0.5 text-sm text-muted">
              Buyers post what they need. Sellers send their rate.
            </p>
          }
          href="/demands"
          linkLabel="All demands"
          className="pt-2"
        >
          {/* New demands appear within seconds, so this part is loaded fresh
              while the rest of the page comes from cache. */}
          <Suspense fallback={<DemandsRowFallback />}>
            <LatestDemands />
          </Suspense>
        </Panel>

        <Panel title="Recommended products" href="/search" linkLabel="View all">
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {listings.slice(0, 12).map((listing) => (
              <ProductCard key={listing.slug} listing={listing} />
            ))}
          </div>
        </Panel>

        {marketRows.length > 0 && (
          <Panel title="Market prices today" href="/market" linkLabel="All prices">
            <div className="overflow-hidden rounded-2xl border border-line">
              <MarketTable rows={marketRows} compact />
            </div>
          </Panel>
        )}

        <Panel title="Top suppliers" href="/search" linkLabel="Browse products">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {suppliers.slice(0, 4).map(({ company, products }) => (
              <Link
                key={company.slug}
                href={`/company/${company.slug}`}
                className="flex flex-col rounded-2xl bg-surface p-4 hover:bg-surface-hover"
              >
                <div className="flex items-center gap-3">
                  <CompanyLogo
                    name={company.name}
                    logo={company.logo}
                    className="h-11 w-11 rounded-full text-lg"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{company.name}</p>
                    <p className="text-xs text-muted">
                      {businessTypeLabel(company)} · {company.city}
                    </p>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 text-sm text-body">
                  {products.slice(0, 3).join(", ")}
                </p>
                <div className="mt-auto flex items-center justify-between pt-3 text-xs text-muted">
                  <span>
                    {products.length} {products.length === 1 ? "product" : "products"}
                  </span>
                  {company.verified && <VerifiedBadge compact />}
                </div>
              </Link>
            ))}
          </div>
        </Panel>

        {listings.length > 12 && (
          <Panel title="More to explore" href="/search" linkLabel="View all">
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {listings.slice(12, 24).map((listing) => (
                <ProductCard key={listing.slug} listing={listing} />
              ))}
            </div>
          </Panel>
        )}
      </main>

      <SiteFooter />
    </>
  );
}

const demandsRowClass =
  "-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]";

/** The newest demands in a row you can swipe, ending with "Post a demand". */
async function LatestDemands() {
  const demands = (await getOpenDemands()).slice(0, 8);

  if (demands.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-ink">Looking for a chemical?</p>
          <p className="text-xs text-body">
            Post what you want to buy, and sellers will send you their price and photos.
          </p>
        </div>
        <Link
          href="/demands/new"
          className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark"
        >
          Post a demand
        </Link>
      </div>
    );
  }

  return (
    <div className={demandsRowClass}>
      {demands.map((demand) => (
        <div key={demand.id} className="flex w-[190px] shrink-0 snap-start sm:w-[200px]">
          <DemandCardCompact demand={demand} />
        </div>
      ))}
      <Link
        href="/demands/new"
        className="flex w-[150px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong px-3 text-center text-sm font-semibold text-ink hover:border-black hover:bg-surface"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black text-xl leading-none text-white">
          +
        </span>
        Post a demand
        <span className="text-xs font-normal text-muted">Tell sellers what you need</span>
      </Link>
    </div>
  );
}

function DemandsRowFallback() {
  return (
    <div className={demandsRowClass} aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-[150px] w-[190px] shrink-0 animate-pulse rounded-xl bg-surface sm:w-[200px]" />
      ))}
    </div>
  );
}
