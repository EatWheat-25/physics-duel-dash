"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabase } from "@/lib/supabase-browser";
import { Notice, primaryButtonClass } from "./form";
import { MESSAGES_READ_EVENT, NEW_MESSAGE_EVENT } from "./message-alerts";
import { OfferCard, type Offer } from "./offer-card";
import { ReportButton } from "./report-button";

type Conversation = {
  id: string;
  name: string;
  role: string;
  companySlug: string | null;
  lastMessageAt: string;
  lastBody: string | null;
  unread: number;
};

type Message = {
  id: number;
  mine: boolean;
  body: string;
  kind: "message" | "sample_request" | "quote_request" | "offer";
  createdAt: string;
  listing: { title: string; slug: string } | null;
  demandId: string | null;
  offer: Offer | null;
};

type ListingContext = { id: string; title: string; slug: string };

/** Whether a chat is blocked, and by whom. "none" before the migration runs. */
type Block = "none" | "by-me" | "by-them";

async function loadBlock(db: SupabaseClient, me: string, conversationId: string): Promise<Block> {
  const { data, error } = await db
    .from("conversation_blocks")
    .select("blocker_id")
    .eq("conversation_id", conversationId);
  if (error || !data || data.length === 0) return "none";
  return data.some((row) => row.blocker_id === me) ? "by-me" : "by-them";
}

const REFRESH_MS = 8000;

async function loadConversations(db: SupabaseClient, me: string): Promise<Conversation[]> {
  // Names, last message and unread counts come from the database in one go.
  const listed = await db.rpc("my_conversations");
  if (!listed.error) {
    return (
      listed.data as {
        id: string;
        other_name: string;
        other_role: string;
        other_slug: string | null;
        last_message_at: string;
        last_body: string | null;
        unread: number;
      }[]
    ).map((row) => ({
      id: row.id,
      name: row.other_name,
      role: row.other_role,
      companySlug: row.other_slug,
      lastMessageAt: row.last_message_at,
      lastBody: row.last_body,
      unread: row.unread,
    }));
  }
  return loadConversationsBasic(db, me);
}

// Before migration 0013 has run: company names only, no unread counts.
async function loadConversationsBasic(db: SupabaseClient, me: string): Promise<Conversation[]> {
  const { data, error } = await db
    .from("conversations")
    .select("id, buyer_id, last_message_at, company:companies(name, slug, owner_id)")
    .order("last_message_at", { ascending: false });
  if (error) throw new Error(error.message);

  const rows = data as unknown as {
    id: string;
    buyer_id: string;
    last_message_at: string;
    company: { name: string; slug: string; owner_id: string | null } | null;
  }[];

  // Where I am the seller, show the buyer's company name if they have one.
  const buyerIds = rows.filter((r) => r.company?.owner_id === me).map((r) => r.buyer_id);
  const buyerCompanies = new Map<string, { name: string; slug: string }>();
  if (buyerIds.length > 0) {
    const found = await db
      .from("companies")
      .select("name, slug, owner_id")
      .in("owner_id", buyerIds);
    for (const c of found.data ?? []) buyerCompanies.set(c.owner_id, c);
  }

  return rows.map((row) => {
    const iAmSeller = row.company?.owner_id === me;
    const buyer = buyerCompanies.get(row.buyer_id);
    return {
      id: row.id,
      name: iAmSeller ? (buyer?.name ?? "Buyer without a company profile") : (row.company?.name ?? "Company"),
      role: iAmSeller ? "Buyer" : "Seller",
      companySlug: iAmSeller ? (buyer?.slug ?? null) : (row.company?.slug ?? null),
      lastMessageAt: row.last_message_at,
      lastBody: null,
      unread: 0,
    };
  });
}

const MESSAGE_COLUMNS = "id, sender_id, body, kind, created_at, listing:listings(title, slug)";

async function loadMessages(db: SupabaseClient, me: string, conversationId: string): Promise<Message[]> {
  const query = (columns: string) =>
    db.from("messages").select(columns).eq("conversation_id", conversationId).order("created_at");
  let { data, error } = await query(`${MESSAGE_COLUMNS}, demand_id, offer`);
  // Before the demands migration has run there are no offers to load.
  if (error) ({ data, error } = await query(MESSAGE_COLUMNS));
  if (error) throw new Error(error.message);
  return (
    data as unknown as {
      id: number;
      sender_id: string;
      body: string;
      kind: Message["kind"];
      created_at: string;
      listing: { title: string; slug: string } | null;
      demand_id?: string | null;
      offer?: Offer | null;
    }[]
  ).map((row) => ({
    id: row.id,
    mine: row.sender_id === me,
    body: row.body,
    kind: row.kind,
    createdAt: row.created_at,
    listing: row.listing,
    demandId: row.demand_id ?? null,
    offer: row.offer ?? null,
  }));
}

function timeLabel(iso: string) {
  const date = new Date(iso);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function MessagesApp() {
  const router = useRouter();
  const params = useSearchParams();
  const activeId = params.get("c");
  const listingParam = params.get("listing");
  const kindParam = params.get("kind") === "sample_request" ? "sample_request" : "message";

  const [me, setMe] = useState<string | null | undefined>(undefined);
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [context, setContext] = useState<ListingContext | null>(null);
  const [block, setBlock] = useState<Block>("none");
  const [blockBusy, setBlockBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const threadEnd = useRef<HTMLDivElement>(null);

  // Who is signed in.
  useEffect(() => {
    const db = browserSupabase();
    if (!db) {
      Promise.resolve().then(() => setMe(null));
      return;
    }
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      setMe(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    const db = browserSupabase();
    if (!db || !me) return;
    try {
      const [nextConversations, nextMessages, nextBlock] = await Promise.all([
        loadConversations(db, me),
        activeId ? loadMessages(db, me, activeId) : Promise.resolve(null),
        activeId ? loadBlock(db, me, activeId) : Promise.resolve<Block>("none"),
      ]);
      setConversations(nextConversations);
      setMessages(nextMessages);
      setBlock(nextBlock);
    } catch (failure) {
      setError(`We could not load your messages. ${(failure as Error).message}`);
    }
  }, [me, activeId]);

  // Load now, then keep checking for new messages while the page is open.
  useEffect(() => {
    if (!me) return;
    const first = setTimeout(refresh, 0);
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [me, refresh]);

  // A new message pushed live: refresh straight away.
  useEffect(() => {
    if (!me) return;
    const onNew = () => refresh();
    window.addEventListener(NEW_MESSAGE_EVENT, onNew);
    return () => window.removeEventListener(NEW_MESSAGE_EVENT, onNew);
  }, [me, refresh]);

  // Reading a conversation marks it read, which clears the red count.
  const unreadHere = conversations?.find((c) => c.id === activeId)?.unread ?? 0;
  const messagesLoaded = messages !== null;
  useEffect(() => {
    const db = browserSupabase();
    if (!db || !me || !activeId || !messagesLoaded || unreadHere === 0) return;
    db.rpc("mark_conversation_read", { target: activeId }).then(({ error: failure }) => {
      if (failure) return;
      setConversations((list) =>
        list?.map((c) => (c.id === activeId ? { ...c, unread: 0 } : c)) ?? list,
      );
      window.dispatchEvent(new Event(MESSAGES_READ_EVENT));
    });
  }, [me, activeId, messagesLoaded, unreadHere]);

  // The listing the visitor came from, attached to their next message.
  useEffect(() => {
    const db = browserSupabase();
    if (!db || !me || !listingParam) {
      Promise.resolve().then(() => setContext(null));
      return;
    }
    let cancelled = false;
    db.from("listings")
      .select("id, title, slug")
      .eq("id", listingParam)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data) return;
        setContext(data);
        if (kindParam === "sample_request") {
          setDraft(
            (current) =>
              current ||
              `I would like to request a sample of ${data.title}. Please share availability, quantity and any cost.`,
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [me, listingParam, kindParam]);

  const messageCount = messages?.length ?? 0;
  useEffect(() => {
    threadEnd.current?.scrollIntoView({ block: "end" });
  }, [messageCount, activeId]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const db = browserSupabase();
    const body = draft.trim();
    if (!db || !me || !activeId || !body) return;

    setSending(true);
    setError("");
    const { error: failure } = await db.from("messages").insert({
      conversation_id: activeId,
      sender_id: me,
      body,
      listing_id: context?.id ?? null,
      kind: context ? kindParam : "message",
    });
    if (failure) {
      setError(`Your message was not sent. ${failure.message}`);
      setSending(false);
      return;
    }
    setDraft("");
    setSending(false);
    // The listing has now been mentioned; drop it from the address.
    if (context) router.replace(`/messages?c=${activeId}`);
    await refresh();
  }

  async function toggleBlock() {
    const db = browserSupabase();
    if (!db || !me || !activeId) return;
    if (
      block !== "by-me" &&
      !window.confirm(
        "Block this chat? Neither of you will be able to send messages here until you unblock it. They are not told.",
      )
    )
      return;
    setBlockBusy(true);
    setError("");
    const { error: failure } =
      block === "by-me"
        ? await db.from("conversation_blocks").delete().eq("conversation_id", activeId).eq("blocker_id", me)
        : await db.from("conversation_blocks").insert({ conversation_id: activeId, blocker_id: me });
    setBlockBusy(false);
    if (failure) {
      setError(`That did not work. ${failure.message}`);
      return;
    }
    await refresh();
  }

  if (me === undefined) {
    return <p className="text-sm text-muted">Loading your messages…</p>;
  }
  if (me === null) {
    return (
      <div className="rounded-xl border border-line bg-white shadow-card p-8 text-center">
        <p className="text-body">Sign in to see your messages.</p>
        <Link href="/sign-in" className={`mt-4 ${primaryButtonClass}`}>
          Sign in
        </Link>
      </div>
    );
  }

  const active = conversations?.find((c) => c.id === activeId) ?? null;

  return (
    <div className="grid overflow-hidden rounded-xl border border-line bg-white shadow-card lg:h-[min(78vh,760px)] lg:min-h-[460px] lg:grid-cols-[300px_1fr] lg:grid-rows-[minmax(0,1fr)]">
      {/* Inbox */}
      <div
        className={`min-h-0 flex-col border-line lg:flex lg:border-r ${activeId ? "hidden" : "flex"}`}
      >
        <p className="border-b border-line px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted">
          Conversations
        </p>
        {conversations === null ? (
          <p className="p-4 text-sm text-muted">Loading…</p>
        ) : conversations.length === 0 ? (
          <div className="p-6 text-center text-sm text-body">
            <p>No conversations yet.</p>
            <p className="mt-1 text-muted">
              Open a product and choose Contact seller to start one.
            </p>
            <Link href="/search" className="mt-4 inline-block font-medium text-brand hover:underline">
              Browse chemicals
            </Link>
          </div>
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <Link
                  href={`/messages?c=${conversation.id}`}
                  aria-current={conversation.id === activeId ? "true" : undefined}
                  className={`flex items-center gap-3 border-b border-line px-4 py-3 ${
                    conversation.id === activeId ? "bg-brand-tint" : "hover:bg-surface"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface font-semibold text-ink"
                  >
                    {conversation.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span
                        className={`min-w-0 flex-1 truncate text-sm text-ink ${
                          conversation.unread > 0 ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {conversation.name}
                      </span>
                      <span className="shrink-0 text-xs text-muted">
                        {timeLabel(conversation.lastMessageAt)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span
                        className={`min-w-0 flex-1 truncate text-xs ${
                          conversation.unread > 0 ? "font-medium text-ink" : "text-muted"
                        }`}
                      >
                        {conversation.lastBody ?? conversation.role}
                      </span>
                      {conversation.unread > 0 && (
                        <span className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-[#e5372b] px-1 text-[10px] font-semibold text-[#fff]">
                          {conversation.unread > 99 ? "99+" : conversation.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Thread */}
      <div className={`min-h-0 min-w-0 flex-col lg:flex ${activeId ? "flex" : "hidden"}`}>
        {!activeId ? (
          <p className="m-auto p-8 text-sm text-muted">Choose a conversation to read it.</p>
        ) : (
          <>
            <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
              <Link
                href="/messages"
                className="text-sm font-medium text-brand hover:underline lg:hidden"
              >
                Back
              </Link>
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">
                  {active?.name ?? "Conversation"}
                  {active && <span className="ml-2 text-xs font-normal text-muted">{active.role}</span>}
                </p>
                {active?.companySlug && (
                  <Link
                    href={`/company/${active.companySlug}`}
                    className="text-xs text-muted hover:text-brand"
                  >
                    View company profile
                  </Link>
                )}
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-4">
                <ReportButton target="conversation" targetId={activeId} />
                <button
                  type="button"
                  onClick={toggleBlock}
                  disabled={blockBusy || block === "by-them"}
                  className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-danger disabled:opacity-50"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M5.6 5.6l12.8 12.8" />
                  </svg>
                  {block === "by-me" ? "Unblock" : "Block"}
                </button>
              </div>
            </div>

            <div className="min-h-64 flex-1 space-y-3 overflow-y-auto bg-surface px-4 py-4 lg:min-h-0">
              {messages === null ? (
                <p className="text-sm text-muted">Loading…</p>
              ) : messages.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">
                  No messages yet. Write the first one below.
                </p>
              ) : (
                messages.map((message) =>
                  message.kind === "offer" && message.offer ? (
                    <div
                      key={message.id}
                      className={`flex ${message.mine ? "justify-end" : "justify-start"}`}
                    >
                      <OfferCard
                        offer={message.offer}
                        note={message.body}
                        demandId={message.demandId}
                        mine={message.mine}
                        time={timeLabel(message.createdAt)}
                      />
                    </div>
                  ) : (
                  <div
                    key={message.id}
                    className={`flex ${message.mine ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm sm:max-w-[70%] ${
                        message.mine
                          ? "bg-brand text-white"
                          : "border border-line bg-white text-ink"
                      }`}
                    >
                      {(message.listing || message.kind !== "message") && (
                        <p
                          className={`mb-1.5 text-xs ${message.mine ? "text-white/75" : "text-muted"}`}
                        >
                          {message.kind === "sample_request" && "Sample request"}
                          {message.kind === "sample_request" && message.listing && " · "}
                          {message.listing && (
                            <Link href={`/listing/${message.listing.slug}`} className="underline">
                              {message.listing.title}
                            </Link>
                          )}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words">{message.body}</p>
                      <p
                        className={`mt-1 text-right text-[11px] ${message.mine ? "text-white/70" : "text-muted"}`}
                      >
                        {timeLabel(message.createdAt)}
                      </p>
                    </div>
                  </div>
                  ),
                )
              )}
              <div ref={threadEnd} />
            </div>

            {block !== "none" ? (
              <div className="shrink-0 border-t border-line bg-white px-4 py-3.5 text-center text-sm text-muted">
                {block === "by-me" ? (
                  <>
                    You blocked this chat.{" "}
                    <button type="button" onClick={toggleBlock} disabled={blockBusy} className="font-medium text-brand hover:underline">
                      Unblock
                    </button>{" "}
                    to send messages again.
                  </>
                ) : (
                  "You can no longer send messages in this chat."
                )}
                {error && (
                  <div className="mt-2 text-left">
                    <Notice tone="error">{error}</Notice>
                  </div>
                )}
              </div>
            ) : (
            <form onSubmit={send} className="shrink-0 border-t border-line bg-white px-3 pb-3 pt-2.5">
              {context && (
                <p className="mb-2 inline-flex max-w-full items-center gap-2 rounded-full bg-surface py-1 pl-3 pr-1 text-xs text-body">
                  <span className="min-w-0 truncate">
                    {kindParam === "sample_request" ? "Sample request for " : "About "}
                    <strong className="font-medium text-ink">{context.title}</strong>
                  </span>
                  <Link
                    href={`/messages?c=${activeId}`}
                    aria-label="Remove product from message"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-hover hover:text-ink"
                  >
                    ×
                  </Link>
                </p>
              )}
              <div className="flex items-end gap-2 rounded-3xl border border-line-strong bg-white py-1.5 pl-4 pr-1.5 transition-colors focus-within:border-muted">
                <label htmlFor="message" className="sr-only">
                  Message
                </label>
                <textarea
                  id="message"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    // Enter sends on a computer; Shift+Enter (and Enter on a
                    // phone keyboard) starts a new line.
                    if (
                      event.key === "Enter" &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing &&
                      window.matchMedia("(pointer: fine)").matches
                    ) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  rows={Math.min(6, Math.max(1, draft.split("\n").length))}
                  maxLength={4000}
                  placeholder="Write a message"
                  className="max-h-40 min-w-0 flex-1 resize-none bg-transparent py-2 text-[15px] leading-6 text-ink outline-none placeholder:text-muted focus:outline-none focus-visible:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  aria-label="Send"
                  className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black text-white hover:bg-brand-dark disabled:opacity-30"
                >
                  {sending ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 19V5M5 12l7-7 7 7" />
                    </svg>
                  )}
                </button>
              </div>
              {error && (
                <div className="mt-2">
                  <Notice tone="error">{error}</Notice>
                </div>
              )}
            </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
