import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export default function NotFound() {
  return (
    <>
      <SiteHeader />

      <main className="flex flex-1 items-center bg-surface">
        <div className="mx-auto w-full max-w-md px-4 py-20 text-center">
          <p className="font-mono text-sm text-muted">404</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            We could not find that page
          </h1>
          <p className="mt-2 text-body">
            The product or company may have been removed, or the link may be
            wrong.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/search"
              className="rounded-full bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark"
            >
              Browse chemicals
            </Link>
            <Link
              href="/"
              className="rounded-full border border-line-strong bg-white px-5 py-2.5 font-medium text-ink hover:bg-surface"
            >
              Go to home
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
