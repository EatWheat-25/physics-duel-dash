// src/integrations/supabase/client.ts

import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

function readSupabaseUrl(): string {
  return String(
    import.meta.env.VITE_SUPABASE_URL ||
      import.meta.env.VITE_PUBLIC_SUPABASE_URL ||
      ''
  ).trim();
}

function readSupabaseAnonKey(): string {
  return String(
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
      import.meta.env.VITE_PUBLIC_SUPABASE_ANON_KEY ||
      ''
  ).trim();
}

export const SUPABASE_URL = readSupabaseUrl();
export const SUPABASE_ANON_KEY = readSupabaseAnonKey();

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    '[Supabase] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env and set both from Dashboard → Project Settings → API. A baked-in default URL was removed because that host no longer resolves (NXDOMAIN).'
  );
}

// The admin two-player test page (/admin/test-match) runs the real app in two frames named
// "bn-test-A" and "bn-test-B". Each frame keeps its sign-in under its own storage key, so
// the two sides are two different accounts on one page. Everywhere else this is null.
export const TEST_SLOT: 'A' | 'B' | null = (() => {
  try {
    const m = /^bn-test-([AB])$/.exec(window.name || '');
    return m ? (m[1] as 'A' | 'B') : null;
  } catch {
    return null;
  }
})();
export const testSlotStorageKey = (slot: 'A' | 'B') => `bn-test-auth-${slot}`;

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
    ...(TEST_SLOT ? { storageKey: testSlotStorageKey(TEST_SLOT) } : {}),
  }
});
