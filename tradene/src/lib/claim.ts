// A claim link someone opened before signing in. Kept on the device so the
// claim finishes on the account page, wherever sign-in sends them after.

const KEY = "tradene-pending-claim";

export function savePendingClaim(code: string | null) {
  try {
    if (code) localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch {
    // Private browsing: they can open the link again after signing in.
  }
}

/** The code, if one was saved in the last day. */
export function readPendingClaim(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved && typeof saved.code === "string" && Date.now() - saved.at < 24 * 60 * 60 * 1000) {
      return saved.code;
    }
  } catch {
    // Ignore unreadable storage.
  }
  return null;
}

/** Friendlier wording for what the database says when a claim fails. */
export function claimProblem(message: string) {
  if (/function|schema cache/i.test(message)) return "Claim links are not switched on yet. Please try again later.";
  return message;
}

/**
 * Where to go once signed in. On a claim link's page: stay there, so the
 * owner can claim. Otherwise ?next= (paths on this site only), or the account.
 */
export function afterSignIn(): string | null {
  if (window.location.pathname.startsWith("/claim/")) return null;
  return safeNext(new URLSearchParams(window.location.search).get("next"));
}

/** The page sign-in should come back to, for links that leave this page. */
export function signInReturnPath(): string {
  return window.location.pathname.startsWith("/claim/") ? window.location.pathname : (afterSignIn() ?? "/account");
}

/**
 * Only pages on this site, so a link cannot send people elsewhere. Accepts
 * a path or a full address on this site (the sign-in email passes one).
 */
export function safeNext(next: string | null): string {
  if (!next) return "/account";
  try {
    const url = new URL(next, window.location.origin);
    if (url.origin !== window.location.origin) return "/account";
    const path = url.pathname + url.search;
    return path === "/" || path.startsWith("/sign-in") ? "/account" : path;
  } catch {
    return "/account";
  }
}
