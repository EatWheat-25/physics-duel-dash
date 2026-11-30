"use client";

import Link from "next/link";
import { useEffect } from "react";
import { reportError } from "@/lib/report-error";
import { SiteHeader } from "@/components/site-header";

// Shown instead of a broken page when something fails while loading, for
// example when the database is briefly unreachable. "Try again" reloads only
// the part of the page that failed.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    reportError(error);
  }, [error]);

  // In production the real message is hidden; the digest matches the server logs.
  const reference = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <>
      <SiteHeader />

      <main className="flex flex-1 items-center bg-surface">
        <div className="mx-auto w-full max-w-md px-4 py-20 text-center">
          <p className="font-mono text-sm text-muted">Something went wrong</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            This page did not load
          </h1>
          <p className="mt-2 text-body">
            It is usually a short connection problem. Try again, and if it keeps
            happening, come back in a few minutes.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className="rounded-full bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark"
            >
              Try again
            </button>
            <Link
              href="/"
              className="rounded-full border border-line-strong bg-white px-5 py-2.5 font-medium text-ink hover:bg-surface"
            >
              Go to home
            </Link>
          </div>
          {reference && (
            <p className="mt-6 font-mono text-xs text-muted">Reference: {reference}</p>
          )}
        </div>
      </main>
    </>
  );
}
