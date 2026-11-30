import Link from "next/link";
import { formatPrice, type Listing } from "@/lib/types";
import { VerifiedBadge } from "./badges";
import { CompanyLogo } from "./company-logo";

/** "2.13 g/cm³" → number "2.13", unit "g/cm³", so the unit can be set smaller. */
function splitUnit(value: string) {
  const match = value.trim().match(/^([<>≥≤~]?\s*[\d.,]+(?:\s*[-–]\s*[\d.,]+)?\s*%?)\s*(.*)$/);
  return match ? { number: match[1], unit: match[2] } : { number: value, unit: "" };
}

/**
 * What a card shows when the seller added no photo: the product's own
 * details set in type, never a made-up picture, so nobody mistakes it for
 * the real thing. The name, up to two key numbers, then form and grade.
 */
function NoPhoto({ listing }: { listing: Listing }) {
  const stats = (
    [
      ["Gravity", listing.gravity],
      ["Purity", listing.purity],
      ["Flash point", listing.flashPoint],
    ] as const
  )
    .filter(([, value]) => value)
    .slice(0, 2);
  const footer = [listing.form, listing.grade].filter(Boolean).join(" · ");
  return (
    <div className="@container flex h-full w-full flex-col items-center justify-center px-2.5 py-3 text-center">
      <p className="line-clamp-2 break-words text-sm font-semibold leading-tight tracking-tight text-ink @[140px]:text-base @[190px]:line-clamp-3 @[190px]:text-lg">
        {listing.name}
      </p>
      {(stats.length > 0 || footer) && <span aria-hidden="true" className="mt-2 h-px w-8 bg-line-strong @[170px]:mt-3" />}
      {stats.length > 0 && (
        <dl className="mt-2 @[170px]:mt-3 flex w-full items-stretch justify-center">
          {stats.map(([label, value], i) => (
            <div
              key={label}
              className={`min-w-0 flex-1 px-1 ${i > 0 ? "border-l border-line-strong" : ""}`}
            >
              <dt className="truncate text-[9px] font-medium uppercase tracking-wider text-muted sm:text-[10px]">
                {label}
              </dt>
              <dd className="mt-0.5 flex flex-wrap items-baseline justify-center gap-x-0.5 text-sm leading-tight text-ink sm:text-base">
                {splitUnit(value).number}
                {splitUnit(value).unit && (
                  <span className="text-[10px] text-muted sm:text-xs">{splitUnit(value).unit}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {footer && <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-muted @max-[130px]:hidden @[170px]:mt-3 @[170px]:text-xs">{footer}</p>}
    </div>
  );
}

// The details shown as bubbles under the name, most useful first: gravity
// (what Pakistani buyers ask for), purity and the minimum order. Only the
// ones a seller filled in appear, and at most four, so cards stay even.
function specBubbles(listing: Listing) {
  return (
    [
      ["Gravity", listing.gravity],
      ["Purity", listing.purity],
      ["Min. order", listing.moq],
      ["Packing", listing.packaging],
      ["Flash point", listing.flashPoint],
    ] as const
  )
    .filter(([, value]) => value)
    .slice(0, 4);
}

export function ProductCard({ listing }: { listing: Listing }) {
  const price = formatPrice(listing);
  return (
    <Link href={`/listing/${listing.slug}`} className="group flex h-full flex-col">
      <div className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-surface text-black ${listing.images[0] ? "" : "ring-1 ring-inset ring-line"}`}>
        {listing.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element -- seller photos from storage
          <img
            src={listing.images[0]}
            alt={listing.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <NoPhoto listing={listing} />
        )}
        {listing.sample && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-black shadow-sm">
            Sample
          </span>
        )}
        {listing.documents.length > 0 && (
          <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-black shadow-sm">
            {listing.documents.join(" · ")}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-0.5 pt-2.5">
        <p className="line-clamp-2 text-sm font-medium leading-snug text-black group-hover:underline">
          {listing.name}
          {listing.grade && <span className="text-muted"> · {listing.grade}</span>}
        </p>

        <ul className="mt-2 flex flex-wrap gap-1.5">
          <li
            className={
              price
                ? "rounded-full bg-black px-2.5 py-1 text-xs font-medium text-white"
                : "rounded-full border border-black px-2.5 py-1 text-xs font-medium text-black"
            }
          >
            {price ? (
              <>
                {price}
                <span className="font-normal text-white/70"> / {listing.priceUnit}</span>
              </>
            ) : (
              "Request quote"
            )}
          </li>
          {specBubbles(listing).map(([label, value]) => (
            <li key={label} className="max-w-full truncate rounded-full bg-brand-tint px-2.5 py-1 text-xs text-ink">
              <span className="text-muted">{label} </span>
              {value}
            </li>
          ))}
        </ul>

        <div className="mt-auto flex items-center gap-2 pt-2.5 text-xs text-muted">
          <CompanyLogo
            name={listing.company.name}
            logo={listing.company.logo}
            className="h-7 w-7 rounded-full text-[11px]"
          />
          <div className="min-w-0">
            <p className="truncate text-ink">{listing.company.name}</p>
            <p className="mt-0.5 flex min-w-0 items-center gap-1.5">
              {listing.company.city}
              {listing.company.verified && <VerifiedBadge compact />}
            </p>
          </div>
        </div>
      </div>
    </Link>
  );
}
