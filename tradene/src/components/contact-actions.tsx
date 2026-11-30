"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { Notice } from "./form";

type Kind = "message" | "sample_request";

/**
 * The buttons that open a conversation with a seller. Signed-out visitors are
 * sent to sign in; signed-in ones go to their thread with this company, which
 * is created the first time.
 */
export function ContactActions({
  companyId,
  listingId,
  sampleAvailable = false,
  primaryLabel,
  fullWidth = true,
}: {
  companyId: string;
  listingId?: string;
  sampleAvailable?: boolean;
  primaryLabel: string;
  fullWidth?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Kind | null>(null);
  const [error, setError] = useState("");

  async function start(kind: Kind) {
    const db = browserSupabase();
    if (!db) {
      setError("Messaging is not set up on this site yet.");
      return;
    }
    setBusy(kind);
    setError("");

    const { data } = await db.auth.getSession();
    const me = data.session?.user.id;
    if (!me) {
      router.push("/sign-in");
      return;
    }

    const own = await db
      .from("companies")
      .select("id")
      .eq("id", companyId)
      .eq("owner_id", me)
      .maybeSingle();
    if (own.data) {
      setError("This is your own company, so there is nobody to message.");
      setBusy(null);
      return;
    }

    const existing = await db
      .from("conversations")
      .select("id")
      .eq("buyer_id", me)
      .eq("seller_company_id", companyId)
      .maybeSingle();
    let conversationId: string | undefined = existing.data?.id;

    if (!conversationId) {
      const created = await db
        .from("conversations")
        .insert({ buyer_id: me, seller_company_id: companyId })
        .select("id")
        .single();
      if (created.error) {
        setError(`We could not start the conversation. ${created.error.message}`);
        setBusy(null);
        return;
      }
      conversationId = created.data.id;
    }

    const params = new URLSearchParams({ c: conversationId as string });
    if (listingId) params.set("listing", listingId);
    if (kind !== "message") params.set("kind", kind);
    router.push(`/messages?${params}`);
  }

  const width = fullWidth ? "w-full" : "w-full sm:w-auto";

  return (
    <div className={fullWidth ? "space-y-2" : "w-full space-y-2 sm:w-auto"}>
      <button
        type="button"
        onClick={() => start("message")}
        disabled={busy !== null}
        className={`${width} rounded-full bg-brand px-5 py-3 text-center font-medium text-white hover:bg-brand-dark disabled:opacity-60`}
      >
        {busy === "message" ? "Opening…" : primaryLabel}
      </button>
      {sampleAvailable && (
        <button
          type="button"
          onClick={() => start("sample_request")}
          disabled={busy !== null}
          className={`${width} rounded-full border border-line-strong bg-white px-5 py-3 text-center font-medium text-ink hover:bg-surface disabled:opacity-60`}
        >
          {busy === "sample_request" ? "Opening…" : "Request a sample"}
        </button>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
