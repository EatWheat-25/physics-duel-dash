"use client";

import { useEffect, useRef } from "react";

// Cloudflare Turnstile: a check that the person signing in is not a bot.
// Usually invisible; now and then it asks for a single click.
//
// It is switched on by setting NEXT_PUBLIC_TURNSTILE_SITE_KEY (in Vercel) and
// turning on CAPTCHA protection with the matching secret in Supabase
// (Authentication -> Attack Protection). Until then nothing is shown and
// sign-in works as before.

export const BOT_CHECK_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

type Turnstile = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<void> | null = null;

function loadScript() {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error("The bot check could not load."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Shows the check and reports its token. A token works once: change `resetKey`
 * after each attempt to get a fresh one.
 */
export function BotCheck({
  onToken,
  resetKey = 0,
}: {
  onToken: (token: string) => void;
  resetKey?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const report = useRef(onToken);
  useEffect(() => {
    report.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!BOT_CHECK_SITE_KEY) return;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile || widget.current) return;
        widget.current = window.turnstile.render(box.current, {
          sitekey: BOT_CHECK_SITE_KEY,
          size: "flexible",
          appearance: "interaction-only",
          callback: (token: string) => report.current(token),
          "expired-callback": () => report.current(""),
          "error-callback": () => report.current(""),
        });
      })
      .catch(() => report.current(""));
    return () => {
      cancelled = true;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, []);

  useEffect(() => {
    if (resetKey && widget.current && window.turnstile) {
      report.current("");
      window.turnstile.reset(widget.current);
    }
  }, [resetKey]);

  if (!BOT_CHECK_SITE_KEY) return null;
  return <div ref={box} className="min-h-0" />;
}
