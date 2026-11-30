"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { Field, Notice, inputClass, primaryButtonClass } from "./form";
import { BOT_CHECK_SITE_KEY, BotCheck } from "./bot-check";
import { SHOW_FACEBOOK_SIGN_IN } from "@/lib/features";
import { afterSignIn, signInReturnPath } from "@/lib/claim";

type State =
  | { step: "idle" }
  | { step: "sending" }
  | { step: "redirecting"; provider: Provider }
  | { step: "sent"; email: string }
  | { step: "code" }
  | { step: "error"; message: string };

function friendly(message: string) {
  if (/rate limit|too many|security purposes/i.test(message)) {
    return "Too many sign-in emails were requested. Wait a few minutes and try again.";
  }
  if (/captcha/i.test(message)) {
    return "The robot check did not pass. Wait a second and try again.";
  }
  if (/invalid.*email|unable to validate/i.test(message)) {
    return "That email address does not look right. Check it and try again.";
  }
  return `We could not send the sign-in email. ${message}`;
}

type Provider = "google" | "facebook";

// The address a code was just sent to, kept so the code box is still there
// when the page reloads (phones often reload it while the person checks
// their email). Codes expire within an hour, so older entries are ignored.
const SENT_KEY = "tradene-sign-in-sent";

function rememberSent(email: string | null) {
  try {
    if (email) localStorage.setItem(SENT_KEY, JSON.stringify({ email, at: Date.now() }));
    else localStorage.removeItem(SENT_KEY);
  } catch {
    // Private browsing: the box simply is not restored.
  }
}

function recallSent(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SENT_KEY) ?? "null");
    if (saved && typeof saved.email === "string" && Date.now() - saved.at < 60 * 60 * 1000) return saved.email;
  } catch {
    // Ignore unreadable storage.
  }
  return null;
}

const providerName: Record<Provider, string> = {
  google: "Google",
  facebook: "Facebook",
};

// What Google, Facebook or Supabase reports back when a social sign-in fails.
function socialProblem(description: string) {
  if (/email/i.test(description)) {
    // Only Facebook accounts made with a phone number have no email.
    return "Your Facebook account has no email address, so we could not sign you in with it. Use Google or your email instead.";
  }
  if (/denied|cancel/i.test(description)) {
    return "Sign-in was cancelled. Try again, or choose another way below.";
  }
  return "That sign-in did not work. Try again, or choose another way below.";
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.46a5.52 5.52 0 01-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.11A12 12 0 0012 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28a7.2 7.2 0 010-4.56V6.61H1.27a12 12 0 000 10.78l4.01-3.11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.97 11.97 0 0012 0 12 12 0 001.27 6.61l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77z"
      />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path
        d="M15.12 15.47l.53-3.47h-3.33V9.75c0-.95.47-1.88 1.95-1.88h1.51V4.92s-1.37-.23-2.68-.23c-2.74 0-4.53 1.66-4.53 4.66V12H5.53v3.47h3.04V24a12.1 12.1 0 003.75 0v-8.53z"
        fill="#fff"
      />
    </svg>
  );
}

export function SignInForm() {
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "idle" });
  const [botToken, setBotToken] = useState("");
  const [botReset, setBotReset] = useState(0);

  // Already signed in (or just finished signing in): nothing to do here.
  useEffect(() => {
    const db = browserSupabase();
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      if (!session) return;
      rememberSent(null);
      const next = afterSignIn();
      if (next) router.replace(next);
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  // A code was sent before the page reloaded: show the code box again.
  useEffect(() => {
    const email = recallSent();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads storage once on arrival
    if (email) setState({ step: "sent", email });
  }, []);

  // Coming back from Google or Facebook with an error in the address.
  useEffect(() => {
    const params = new URLSearchParams(
      `${window.location.search.slice(1)}&${window.location.hash.slice(1)}`,
    );
    const error = params.get("error");
    if (!error) return;
    // Cancelling on Facebook comes back as "access_denied: Permissions error".
    const description = `${error}: ${params.get("error_description") ?? ""}`;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the address once on arrival
    setState({ step: "error", message: socialProblem(description) });
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  async function continueWith(provider: Provider) {
    const db = browserSupabase();
    if (!db) {
      setState({
        step: "error",
        message: "Sign-in is not set up on this site yet.",
      });
      return;
    }
    setState({ step: "redirecting", provider });
    const { error } = await db.auth.signInWithOAuth({
      provider,
      // Back to this page, which finishes signing in and moves on to the account.
      options: {
        redirectTo: `${window.location.origin}/sign-in?next=${encodeURIComponent(signInReturnPath())}`,
        ...(provider === "facebook" ? { scopes: "email" } : {}),
      },
    });
    if (error)
      setState({ step: "error", message: socialProblem(error.message) });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    const db = browserSupabase();
    if (!db) {
      setState({
        step: "error",
        message: "Sign-in is not set up on this site yet.",
      });
      return;
    }
    if (BOT_CHECK_SITE_KEY && !botToken) {
      setState({ step: "error", message: "Checking you are not a robot. Wait a second and press the button again." });
      return;
    }
    setState({ step: "sending" });
    const { error } = await db.auth.signInWithOtp({
      email,
      options: {
        // The emailed link may open in another browser (from the Gmail app),
        // so it carries where to go, such as back to a claim link.
        emailRedirectTo: `${window.location.origin}${signInReturnPath()}`,
        ...(botToken ? { captchaToken: botToken } : {}),
      },
    });
    // Each check works once; get a fresh one for the next try.
    setBotReset((n) => n + 1);
    if (!error) rememberSent(email);
    setState(
      error
        ? { step: "error", message: friendly(error.message) }
        : { step: "sent", email },
    );
  }

  if (state.step === "sent" || state.step === "code") {
    return (
      <EnterCode
        email={state.step === "sent" ? state.email : ""}
        onBack={() => {
          rememberSent(null);
          setState({ step: "idle" });
        }}
      />
    );
  }

  return (
    <div className="mt-7">
      <div className="space-y-3">
        {(SHOW_FACEBOOK_SIGN_IN ? (["google", "facebook"] as const) : (["google"] as const)).map((provider) => (
          <button
            key={provider}
            type="button"
            onClick={() => continueWith(provider)}
            disabled={state.step === "redirecting"}
            className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-line-strong bg-white font-medium text-ink hover:border-black disabled:opacity-50"
          >
            {provider === "google" ? <GoogleIcon /> : <FacebookIcon />}
            {state.step === "redirecting" && state.provider === provider
              ? `Opening ${providerName[provider]}…`
              : `Continue with ${providerName[provider]}`}
          </button>
        ))}
      </div>

      <div className="my-6 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" />
        or use your email
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={submit} className="space-y-4">
        <Field label="Work email" htmlFor="email">
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@company.com"
            className={inputClass}
          />
        </Field>
        <BotCheck onToken={setBotToken} resetKey={botReset} />
        <button
          type="submit"
          disabled={state.step === "sending"}
          className={`w-full ${primaryButtonClass}`}
        >
          {state.step === "sending" ? "Sending…" : "Email me a sign-in code"}
        </button>
        {state.step === "error" && (
          <Notice tone="error">{state.message}</Notice>
        )}
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        Already have a code?{" "}
        <button
          type="button"
          onClick={() => setState({ step: "code" })}
          className="font-medium text-brand hover:underline"
        >
          Enter it here
        </button>
      </p>
    </div>
  );
}

/**
 * After the email is sent: type the code from it here, or tap the link in it.
 * The code works even when the email is opened on another device.
 */
function EnterCode({ email: sentTo, onBack }: { email: string; onBack: () => void }) {
  const router = useRouter();
  const [email, setEmail] = useState(sentTo);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    const db = browserSupabase();
    const token = code.replace(/\D/g, "");
    if (!email.trim()) {
      setError("Type the email address the code was sent to.");
      return;
    }
    if (!db || token.length < 6) {
      setError("Type the code from the email. It is a number, like 123456.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: failure } = await db.auth.verifyOtp({ email: email.trim(), token, type: "email" });
    if (failure) {
      setBusy(false);
      setError(
        /expired|invalid/i.test(failure.message)
          ? "That code is wrong or has expired. Check the latest email, or ask for a new code."
          : `We could not sign you in. ${failure.message}`,
      );
      return;
    }
    rememberSent(null);
    const next = afterSignIn();
    if (next) router.replace(next);
  }

  return (
    <div className="mt-7 space-y-4">
      {sentTo ? (
        <Notice tone="info">
          We sent an email to <strong>{sentTo}</strong>. Type the code from it below, or tap
          the sign-in button in the email.
        </Notice>
      ) : (
        <p className="text-sm text-body">Type your email and the code from the sign-in email.</p>
      )}
      <form onSubmit={verify} className="space-y-4">
        {!sentTo && (
          <Field label="Work email" htmlFor="code-email">
            <input
              id="code-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className={inputClass}
            />
          </Field>
        )}
        <Field label="Code from the email" htmlFor="code">
          <input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus={Boolean(sentTo)}
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="123456"
            className={`${inputClass} text-center text-lg tracking-[0.3em]`}
          />
        </Field>
        <button type="submit" disabled={busy} className={`w-full ${primaryButtonClass}`}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        {error && <Notice tone="error">{error}</Notice>}
      </form>
      <button type="button" onClick={onBack} className="text-sm font-medium text-brand hover:underline">
        Use a different email or send a new code
      </button>
    </div>
  );
}
