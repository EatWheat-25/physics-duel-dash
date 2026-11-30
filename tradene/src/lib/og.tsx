import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { SITE_URL } from "./site";

// Share previews: the picture WhatsApp, Facebook, LinkedIn and X show when a
// Tradene link is shared. Drawn by next/og, which only understands flexbox and
// inline styles.

export const ogSize = { width: 1200, height: 630 };

const ink = "#111111";
const muted = "#6b6b6b";
const line = "#e4e4e0";
const fpiBlue = "#1d4f9c";

/** The address without https://, e.g. "tradene.pk". */
const host = SITE_URL.replace(/^https?:\/\//, "");

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={(size * 320) / 280} viewBox="60 40 280 320" fill={ink}>
      <polygon points="192,56 79.4,121 79.4,251 192,316" />
      <polygon points="208,84 320.6,149 320.6,279 208,344" />
    </svg>
  );
}

/**
 * The white card with the Tradene name on top and the web address below.
 * Pass one element as children: next/og lays out a fragment's parts in a row.
 */
export function ogImage({ children, label }: { children: ReactNode; label?: string }) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#ffffff",
          color: ink,
          padding: "56px 64px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <Mark size={46} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1, lineHeight: 1 }}>
                Tradene
              </div>
              <div style={{ fontSize: 18, color: fpiBlue, marginTop: 6 }}>from Friends Chemicals</div>
            </div>
          </div>
          {label && (
            <div
              style={{
                display: "flex",
                fontSize: 24,
                fontWeight: 600,
                border: `2px solid ${ink}`,
                borderRadius: 999,
                padding: "8px 22px",
              }}
            >
              {label}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center" }}>
          {children}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: `2px solid ${line}`,
            paddingTop: 22,
            fontSize: 24,
            color: muted,
          }}
        >
          <div style={{ display: "flex" }}>Pakistan&apos;s chemical marketplace</div>
          <div style={{ display: "flex", color: ink, fontWeight: 600 }}>{host}</div>
        </div>
      </div>
    ),
    ogSize,
  );
}

/** A big headline that shrinks for long names so it never runs off the card. */
export function OgTitle({ children, text }: { children?: ReactNode; text: string }) {
  const fontSize = text.length > 60 ? 48 : text.length > 34 ? 60 : 76;
  return (
    <div
      style={{
        display: "flex",
        fontSize,
        fontWeight: 700,
        letterSpacing: -1.5,
        lineHeight: 1.08,
        maxHeight: fontSize * 1.08 * 2 + 4,
        overflow: "hidden",
      }}
    >
      {children ?? text}
    </div>
  );
}

/** Up to three label/value pairs in a row, such as Price, Purity, City. */
export function OgFacts({ facts }: { facts: [string, string][] }) {
  return (
    <div style={{ display: "flex", gap: 56, marginTop: 36 }}>
      {facts.slice(0, 3).map(([label, value]) => (
        <div key={label} style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 22, color: muted, textTransform: "uppercase", letterSpacing: 2 }}>
            {label}
          </div>
          <div style={{ fontSize: 38, fontWeight: 600, marginTop: 6 }}>{value}</div>
        </div>
      ))}
    </div>
  );
}

/** A small grey line under the title, e.g. the CAS number or the seller. */
export function OgSubtitle({ text }: { text: string }) {
  return <div style={{ display: "flex", fontSize: 30, color: muted, marginTop: 14 }}>{text}</div>;
}

/**
 * A product photo as a data address, or null. Only JPEG and PNG can be drawn,
 * and a slow or missing photo must never break the preview.
 */
export async function loadPhoto(url: string | undefined): Promise<string | null> {
  if (!url || !/\.(jpe?g|png)$/i.test(url)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return null;
    const type = response.headers.get("content-type") ?? "image/jpeg";
    if (!/^image\/(jpeg|png)/.test(type)) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 3_000_000) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

export const ogColors = { ink, muted, line };
