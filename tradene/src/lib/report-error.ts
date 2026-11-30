import { browserSupabase } from "./supabase-browser";

// Sends an error a visitor ran into to the database, which emails staff a
// summary (see supabase/migrations/0019_error_alerts.sql). Never throws, and
// sends at most a few per page load so one broken page cannot flood it.

let sentThisLoad = 0;

// Noise from browsers, extensions and dropped connections, not from the site.
const IGNORED = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /Failed to fetch|Load failed|NetworkError|network connection was lost/i,
  /AbortError|The operation was aborted/i,
  /Minified React error #418|Hydration failed/i,
  /chrome-extension:|moz-extension:|safari-web-extension:/i,
];

export function reportError(error: unknown, extra: { digest?: string | null } = {}) {
  try {
    if (process.env.NODE_ENV !== "production" || sentThisLoad >= 5) return;
    const message = error instanceof Error ? error.message : String(error ?? "");
    const detail = error instanceof Error ? (error.stack ?? null) : null;
    if (IGNORED.some((pattern) => pattern.test(message) || (detail && pattern.test(detail)))) return;
    const db = browserSupabase();
    if (!db) return;
    sentThisLoad += 1;
    void db.rpc("log_error", {
      source: "browser",
      message,
      path: window.location.pathname,
      digest:
        extra.digest ??
        (typeof error === "object" && error && "digest" in error ? String(error.digest) : null),
      detail,
      user_agent: navigator.userAgent,
    });
  } catch {
    // Reporting must never break the page.
  }
}
