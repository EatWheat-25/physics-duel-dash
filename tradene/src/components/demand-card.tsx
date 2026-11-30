import Link from "next/link";
import { CompanyLogo } from "./company-logo";
import {
  formatDate,
  formatQuantity,
  formatRs,
  formatTargetPrice,
  type Demand,
} from "@/lib/demand-format";

/** Who posted it: their company, or just "A buyer in Lahore". */
export function DemandBuyer({ demand, size = "sm" }: { demand: Demand; size?: "sm" | "lg" }) {
  const logoClass = size === "lg" ? "h-11 w-11 rounded-full text-lg" : "h-7 w-7 rounded-full text-xs";
  if (demand.buyer) {
    return (
      <span className="flex min-w-0 items-center gap-2">
        <CompanyLogo name={demand.buyer.name} logo={demand.buyer.logo} className={logoClass} />
        <span className={`min-w-0 truncate ${size === "lg" ? "font-semibold text-ink" : "text-sm text-body"}`}>
          {demand.buyer.name}
        </span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center bg-surface font-semibold text-muted ${logoClass}`}
      >
        B
      </span>
      <span className={size === "lg" ? "font-semibold text-ink" : "text-sm text-body"}>
        {demand.city ? `A buyer in ${demand.city}` : "A buyer"}
      </span>
    </span>
  );
}

/** The price line: the buyer's price, their budget, or that it is private. */
export function DemandPrice({ demand }: { demand: Demand }) {
  const price = formatTargetPrice(demand);
  if (price) return <span className="font-semibold text-ink">{price}</span>;
  if (demand.budget !== null) {
    return <span className="font-semibold text-ink">Budget {formatRs(demand.budget)}</span>;
  }
  return (
    <span className="text-muted">{demand.showPrice ? "Open to offers" : "Price kept private"}</span>
  );
}

export function DemandCard({ demand }: { demand: Demand }) {
  const quantity = formatQuantity(demand.quantity, demand.unit);
  return (
    <Link
      href={`/demands/${demand.id}`}
      className="group flex w-full flex-col rounded-2xl border border-line bg-white p-5 shadow-card hover:border-line-strong hover:shadow-lift"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white">
          Buying
        </span>
        <span className="text-xs text-muted">{formatDate(demand.createdAt)}</span>
      </div>

      <h2 className="mt-3 line-clamp-2 text-lg font-semibold leading-snug text-ink group-hover:underline">
        {demand.title}
      </h2>

      <dl className="mb-4 mt-3 space-y-1.5 text-sm">
        {quantity && (
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted">Quantity</dt>
            <dd className="text-ink">
              {quantity}
              {demand.repeat === "monthly" && <span className="text-muted"> every month</span>}
            </dd>
          </div>
        )}
        <div className="flex gap-2">
          <dt className="w-20 shrink-0 text-muted">Price</dt>
          <dd>
            <DemandPrice demand={demand} />
          </dd>
        </div>
        {demand.city && (
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted">Deliver to</dt>
            <dd className="text-ink">{demand.city}</dd>
          </div>
        )}
        {demand.neededBy && (
          <div className="flex gap-2">
            <dt className="w-20 shrink-0 text-muted">Needed by</dt>
            <dd className="text-ink">{formatDate(demand.neededBy)}</dd>
          </div>
        )}
      </dl>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
        <DemandBuyer demand={demand} />
        <span className="shrink-0 text-xs text-muted">
          {demand.offers === 0 ? "No offers yet" : demand.offers === 1 ? "1 offer" : `${demand.offers} offers`}
        </span>
      </div>
    </Link>
  );
}

/**
 * A small demand card for the home page: the same facts as DemandCard in a
 * narrow card, so several fit side by side without pushing the products down.
 */
export function DemandCardCompact({ demand }: { demand: Demand }) {
  const quantity = formatQuantity(demand.quantity, demand.unit);
  const facts = [quantity && `${quantity}${demand.repeat === "monthly" ? " / month" : ""}`, demand.city].filter(
    Boolean,
  );
  return (
    <Link
      href={`/demands/${demand.id}`}
      className="group flex w-full flex-col rounded-xl border border-line bg-white p-3 shadow-card hover:border-line-strong"
    >
      <p className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-ink px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
          Buying
        </span>
        <span className="text-[10px] text-muted">{formatDate(demand.createdAt)}</span>
      </p>
      <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-5 text-ink group-hover:underline">
        {demand.title}
      </p>
      <p className="mt-1.5 truncate text-sm">
        <DemandPrice demand={demand} />
      </p>
      <p className="truncate text-xs text-muted">{facts.length > 0 ? facts.join(" · ") : "\u00a0"}</p>
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2 text-[11px] text-muted">
        <span className="min-w-0 truncate">
          {demand.buyer ? demand.buyer.name : demand.city ? `A buyer in ${demand.city}` : "A buyer"}
        </span>
        <span className="shrink-0">
          {demand.offers === 0 ? "0 offers" : demand.offers === 1 ? "1 offer" : `${demand.offers} offers`}
        </span>
      </div>
    </Link>
  );
}
