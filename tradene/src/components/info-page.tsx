import Link from "next/link";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { FromFriendsChemicals } from "./friends-chemicals";

/** Header block shared by the About, Contact and FAQ pages. */
export function InfoHero({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="border-b border-line bg-surface">
      <div className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted">{eyebrow}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-[40px] sm:leading-[1.15]">
          {title}
        </h1>
        {children && <div className="mt-4 max-w-2xl text-base text-body sm:text-lg">{children}</div>}
        <FromFriendsChemicals className="mt-5" />
      </div>
    </section>
  );
}

/** The page frame: site header, the page's content, a closing call to action, footer. */
export function InfoPage({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        {children}
        <section className="mx-auto max-w-4xl px-4 pb-16 pt-4">
          <div className="flex flex-col items-start justify-between gap-5 rounded-2xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:p-8">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-ink">Ready to start?</h2>
              <p className="mt-1 text-body">
                Search for what you need, or list your products. Tradene is free.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/search"
                className="inline-flex h-11 items-center rounded-full bg-brand px-5 font-medium text-white hover:bg-brand-dark"
              >
                Browse chemicals
              </Link>
              <Link
                href="/account"
                className="inline-flex h-11 items-center rounded-full border border-line-strong px-5 font-medium text-ink hover:bg-surface-hover"
              >
                Start selling
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
