import type { Instrumentation } from "next";

// Errors on the server (a page or action that failed while loading) are sent
// to the database, which emails staff a summary. See 0019_error_alerts.sql.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || process.env.NODE_ENV !== "production") return;

  const message = error instanceof Error ? error.message : String(error);
  const digest =
    typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : null;
  const agent = request.headers["user-agent"];
  try {
    await fetch(`${url}/rest/v1/rpc/log_error`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "server",
        message,
        path: request.path,
        digest,
        detail: `${request.method} ${context.routePath} (${context.routeType})\n${
          error instanceof Error ? (error.stack ?? "") : ""
        }`,
        user_agent: Array.isArray(agent) ? agent[0] : (agent ?? null),
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Reporting must never make things worse.
  }
};
