import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ProductCard } from "@/components/product-card";
import { CategoryIcon } from "@/components/icons";
import { getCategories, searchListings } from "@/lib/data";
import { cities } from "@/lib/types";

export const metadata: Metadata = { title: "Browse chemicals" };

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

// The search terms are only known per request, so the page shell is sent
// immediately and the results stream in behind it.
export default function SearchPage(props: PageProps<"/search">) {
  return (
    <Suspense fallback={<SearchFallback />}>
      <SearchResults searchParams={props.searchParams} />
    </Suspense>
  );
}

function SearchFallback() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-surface">
        <p className="mx-auto max-w-7xl px-4 py-8 text-sm text-muted">
          Loading products…
        </p>
      </main>
      <SiteFooter />
    </>
  );
}

async function SearchResults({
  searchParams,
}: {
  searchParams: PageProps<"/search">["searchParams"];
}) {
  const params = await searchParams;
  const q = first(params.q) ?? "";
  const category = first(params.category) ?? "";
  const city = first(params.city) ?? "";
  const [results, categories] = await Promise.all([
    searchListings({ q, category, city }),
    getCategories(),
  ]);

  // Builds a link that keeps the other active filters in place.
  const href = (next: { q?: string; category?: string; city?: string }) => {
    const merged = { q, category, city, ...next };
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) {
      if (value) query.set(key, value);
    }
    const text = query.toString();
    return text ? `/search?${text}` : "/search";
  };

  const heading = q ? `Results for “${q}”` : category || "All chemicals";
  const active = [
    q && { label: `“${q}”`, clear: href({ q: "" }) },
    category && { label: category, clear: href({ category: "" }) },
    city && { label: city, clear: href({ city: "" }) },
  ].filter((item): item is { label: string; clear: string } => Boolean(item));

  return (
    <>
      <SiteHeader query={q} />

      <main className="flex-1 bg-surface">
        <div className="mx-auto w-full max-w-7xl px-4 py-6">
          <nav className="text-sm text-muted" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">
              Home
            </Link>
            <span className="mx-2">/</span>
            <span className="text-body">Chemicals</span>
          </nav>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{heading}</h1>
            <p className="text-sm text-muted">
              {results.length} {results.length === 1 ? "product" : "products"}
            </p>
          </div>

          {active.length > 0 && (
            <ul className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              {active.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.clear}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-white py-1 pl-3 pr-2 text-ink hover:border-brand"
                  >
                    {item.label}
                    <span aria-hidden="true" className="text-base leading-none text-muted">
                      ×
                    </span>
                    <span className="sr-only">Remove filter</span>
                  </Link>
                </li>
              ))}
              {active.length > 1 && (
                <li>
                  <Link href="/search" className="font-medium text-brand hover:underline">
                    Clear all
                  </Link>
                </li>
              )}
            </ul>
          )}

          <div className="mt-5 grid gap-5 lg:grid-cols-[230px_1fr]">
            {/* Phones and tablets: filters as swipeable rows above the results */}
            <div className="min-w-0 space-y-2 text-sm lg:hidden">
              <ChipRow label="Category">
                <Chip href={href({ category: "" })} active={!category}>
                  All
                </Chip>
                {categories.map(({ name }) => (
                  <Chip key={name} href={href({ category: name })} active={category === name}>
                    {name}
                  </Chip>
                ))}
              </ChipRow>
              <ChipRow label="City">
                <Chip href={href({ city: "" })} active={!city}>
                  All
                </Chip>
                {cities.map((name) => (
                  <Chip key={name} href={href({ city: name })} active={city === name}>
                    {name}
                  </Chip>
                ))}
              </ChipRow>
            </div>

            <aside className="hidden space-y-4 text-sm lg:block lg:self-start">
              <FilterGroup title="Category">
                <FilterLink href={href({ category: "" })} active={!category}>
                  All categories
                </FilterLink>
                {categories.map(({ name, count }) => (
                  <FilterLink
                    key={name}
                    href={href({ category: name })}
                    active={category === name}
                    count={count}
                  >
                    <CategoryIcon category={name} className="h-[18px] w-[18px] shrink-0" />
                    {name}
                  </FilterLink>
                ))}
              </FilterGroup>
              <FilterGroup title="City">
                <FilterLink href={href({ city: "" })} active={!city}>
                  All cities
                </FilterLink>
                {cities.map((name) => (
                  <FilterLink key={name} href={href({ city: name })} active={city === name}>
                    {name}
                  </FilterLink>
                ))}
              </FilterGroup>
            </aside>

            <div className="min-w-0">
              {results.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                  {results.map((listing) => (
                    <ProductCard key={listing.slug} listing={listing} />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-line bg-white shadow-card px-6 py-16 text-center">
                  <p className="text-lg font-semibold text-ink">
                    No products match this search
                  </p>
                  <p className="mx-auto mt-2 max-w-sm text-sm text-body">
                    Check the spelling, try the CAS number, or remove a filter.
                    Controlled chemicals appear only to licensed accounts.
                  </p>
                  <Link
                    href="/search"
                    className="mt-5 inline-block rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-dark"
                  >
                    Clear search
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </span>
      <ul className="-mr-4 flex flex-1 gap-1.5 overflow-x-auto pr-4 [scrollbar-width:none]">{children}</ul>
    </div>
  );
}

function Chip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="shrink-0">
      <Link
        href={href}
        aria-current={active ? "true" : undefined}
        className={`block whitespace-nowrap rounded-full border px-3 py-1.5 ${
          active
            ? "border-brand bg-brand-tint font-medium text-brand"
            : "border-line-strong bg-white text-body"
        }`}
      >
        {children}
      </Link>
    </li>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-white shadow-card pb-2">
      <p className="px-4 pb-1 pt-3.5 text-xs font-medium uppercase tracking-wide text-muted">
        {title}
      </p>
      <ul>{children}</ul>
    </div>
  );
}

function FilterLink({
  href,
  active,
  count,
  children,
}: {
  href: string;
  active: boolean;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "true" : undefined}
        className={`flex items-center gap-2.5 px-4 py-2 ${
          active
            ? "bg-brand-tint font-medium text-brand"
            : "text-body hover:bg-surface hover:text-ink"
        }`}
      >
        {children}
        {count !== undefined && (
          <span className={`ml-auto text-xs ${active ? "text-brand" : "text-muted"}`}>
            {count}
          </span>
        )}
      </Link>
    </li>
  );
}
