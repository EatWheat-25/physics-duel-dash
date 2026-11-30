import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { SHOW_VERIFICATION } from "@/lib/features";
import { SiteFooter } from "@/components/site-footer";
import { PendingBadge, VerifiedBadge } from "@/components/badges";
import { ContactActions } from "@/components/contact-actions";
import { ProductCard } from "@/components/product-card";
import { getCompany, getListingsByCompany, searchListings } from "@/lib/data";
import { CompanyLogo } from "@/components/company-logo";
import { businessTypeLabel } from "@/lib/types";
import { ReportButton } from "@/components/report-button";

export async function generateStaticParams() {
  const slugs = new Set((await searchListings()).map((l) => l.company.slug));
  return [...slugs].map((slug) => ({ slug }));
}

export async function generateMetadata(
  props: PageProps<"/company/[slug]">,
): Promise<Metadata> {
  const { slug } = await props.params;
  const company = await getCompany(slug);
  if (!company) return {};
  return { title: company.name, description: company.about };
}

// The header is sent immediately; the page body follows once the slug is read.
export default function CompanyPage(props: PageProps<"/company/[slug]">) {
  return (
    <Suspense fallback={<SiteHeader />}>
      <CompanyPageBody params={props.params} />
    </Suspense>
  );
}

async function CompanyPageBody({
  params,
}: {
  params: PageProps<"/company/[slug]">["params"];
}) {
  const { slug } = await params;
  const [company, products] = await Promise.all([
    getCompany(slug),
    getListingsByCompany(slug),
  ]);
  if (!company) notFound();

  const facts: [string, string][] = [
    ["Business type", businessTypeLabel(company)],
    ["Location", [company.area, company.city].filter(Boolean).join(", ")],
    ...(company.since ? ([["Established", String(company.since)]] as [string, string][]) : []),
    ["Products listed", String(products.length)],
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
            <span className="text-body">Suppliers</span>
          </nav>

          {/* Profile header */}
          <section className="mt-4 overflow-hidden rounded-xl border border-line bg-white shadow-card">
            <div className="bg-hero relative h-24 overflow-hidden sm:h-28">
              <svg
                viewBox="0 0 200 200"
                aria-hidden="true"
                className="absolute -right-6 -top-16 h-64 w-64 text-white/[0.08]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M100 20l69 40v80l-69 40-69-40V60z" />
                <path d="M100 55l39 22.5v45L100 145l-39-22.5v-45z" />
              </svg>
            </div>

            <div className="px-5 pb-5 sm:px-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex items-end gap-4">
                  <CompanyLogo
                    name={company.name}
                    logo={company.logo}
                    className="relative z-10 -mt-9 h-20 w-20 rounded-lg !border-4 !border-white text-3xl shadow-card"
                  />
                  <div className="min-w-0 pb-1 pt-3">
                    <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                      {company.name}
                    </h1>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                      {businessTypeLabel(company)} · {company.city}
                      {company.verified ? <VerifiedBadge /> : SHOW_VERIFICATION && <PendingBadge />}
                    </p>
                  </div>
                </div>
                <ContactActions
                  companyId={company.id}
                  primaryLabel="Contact company"
                  fullWidth={false}
                />
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 sm:grid-cols-4">
                {facts.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="mt-0.5 font-medium text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_300px]">
            <section className="order-2 min-w-0 lg:order-1">
              <h2 className="text-xl font-semibold tracking-tight text-ink">
                Products ({products.length})
              </h2>
              {products.length > 0 ? (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {products.map((listing) => (
                    <ProductCard key={listing.slug} listing={listing} />
                  ))}
                </div>
              ) : (
                <p className="mt-4 rounded-xl border border-line bg-white shadow-card px-6 py-12 text-center text-sm text-muted">
                  This company has not listed any products yet.
                </p>
              )}
            </section>

            <aside className="order-1 lg:order-2 lg:self-start">
              <div className="rounded-xl border border-line bg-white shadow-card p-5 text-sm">
                <h2 className="text-base font-semibold text-ink">About</h2>
                <p className="mt-2 text-body">
                  {company.about || "This company has not added a description yet."}
                </p>
                {company.responseTime && (
                  <p className="mt-4 border-t border-line pt-4 text-muted">
                    {company.responseTime}
                  </p>
                )}
              </div>
              <div className="mt-3 text-center">
                <ReportButton target="company" targetId={company.id} />
              </div>
            </aside>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
