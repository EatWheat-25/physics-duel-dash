"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";
import { MessagesLink } from "./message-alerts";

function Icon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const userIcon = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5";
const chatIcon = "M4 5h16v11H9l-5 4V5z";
// A clipboard with a list: what buyers want.
const demandIcon = "M9 4h6v3H9zM7 5.5H5.5V20h13V5.5H17M9 11h6M9 15h4";
const gearIcon =
  "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z";

/**
 * The right-hand side of the header. Runs in the browser so that the pages
 * themselves stay identical for everyone and can be served from cache.
 */
export function AccountNav() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const db = browserSupabase();
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const iconLink =
    "flex items-center gap-1.5 rounded-full px-2 py-2 text-sm text-body hover:bg-brand-tint hover:text-black sm:px-3";

  return (
    <nav className="ml-auto flex items-center gap-0.5 whitespace-nowrap sm:gap-3">
      {/* On phones Demands is in the category row instead (see SiteHeader). */}
      <Link href="/demands" className={`${iconLink} max-md:hidden`} aria-label="Demands">
        <Icon d={demandIcon} />
        <span className="hidden md:inline">Demands</span>
      </Link>
      {signedIn ? (
        <>
          <MessagesLink className={iconLink} icon={<Icon d={chatIcon} />} />
          <Link href="/account" className={iconLink}>
            <Icon d={userIcon} />
            <span className="hidden md:inline">My account</span>
          </Link>
        </>
      ) : (
        <Link href="/sign-in" className={iconLink}>
          <Icon d={userIcon} />
          <span className="hidden md:inline">Sign in</span>
        </Link>
      )}
      {/* On phones Settings is in the footer, to leave room in the header. */}
      <Link href="/settings" className={`${iconLink} max-sm:hidden`} aria-label="Settings">
        <Icon d={gearIcon} />
      </Link>
      <Link
        href={signedIn ? "/account" : "/sign-in"}
        className="ml-1 rounded-full bg-black px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-dark sm:px-4"
      >
        <span className="hidden min-[400px]:inline">+ </span>Sell
      </Link>
    </nav>
  );
}
