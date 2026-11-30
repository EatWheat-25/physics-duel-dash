"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

// Last resort, used only if the whole site frame fails. It replaces the root
// layout, so it carries its own page and plain styles instead of the site's.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    reportError(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
          background: "#f6f6f4",
          color: "#111",
          textAlign: "center",
          padding: "0 16px",
        }}
      >
        <title>Something went wrong — Tradene</title>
        <div style={{ maxWidth: 420 }}>
          <p style={{ fontWeight: 600, fontSize: 22, margin: 0 }}>Tradene</p>
          <h1 style={{ fontSize: 24, margin: "24px 0 8px" }}>This page did not load</h1>
          <p style={{ color: "#555", lineHeight: 1.5, margin: 0 }}>
            It is usually a short connection problem. Try again, and if it keeps
            happening, come back in a few minutes.
          </p>
          <div style={{ marginTop: 24, display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => retry()}
              style={{
                border: 0,
                borderRadius: 999,
                background: "#111",
                color: "#fff",
                padding: "10px 20px",
                fontSize: 16,
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            {/* A plain link on purpose: the app itself may be what failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              style={{
                borderRadius: 999,
                border: "1px solid #ccc",
                background: "#fff",
                color: "#111",
                padding: "10px 20px",
                fontSize: 16,
                fontWeight: 500,
                textDecoration: "none",
              }}
            >
              Go to home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
