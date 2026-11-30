"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { Notice, primaryButtonClass } from "./form";

export type ReportTarget = "listing" | "company" | "demand" | "conversation";

const REASONS: { value: string; label: string; for?: ReportTarget[] }[] = [
  { value: "scam", label: "Scam or fraud" },
  { value: "fake", label: "Fake product or fake company", for: ["listing", "company", "demand"] },
  { value: "spam", label: "Spam or advertising" },
  { value: "wrong_info", label: "Wrong price or information", for: ["listing", "company", "demand"] },
  { value: "abuse", label: "Rude or abusive", for: ["conversation", "company"] },
  { value: "other", label: "Something else" },
];

const NOUN: Record<ReportTarget, string> = {
  listing: "product",
  company: "company",
  demand: "demand",
  conversation: "chat",
};

/**
 * A small "Report" link that opens a form. Reports go to Tradene staff, who
 * see them in the admin panel. The person reported is not told who reported.
 */
export function ReportButton({
  target,
  targetId,
  className = "",
}: {
  target: ReportTarget;
  targetId: string;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<
    | { step: "form" }
    | { step: "signed-out" }
    | { step: "sending" }
    | { step: "sent"; reason: string; details: string; at: Date }
    | { step: "error"; message: string }
  >({ step: "form" });
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const noun = NOUN[target];

  async function open() {
    const db = browserSupabase();
    const { data } = (await db?.auth.getSession()) ?? { data: { session: null } };
    setState(data.session ? { step: "form" } : { step: "signed-out" });
    dialog.current?.showModal();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const db = browserSupabase();
    if (!db || !reason) return;
    setState({ step: "sending" });
    const { error } = await db.rpc("report", {
      target_type: target,
      target_id: targetId,
      reason,
      details: details.trim() || null,
    });
    if (error) {
      setState({
        step: "error",
        message: /function|schema cache/i.test(error.message)
          ? "Reporting is not switched on yet. Please try again later."
          : error.message,
      });
      return;
    }
    setState({ step: "sent", reason, details: details.trim(), at: new Date() });
    setReason("");
    setDetails("");
  }

  const close = () => dialog.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={open}
        className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-danger/40 bg-danger-tint px-3 text-xs font-semibold text-danger hover:border-danger hover:bg-danger hover:text-white ${className}`}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 22V4M4 4h13l-2 4 2 4H4" />
        </svg>
        Report {target === "conversation" ? "" : `this ${noun}`}
      </button>

      <dialog
        ref={dialog}
        aria-labelledby={`report-${targetId}`}
        onClick={(e) => e.target === dialog.current && close()}
        className="m-auto w-[min(92vw,440px)] rounded-2xl border border-line bg-white p-0 text-ink shadow-card backdrop:bg-black/40"
      >
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={`report-${targetId}`} className="text-lg font-semibold">
              {state.step === "sent" ? "Report sent" : `Report this ${noun}`}
            </h2>
            <button type="button" onClick={close} aria-label="Close" className="-mr-1 -mt-1 h-8 w-8 rounded-full text-xl text-muted hover:bg-surface">
              ×
            </button>
          </div>

          {state.step === "signed-out" ? (
            <div className="mt-3 space-y-4">
              <p className="text-sm text-body">Sign in so our team can follow up on your report.</p>
              <Link href="/sign-in" className={`w-full ${primaryButtonClass}`}>
                Sign in to report
              </Link>
            </div>
          ) : state.step === "sent" ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black text-white" aria-hidden="true">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12l5 5L20 7" />
                  </svg>
                </span>
                <p className="text-sm leading-relaxed text-body">
                  Thank you for helping keep Tradene safe. Our team will review your
                  report and take action if this {noun} breaks our rules. Your
                  report is confidential: the {noun === "chat" ? "other person" : noun === "company" ? "company" : "poster"} is
                  not told who reported it.
                </p>
              </div>

              <dl className="divide-y divide-line rounded-xl border border-line text-sm">
                <div className="flex justify-between gap-4 px-3.5 py-2.5">
                  <dt className="text-muted">Reason</dt>
                  <dd className="text-right font-medium text-ink">
                    {REASONS.find((r) => r.value === state.reason)?.label ?? state.reason}
                  </dd>
                </div>
                {state.details && (
                  <div className="px-3.5 py-2.5">
                    <dt className="text-muted">Your details</dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-ink">{state.details}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4 px-3.5 py-2.5">
                  <dt className="text-muted">Sent</dt>
                  <dd className="text-right text-ink">
                    {state.at.toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" })}
                  </dd>
                </div>
              </dl>

              <button type="button" onClick={() => { close(); setState({ step: "form" }); }} className={`w-full ${primaryButtonClass}`}>
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-3 space-y-4">
              <fieldset>
                <legend className="text-sm text-body">What is wrong?</legend>
                <div className="mt-2 space-y-1.5">
                  {REASONS.filter((r) => !r.for || r.for.includes(target)).map((r) => (
                    <label
                      key={r.value}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm ${
                        reason === r.value ? "border-black ring-1 ring-black" : "border-line-strong hover:border-black"
                      }`}
                    >
                      <input
                        type="radio"
                        name="reason"
                        value={r.value}
                        checked={reason === r.value}
                        onChange={() => setReason(r.value)}
                        className="h-4 w-4 accent-current"
                      />
                      {r.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div>
                <label htmlFor={`report-details-${targetId}`} className="text-sm font-medium">
                  More details <span className="font-normal text-muted">(optional)</span>
                </label>
                <textarea
                  id={`report-details-${targetId}`}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder="What happened?"
                  className="mt-1.5 w-full rounded-md border border-line-strong bg-white px-3 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none"
                />
              </div>
              {state.step === "error" && <Notice tone="error">{state.message}</Notice>}
              <button type="submit" disabled={!reason || state.step === "sending"} className={`w-full ${primaryButtonClass}`}>
                {state.step === "sending" ? "Sending…" : "Send report"}
              </button>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
