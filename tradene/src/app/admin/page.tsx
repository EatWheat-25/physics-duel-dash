import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminApp } from "@/components/admin/admin-app";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted">Checking access…</p>}>
      <AdminApp />
    </Suspense>
  );
}
