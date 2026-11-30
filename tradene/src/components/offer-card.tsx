"use client";

import Link from "next/link";
import { formatRs, offerPhotoUrl, type DemandUnit } from "@/lib/demand-format";
import { formatWhatsapp, whatsappLink } from "@/lib/whatsapp";
import { CompanyLogo } from "./company-logo";
import { WhatsAppIcon } from "./whatsapp-button";

/** An offer as it was sent (see send_demand_offer in migration 0014). */
export type Offer = {
  demand_title: string;
  price: number | null;
  unit: DemandUnit;
  quantity: number | null;
  sample: boolean;
  photos: string[];
  company: {
    name: string;
    slug: string;
    logo: string | null;
    city: string | null;
    verified: boolean;
    whatsapp: string | null;
  };
};

const quantityFormat = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 });

/** A seller's offer on a demand, shown in Messages. */
export function OfferCard({
  offer,
  note,
  demandId,
  mine,
  time,
}: {
  offer: Offer;
  note: string;
  demandId: string | null;
  mine: boolean;
  time: string;
}) {
  const { company } = offer;
  return (
    <div className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-white text-ink shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2.5">
        <p className="min-w-0 truncate text-xs text-muted">
          <span className="mr-1.5 rounded-full bg-ink px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
            Offer
          </span>
          for{" "}
          {demandId ? (
            <Link href={`/demands/${demandId}`} className="font-medium text-ink hover:underline">
              {offer.demand_title}
            </Link>
          ) : (
            <span className="font-medium text-ink">{offer.demand_title}</span>
          )}
        </p>
        <span className="shrink-0 text-[11px] text-muted">{time}</span>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="text-2xl font-semibold tracking-tight">
            {offer.price !== null ? (
              <>
                {formatRs(offer.price)}
                <span className="text-base font-normal text-muted"> / {offer.unit}</span>
              </>
            ) : (
              <span className="text-base font-medium text-muted">Price on request</span>
            )}
          </p>
          {offer.quantity !== null && (
            <p className="text-sm text-body">
              Can supply {quantityFormat.format(offer.quantity)} {offer.unit}
            </p>
          )}
        </div>

        {offer.sample && (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-medium">
            <span aria-hidden="true">✓</span> Sample available
          </p>
        )}

        {offer.photos.length > 0 && (
          <div className={`grid gap-1.5 ${offer.photos.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
            {offer.photos.map((path) => (
              <a
                key={path}
                href={offerPhotoUrl(path)}
                target="_blank"
                rel="noopener"
                className="block overflow-hidden rounded-lg border border-line"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- photos from storage, any size */}
                <img
                  src={offerPhotoUrl(path)}
                  alt={`Photo sent by ${company.name}`}
                  className={`w-full object-cover ${offer.photos.length === 1 ? "max-h-72" : "aspect-square"}`}
                />
              </a>
            ))}
          </div>
        )}

        <p className="whitespace-pre-wrap break-words text-sm text-body">{note}</p>

        {/* The seller's company */}
        <div className="rounded-xl border border-line p-3">
          <div className="flex items-center gap-3">
            <CompanyLogo name={company.name} logo={company.logo} className="h-10 w-10 rounded-full text-base" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate font-semibold">
                {company.name}
                {company.verified && (
                  <span className="text-xs font-medium text-muted" title="Registration papers checked by Tradene">
                    · Verified
                  </span>
                )}
              </p>
              {company.city && <p className="text-xs text-muted">{company.city}</p>}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href={`/company/${company.slug}`}
              className="inline-flex h-9 items-center rounded-full border border-line-strong px-3.5 text-sm font-medium hover:bg-surface"
            >
              View company &amp; products
            </Link>
            {!mine && company.whatsapp && (
              <a
                href={whatsappLink(
                  company.whatsapp,
                  `Hi, I got your offer on Tradene for ${offer.demand_title}.`,
                )}
                target="_blank"
                rel="noopener"
                title={formatWhatsapp(company.whatsapp)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-sm font-medium hover:bg-surface"
              >
                <WhatsAppIcon className="h-4 w-4" />
                WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
