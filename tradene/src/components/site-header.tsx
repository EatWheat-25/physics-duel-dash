import Link from "next/link";
import { AccountNav } from "./account-nav";
import { FromFriendsChemicals } from "./friends-chemicals";

// Shown in the category bar under the header. Kept here rather than loaded so
// the header can render instantly on every page.
export const headerCategories = [
  "Alkalis & Acids",
  "Solvents & Glycols",
  "Petroleum Solvents",
  "Surfactants",
  "Pigments & Fillers",
  "Food & Pharma Ingredients",
  "Water Treatment",
  "Oleochemicals",
  "Salts & Minerals",
];

/** The Tradene mark: a benzene hexagon split into two halves, one raised. */
export function LogoMark({ className = "h-8 w-7" }: { className?: string }) {
  return (
    <svg viewBox="60 40 280 320" className={className} fill="currentColor" aria-hidden="true">
      <polygon points="192,56 79.4,121 79.4,251 192,316" />
      <polygon points="208,84 320.6,149 320.6,279 208,344" />
    </svg>
  );
}

/**
 * The logo: black on light pages, white in dark mode. `light` is for dark
 * blocks such as the footer, where it is always white. "from Friends
 * Chemicals" sits under the name.
 */
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link
      href="/"
      className={`flex shrink-0 items-center gap-2 ${light ? "text-white" : "text-ink"}`}
      aria-label="Tradene home"
    >
      <LogoMark className="h-9 w-8" />
      <span className="flex flex-col items-start gap-1">
        <span className="font-logo text-[24px] font-semibold leading-none tracking-[-0.02em]">
          Tradene
        </span>
        <FromFriendsChemicals size="xs" />
      </span>
    </Link>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="9" cy="9" r="6" />
      <path d="M13.5 13.5L17 17" />
    </svg>
  );
}

export function SearchForm({
  defaultValue,
  size = "md",
}: {
  defaultValue?: string;
  size?: "md" | "lg";
}) {
  const large = size === "lg";
  return (
    <form
      action="/search"
      role="search"
      className={`flex w-full items-center overflow-hidden rounded-full bg-brand-tint focus-within:bg-white focus-within:ring-2 focus-within:ring-black ${
        large ? "h-14" : "h-11"
      }`}
    >
      <label htmlFor={`q-${size}`} className="sr-only">
        Search chemicals by name or CAS number
      </label>
      <SearchIcon className="ml-4 h-4 w-4 shrink-0 text-muted" />
      <input
        id={`q-${size}`}
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder="Search chemicals or CAS number"
        className={`min-w-0 flex-1 bg-transparent text-ink placeholder:text-muted focus:outline-none ${
          large ? "px-4 text-base" : "px-3 text-sm"
        }`}
      />
      <button
        type="submit"
        className={`m-1 h-[calc(100%-8px)] shrink-0 rounded-full bg-black font-medium text-white hover:bg-brand-dark ${
          large ? "px-7 text-base" : "px-5 text-sm"
        }`}
      >
        Search
      </button>
    </form>
  );
}

export function SiteHeader({
  showSearch = true,
  query,
}: {
  showSearch?: boolean;
  query?: string;
}) {
  return (
    <header className="z-40 border-b border-line bg-white/95 backdrop-blur md:sticky md:top-0">
      <div className="mx-auto flex h-[68px] max-w-7xl items-center gap-3 px-4 sm:gap-8">
        <Logo />
        <div className="hidden max-w-2xl flex-1 md:block">
          {showSearch && <SearchForm defaultValue={query} />}
        </div>
        <AccountNav />
      </div>
      {showSearch && (
        <div className="px-4 pb-3 md:hidden">
          <SearchForm defaultValue={query} />
        </div>
      )}

      {/* Category bar */}
      <nav aria-label="Categories">
        <ul className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3 text-sm [scrollbar-width:none]">
          <li>
            <Link
              href="/search"
              className="flex h-9 items-center whitespace-nowrap rounded-full bg-black px-4 font-medium text-white hover:bg-brand-dark"
            >
              All
            </Link>
          </li>
          {/* On phones the header has no room for Demands, so it is here. */}
          <li className="md:hidden">
            <Link
              href="/demands"
              className="flex h-9 items-center whitespace-nowrap rounded-full border border-black px-4 font-medium text-ink hover:bg-surface"
            >
              Demands
            </Link>
          </li>
          {headerCategories.map((c) => (
            <li key={c}>
              <Link
                href={`/search?category=${encodeURIComponent(c)}`}
                className="flex h-9 items-center whitespace-nowrap rounded-full border border-line-strong px-4 text-body hover:border-black hover:text-black"
              >
                {c}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
