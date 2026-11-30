import { formatPrice, type Listing } from "@/lib/types";

/** A blue seal with a white tick, the familiar "verified account" mark. */
export function VerifiedSeal({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
      <path
        className="fill-verified"
        d="M12 1.5l2.47 1.82 3.06-.03.95 2.91 2.48 1.79-.95 2.91.95 2.91-2.48 1.79-.95 2.91-3.06-.03L12 22.5l-2.47-1.82-3.06.03-.95-2.91-2.48-1.79.95-2.91-.95-2.91 2.48-1.79.95-2.91 3.06.03z"
      />
      <path
        d="M7.8 12.3l2.8 2.8 5.6-5.8"
        fill="none"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The verified mark. `compact` is for small cards: the seal and "Verified"
 * only, so it fits on one line beside the city.
 */
export function VerifiedBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      title="Verified company: Tradene has checked its registration papers"
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-verified/25 bg-verified-tint py-0.5 pl-0.5 pr-2 text-xs font-semibold text-verified"
    >
      <VerifiedSeal className="h-4 w-4" />
      {compact ? "Verified" : "Verified company"}
    </span>
  );
}

export function PendingBadge() {
  return (
    <span className="rounded-sm bg-notice-tint px-1.5 py-0.5 text-xs font-medium text-notice">
      Verification pending
    </span>
  );
}

export function Price({ listing }: { listing: Listing }) {
  const price = formatPrice(listing);
  if (!price) {
    return <span className="text-[0.85em] font-medium text-black underline underline-offset-2">Request quote</span>;
  }
  return (
    <span className="whitespace-nowrap">
      <span className="font-semibold text-ink">{price}</span>
      <span className="text-[0.8em] text-muted"> / {listing.priceUnit}</span>
    </span>
  );
}
