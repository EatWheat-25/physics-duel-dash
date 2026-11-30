"use client";

import Link from "next/link";
import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";
import {
  Filters,
  Panel,
  StatusPill,
  TableState,
  dateLabel,
  must,
  smallButtonClass,
  smallDangerClass,
  useLoad,
} from "./shared";

type Row = {
  id: string;
  target_type: "listing" | "company" | "demand" | "conversation";
  target_id: string;
  reason: string;
  details: string | null;
  status: "open" | "resolved" | "dismissed";
  created_at: string;
  reporter_id: string;
  reporter_email: string | null;
  target_label: string;
  target_link: string | null;
  target_hidden: boolean | null;
  about_company_id: string | null;
  about_company: string | null;
  about_email: string | null;
  same_target_reports: number;
};

type ChatLine = { id: number; sender_id: string; body: string; created_at: string };

const REASON: Record<string, string> = {
  scam: "Scam or fraud",
  fake: "Fake product or company",
  spam: "Spam",
  wrong_info: "Wrong information",
  abuse: "Rude or abusive",
  other: "Something else",
};

const TYPE: Record<Row["target_type"], string> = {
  listing: "Product",
  company: "Company",
  demand: "Demand",
  conversation: "Chat",
};

/** What "Hide" does for each kind of report. */
const HIDE: Record<Row["target_type"], string> = {
  listing: "Remove product",
  company: "Hide company",
  demand: "Close demand",
  conversation: "Hide their company",
};

const filters = ["open", "all"] as const;

async function loadReports(db: SupabaseClient, filter: (typeof filters)[number]) {
  return must(await db.rpc("admin_reports", { only_open: filter === "open" })) as Row[];
}

export function Reports({ adminId }: { adminId: string }) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("open");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [chats, setChats] = useState<Record<string, ChatLine[] | "loading">>({});
  const { data, error, reload } = useLoad((db) => loadReports(db, filter), filter);

  /** Close every open report about the same thing, so the list stays short. */
  async function close(db: SupabaseClient, row: Row, status: "resolved" | "dismissed") {
    return db
      .from("reports")
      .update({ status, resolved_by: adminId, resolved_at: new Date().toISOString() })
      .eq("target_type", row.target_type)
      .eq("target_id", row.target_id)
      .eq("status", "open");
  }

  async function act(row: Row, action: "hide" | "resolve" | "dismiss") {
    const db = browserSupabase();
    if (!db) return;
    if (action === "hide" && !window.confirm(`${HIDE[row.target_type]}: ${row.target_label}?`)) return;
    setBusy(true);
    setActionError("");
    let failure: { message: string } | null = null;
    if (action === "hide") {
      const hidden =
        row.target_type === "listing"
          ? await db.from("listings").update({ status: "removed" }).eq("id", row.target_id)
          : row.target_type === "company"
            ? await db.from("companies").update({ verification: "rejected" }).eq("id", row.target_id)
            : row.target_type === "demand"
              ? await db.from("demands").update({ status: "closed" }).eq("id", row.target_id)
              : row.about_company_id
                ? await db.from("companies").update({ verification: "rejected" }).eq("id", row.about_company_id)
                : { error: { message: "This person has no company to hide." } };
      failure = hidden.error;
    }
    if (!failure) {
      failure = (await close(db, row, action === "dismiss" ? "dismissed" : "resolved")).error;
    }
    if (failure) setActionError(`That did not work. ${failure.message}`);
    setBusy(false);
    reload();
  }

  async function showChat(row: Row) {
    const db = browserSupabase();
    if (!db) return;
    if (chats[row.id]) {
      setChats((c) => {
        const next = { ...c };
        delete next[row.id];
        return next;
      });
      return;
    }
    setChats((c) => ({ ...c, [row.id]: "loading" }));
    const { data: lines } = await db
      .from("messages")
      .select("id, sender_id, body, created_at")
      .eq("conversation_id", row.target_id)
      .order("created_at", { ascending: false })
      .limit(30);
    setChats((c) => ({ ...c, [row.id]: ((lines ?? []) as ChatLine[]).reverse() }));
  }

  return (
    <Panel
      title="Reports"
      description="What people have reported. Hiding takes it off the site; the public pages can take a few minutes to catch up. Reporters are never shown to the person reported."
      actions={<Filters options={filters} value={filter} onChange={setFilter} />}
    >
      {actionError && <p className="px-4 pt-3 text-sm text-danger">{actionError}</p>}
      <TableState
        loading={data === null && !error}
        error={
          error && /admin_reports|schema cache/i.test(error)
            ? "Reports are not switched on yet. Run supabase/migrations/0017_reports_blocks_limits.sql in the Supabase SQL Editor."
            : error
        }
        empty={data?.length === 0 && (filter === "open" ? "No open reports. All clear." : "No reports yet.")}
      />
      {data && data.length > 0 && (
        <ul className="divide-y divide-line">
          {data.map((row) => {
            const chat = chats[row.id];
            return (
              <li key={row.id} className="px-4 py-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="rounded-sm bg-surface px-1.5 py-0.5 text-xs font-medium text-body">
                        {TYPE[row.target_type]}
                      </span>
                      {row.target_link ? (
                        <Link href={row.target_link} target="_blank" className="font-medium text-ink hover:text-brand">
                          {row.target_label}
                        </Link>
                      ) : (
                        <span className="font-medium text-ink">{row.target_label}</span>
                      )}
                      {row.target_hidden && <StatusPill value="removed" />}
                      {row.status !== "open" && <StatusPill value={row.status} />}
                      {row.same_target_reports > 1 && (
                        <span className="rounded-sm bg-danger-tint px-1.5 py-0.5 text-xs font-medium text-danger">
                          {row.same_target_reports} reports
                        </span>
                      )}
                    </p>
                    <p className="text-ink">
                      <strong className="font-medium">{REASON[row.reason] ?? row.reason}</strong>
                      {row.details && <span className="text-body">: “{row.details}”</span>}
                    </p>
                    <p className="text-xs text-muted">
                      About {row.about_company ?? "someone without a company"}
                      {row.about_email && ` (${row.about_email})`} · Reported by {row.reporter_email ?? "unknown"} ·{" "}
                      {dateLabel(row.created_at)}
                    </p>
                  </div>
                  {row.status === "open" && (
                    <div className="flex flex-wrap gap-2">
                      {row.target_type === "conversation" && (
                        <button type="button" onClick={() => showChat(row)} className={smallButtonClass}>
                          {chat ? "Hide chat" : "Read chat"}
                        </button>
                      )}
                      {!row.target_hidden && (row.target_type !== "conversation" || row.about_company_id) && (
                        <button type="button" disabled={busy} onClick={() => act(row, "hide")} className={smallDangerClass}>
                          {HIDE[row.target_type]}
                        </button>
                      )}
                      <button type="button" disabled={busy} onClick={() => act(row, "resolve")} className={smallButtonClass}>
                        Done
                      </button>
                      <button type="button" disabled={busy} onClick={() => act(row, "dismiss")} className={smallButtonClass}>
                        Ignore
                      </button>
                    </div>
                  )}
                </div>
                {chat && (
                  <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto rounded-lg bg-surface p-3">
                    {chat === "loading" ? (
                      <p className="text-muted">Loading…</p>
                    ) : chat.length === 0 ? (
                      <p className="text-muted">No messages.</p>
                    ) : (
                      chat.map((line) => (
                        <p key={line.id} className="whitespace-pre-wrap break-words">
                          <span className="text-xs text-muted">
                            {new Date(line.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{" "}
                          </span>{" "}
                          <strong className="font-medium">
                            {line.sender_id === row.reporter_id ? "Reporter" : "Reported"}:
                          </strong>{" "}
                          {line.body}
                        </p>
                      ))
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
