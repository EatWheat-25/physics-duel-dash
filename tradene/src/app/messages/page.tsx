import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { MessagesApp } from "@/components/messages-app";

export const metadata: Metadata = {
  title: "Messages",
  robots: { index: false },
};

export default function MessagesPage() {
  return (
    <>
      <SiteHeader />

      <main className="flex-1 bg-surface">
        <div className="mx-auto w-full max-w-7xl px-4 py-6">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Messages</h1>
          <div className="mt-5">
            <Suspense fallback={<p className="text-sm text-muted">Loading your messages…</p>}>
              <MessagesApp />
            </Suspense>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
