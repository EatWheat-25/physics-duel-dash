import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import ws from "ws";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;

/**
 * Client for visitors who are not signed in. The database's access rules
 * limit it to open-tier chemicals, so anything read through it is safe to
 * cache and show publicly. Returns null until the keys are set in .env.local.
 */
export function publicSupabase() {
  if (!url || !key) return null;
  client ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Node 20 has no built-in WebSocket, which the library requires at start-up.
    ...(typeof WebSocket === "undefined"
      ? { realtime: { transport: ws as unknown as typeof WebSocket } }
      : {}),
  });
  return client;
}
