"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { browserSupabase } from "@/lib/supabase-browser";

/** Sent by the Messages page when it marks a conversation read. */
export const MESSAGES_READ_EVENT = "tradene:messages-read";
/** Sent here when a new message arrives, so the Messages page can refresh. */
export const NEW_MESSAGE_EVENT = "tradene:new-message";

type Toast = { conversationId: string; name: string; body: string };

const POLL_MS = 30_000;
const TOAST_MS = 6_000;

/**
 * The Messages link in the header, with a red count of unread messages and a
 * small pop-up when a new one arrives. New messages are pushed live; a slow
 * check every 30 seconds catches anything missed.
 */
export function MessagesLink({ className, icon }: { className: string; icon: React.ReactNode }) {
  const [me, setMe] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const db = browserSupabase();
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      setMe(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const refreshCount = useCallback(async () => {
    const db = browserSupabase();
    if (!db) return;
    const { data, error } = await db.rpc("unread_message_count");
    if (!error && typeof data === "number") setUnread(data);
  }, []);

  useEffect(() => {
    if (!me) return;
    const db = browserSupabase();
    if (!db) return;

    const first = setTimeout(refreshCount, 0);
    const timer = setInterval(refreshCount, POLL_MS);
    const onRead = () => refreshCount();
    window.addEventListener(MESSAGES_READ_EVENT, onRead);

    const channel = db
      .channel(`message-alerts-${me}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        async (payload) => {
          const message = payload.new as { conversation_id: string; sender_id: string; body: string };
          if (message.sender_id === me) return;
          window.dispatchEvent(new CustomEvent(NEW_MESSAGE_EVENT, { detail: message.conversation_id }));
          refreshCount();

          // No pop-up for the conversation that is already open.
          const here = new URL(window.location.href);
          if (here.pathname === "/messages" && here.searchParams.get("c") === message.conversation_id) return;

          const { data } = await db.rpc("my_conversations");
          const conversation = (data as { id: string; other_name: string }[] | null)?.find(
            (c) => c.id === message.conversation_id,
          );
          setToast({
            conversationId: message.conversation_id,
            name: conversation?.other_name ?? "Someone",
            body: message.body,
          });
          if (hideTimer.current) clearTimeout(hideTimer.current);
          hideTimer.current = setTimeout(() => setToast(null), TOAST_MS);
        },
      )
      .subscribe();

    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener(MESSAGES_READ_EVENT, onRead);
      db.removeChannel(channel);
    };
  }, [me, refreshCount]);

  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);

  const label = unread > 99 ? "99+" : String(unread);

  return (
    <>
      <Link
        href="/messages"
        className={className}
        aria-label={unread > 0 ? `Messages, ${unread} unread` : undefined}
      >
        <span className="relative">
          {icon}
          {unread > 0 && (
            <span className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#e5372b] px-1 text-[10px] font-semibold leading-none text-[#fff] ring-2 ring-white">
              {label}
            </span>
          )}
        </span>
        <span className="hidden md:inline">Messages</span>
      </Link>
      {toast &&
        createPortal(
          <MessageToast toast={toast} onClose={() => setToast(null)} />,
          document.body,
        )}
    </>
  );
}

function MessageToast({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  return (
    <div
      role="status"
      className="fixed inset-x-3 top-20 z-50 sm:left-auto sm:right-4 sm:w-80"
    >
      <div className="flex items-start gap-3 rounded-2xl border border-line bg-white p-3 shadow-[0_8px_30px_rgba(0,0,0,0.18)] animate-[toast-in_.25s_ease-out]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black text-sm font-semibold text-white">
          {toast.name.charAt(0).toUpperCase()}
        </span>
        <Link
          href={`/messages?c=${toast.conversationId}`}
          onClick={onClose}
          className="min-w-0 flex-1"
        >
          <span className="block text-xs text-muted">New message</span>
          <span className="block truncate text-sm font-semibold text-ink">{toast.name}</span>
          <span className="block truncate text-sm text-body">{toast.body}</span>
        </Link>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink"
        >
          ×
        </button>
      </div>
    </div>
  );
}
