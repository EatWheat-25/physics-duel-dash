"use client";

// Opens a listing's COA / TDS / SDS. The files are private, so this asks the
// database for a short-lived link as the signed-in person; anyone else is
// sent to sign in first.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import type { DocumentKind } from "@/lib/types";

export function DocumentLink({
  kind,
  name,
  path,
}: {
  kind: DocumentKind;
  name: string;
  path?: string;
}) {
  const router = useRouter();
  const [note, setNote] = useState(path ? "Open document" : "Sign in to view");

  async function open() {
    const db = browserSupabase();
    if (!db || !path) {
      router.push("/sign-in");
      return;
    }
    const { data: session } = await db.auth.getSession();
    if (!session.session) {
      router.push("/sign-in");
      return;
    }
    setNote("Opening…");
    const { data, error } = await db.storage
      .from("listing-documents")
      .createSignedUrl(path, 60);
    if (error || !data) {
      setNote("Could not open the file");
      return;
    }
    setNote("Open document");
    window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <button
      type="button"
      onClick={open}
      className="flex h-full w-full items-center gap-3 rounded-md border border-line p-3 text-left hover:border-brand"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-tint font-mono text-xs font-medium text-brand">
        {kind}
      </span>
      <span className="min-w-0 text-sm">
        <span className="block text-ink">{name}</span>
        <span className="text-muted">{note}</span>
      </span>
    </button>
  );
}
