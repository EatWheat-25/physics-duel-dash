import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { SHOW_VERIFICATION } from "@/lib/features";
import { SiteFooter } from "@/components/site-footer";
import { PendingBadge, Price, VerifiedBadge } from "@/components/badges";
import { ContactActions } from "@/components/contact-actions";
import { DocumentLink } from "@/components/document-link";
import { ListingPhotos } from "@/components/listing-photos";
import { ProductCard } from "@/components/product-card";
import { getListing, searchListings } from "@/lib/data";
import { CompanyLogo } from "@/components/company-logo";
import { businessTypeLabel } from "@/lib/types";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { ReportButton } from "@/components/report-button";

export async function generateStaticParams() {
  return (await searchListings()).map((l) => ({ slug: l.slug }));
}

export async function generateMetadata(
  props: PageProps<"/listing/[slug]">,
): Promise<Metadata> {
  const { slug } = await props.params;
  const listing = await getListing(slug);
  if (!listing) return {};
  return {
    title: listing.cas ? `${listing.name} (CAS ${listing.cas})` : listing.name,
    description: listing.description,
  };
}

const documentNames = {
  SDS: "Safety Data Sheet",
  COA: "Certificate of Analysis",
  TDS: "Technical Data Sheet",
};

const cardClass = "rounded-xl border border-line bg-white shadow-card";

// The header is sent immediately; the page body follows once the slug is read.
export default function ListingPage(props: PageProps<"/listing/[slug]">) {
  return (
    <Suspense fallback={<SiteHeader />}>
      <ListingPageBody params={props.params} />
    </Suspense>
  );
}

async function ListingPageBody({
  params,
}: {
  params: PageProps<"/listing/[slug]">["params"];
}) {
  const { slug } = await params;
  const listing = await getListing(slug);
  if (!listing) notFound();
  const company = listing.company;

  const sameCategory = await searchListings({ category: listing.category });
  const similar = sameCategory.filter((l) => l.slug !== listing.slug).slice(0, 5);

  // Gravity first (how the Pakistani market reads it), then purity; the
  // minimum order is always among the four. Empty fields are left out.
  const highlights = (
    [
      ["Gravity", listing.gravity],
      ["Purity", listing.purity],
      ["Minimum order", listing.moq],
      ["Packaging", listing.packaging],
      ["Flash point", listing.flashPoint],
      ["Origin", listing.origin],
    ] as [string, string][]
  )
    .filter(([, value]) => value)
    .slice(0, 4);

  const specs = (
    [
      ["CAS number", listing.cas],
      ["Also known as", listing.synonyms.join(", ")],
      ["Grade", listing.grade],
      ["Purity", listing.purity],
      ["Gravity", listing.gravity],
      ["Density", listing.density && `${listing.density}${/g|kg/i.test(listing.density) ? "" : " g/cm³"}`],
      ["Flash point", listing.flashPoint],
      ["Water content", listing.waterContent],
      ["Distillation range", listing.distillationRange],
      ["Appearance", listing.form],
      ["Packaging", listing.packaging],
      ["Minimum order", listing.moq],
      ["Origin", listing.origin],
      ["Sample", listing.sample ? "Available on request" : "Not offered"],
    ] as [string, string][]
  ).filter(([, value]) => value);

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
            <Link href="/search" className="hover:text-brand">
              Chemicals
            </Link>
            <span className="mx-2">/</span>
            <Link
              href={`/search?category=${encodeURIComponent(listing.category)}`}
              className="hover:text-brand"
            >
              {listing.category}
            </Link>
          </nav>

          <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_320px]">
            <div className="min-w-0 space-y-5">
              {/* Summary */}
              {/* With no photo the details take the whole width: no stand-in picture. */}
              <section
                className={`${cardClass} grid overflow-hidden ${listing.images.length > 0 ? "sm:grid-cols-[240px_1fr]" : ""}`}
              >
                {listing.images.length > 0 && (
                  <div className="sm:min-h-64">
                    <ListingPhotos images={listing.images} name={listing.name} />
                  </div>
                )}
                <div className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <p className="flex flex-wrap gap-1.5 text-xs font-medium">
                      {listing.grade && (
                        <span className="rounded-sm bg-surface px-2 py-1 text-body">
                          {listing.grade}
                        </span>
                      )}
                      {listing.sample && (
                        <span className="rounded-sm bg-brand-tint px-2 py-1 text-brand">
                          Sample available
                        </span>
                      )}
                    </p>
                    <ReportButton target="listing" targetId={listing.id} className="ml-auto" />
                  </div>
                  <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
                    {listing.name}
                  </h1>
                  <p className="mt-1 text-sm text-muted">
                    {listing.cas && (
                      <>
                        <span className="font-mono">CAS {listing.cas}</span>
                        <span className="mx-2">·</span>
                      </>
                    )}
                    Updated {listing.updated}
                  </p>
                  <p className="mt-4 text-body">{listing.description}</p>

                  <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5">
                    {highlights.map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-xs text-muted">{label}</dt>
                        <dd className="mt-0.5 font-medium text-ink">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </section>

              {/* Specification */}
              <section className={`${cardClass} p-5 sm:p-6`}>
                <h2 className="text-lg font-semibold text-ink">Specification</h2>
                <dl className="mt-4 overflow-hidden rounded-md border border-line">
                  {specs.map(([label, value]) => (
                    <div
                      key={label}
                      className="grid grid-cols-[40%_60%] border-b border-line text-sm last:border-b-0 sm:grid-cols-[200px_1fr]"
                    >
                      <dt className="bg-surface px-4 py-2.5 text-muted">{label}</dt>
                      <dd
                        className={`px-4 py-2.5 text-ink ${
                          label === "CAS number" ? "font-mono text-[13px]" : ""
                        }`}
                      >
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              {/* Documents */}
              <section className={`${cardClass} p-5 sm:p-6`}>
                <h2 className="text-lg font-semibold text-ink">Documents</h2>
                {listing.documents.length > 0 ? (
                  <ul className="mt-4 grid gap-3 sm:grid-cols-3">
                    {listing.documents.map((doc) => (
                      <li key={doc}>
                        <DocumentLink
                          kind={doc}
                          name={documentNames[doc]}
                          path={listing.documentPaths[doc]}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-muted">
                    The seller has not added documents for this product.
                  </p>
                )}
              </section>
            </div>

            {/* Price and seller */}
            <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
              <div className={`${cardClass} p-5`}>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Price</p>
                <p className="mt-1 text-[28px] leading-tight">
                  <Price listing={listing} />
                </p>
                <p className="mt-1.5 text-sm text-muted">
                  {listing.price === null
                    ? "The seller shares pricing on enquiry."
                    : `${listing.moq ? `Minimum order ${listing.moq}. ` : ""}Final price is agreed with the seller.`}
                </p>

                <div className="mt-5">
                  <ContactActions
                    companyId={company.id}
                    listingId={listing.id}
                    sampleAvailable={listing.sample}
                    primaryLabel="Contact seller"
                  />
                  {company.whatsapp && (
                    <div className="mt-2">
                      <WhatsAppButton
                        number={company.whatsapp}
                        product={listing.name}
                        path={`/listing/${listing.slug}`}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className={`${cardClass} p-5 text-sm`}>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Seller</p>
                <div className="mt-3 flex items-center gap-3">
                  <CompanyLogo
                    name={company.name}
                    logo={company.logo}
                    className="h-11 w-11 rounded-md text-lg"
                  />
                  <div className="min-w-0">
                    <Link
                      href={`/company/${company.slug}`}
                      className="block truncate font-semibold text-ink hover:text-brand"
                    >
                      {company.name}
                    </Link>
                    <p className="text-muted">
                      {businessTypeLabel(company)} · {company.city}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {company.verified ? <VerifiedBadge /> : SHOW_VERIFICATION && <PendingBadge />}
                  {company.responseTime && (
                    <span className="text-xs text-muted">{company.responseTime}</span>
                  )}
                </div>
                <Link
                  href={`/company/${company.slug}`}
                  className="mt-4 block rounded-full border border-line-strong px-4 py-2.5 text-center font-medium text-ink hover:bg-surface"
                >
                  View company profile
                </Link>
              </div>
            </aside>
          </div>

          {similar.length > 0 && (
            <section className="pb-6 pt-9">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-xl font-semibold tracking-tight text-ink">
                  More in {listing.category}
                </h2>
                <Link
                  href={`/search?category=${encodeURIComponent(listing.category)}`}
                  className="shrink-0 text-sm font-medium text-brand hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {similar.map((item) => (
                  <ProductCard key={item.slug} listing={item} />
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
