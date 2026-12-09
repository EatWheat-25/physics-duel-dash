import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { testSlotStorageKey } from '@/integrations/supabase/client';

/**
 * Two-player test page: the real app twice, side by side, in two frames named
 * "bn-test-A" and "bn-test-B". Each frame signs in under its own storage key (see
 * supabase/client.ts), so the two sides are two different guest accounts going through the
 * real matchmaking, game server and database. Guests made here are test accounts and are
 * only ever matched with each other.
 */

type Slot = 'A' | 'B';
const SLOTS: Slot[] = ['A', 'B'];

// The frames render at a real screen size and are scaled down to fit their half of the page,
// so the game uses its normal desktop (or phone) layout rather than a squashed one.
const SIZES = {
  desktop: { width: 1180, height: 880, label: 'Desktop' },
  phone: { width: 390, height: 844, label: 'Phone' },
} as const;
type SizeKey = keyof typeof SIZES;

function readAccount(slot: Slot): string | null {
  try {
    const raw = localStorage.getItem(testSlotStorageKey(slot));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const user = parsed?.user ?? parsed?.currentSession?.user;
    return user?.email ?? user?.id ?? null;
  } catch {
    return null;
  }
}

function TestFrame({
  slot,
  size,
  frameRef,
}: {
  slot: Slot;
  size: SizeKey;
  frameRef: (el: HTMLIFrameElement | null) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const { width, height } = SIZES[size];

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const fit = () => {
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (w > 0 && h > 0) setScale(Math.min(w / width, h / height));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [width, height]);

  return (
    <div ref={boxRef} className="relative flex-1 min-h-0 overflow-hidden rounded-lg bg-black">
      <div
        className="absolute left-1/2 top-0 origin-top"
        style={{ width, height, transform: `translateX(-50%) scale(${scale})` }}
      >
        <iframe
          ref={frameRef}
          name={`bn-test-${slot}`}
          title={`Player ${slot}`}
          src="/"
          className="h-full w-full border-0 bg-black"
          allow="autoplay"
        />
      </div>
    </div>
  );
}

export default function AdminTestMatch() {
  const navigate = useNavigate();
  const frames = useRef<Record<Slot, HTMLIFrameElement | null>>({ A: null, B: null });
  const [size, setSize] = useState<SizeKey>('desktop');
  const [accounts, setAccounts] = useState<Record<Slot, string | null>>({ A: null, B: null });
  const [paths, setPaths] = useState<Record<Slot, string>>({ A: '/', B: '/' });

  // Show which account and page each side is on.
  useEffect(() => {
    const tick = () => {
      setAccounts({ A: readAccount('A'), B: readAccount('B') });
      setPaths({
        A: safePath(frames.current.A),
        B: safePath(frames.current.B),
      });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const go = useCallback((slots: Slot[], path: string) => {
    for (const slot of slots) {
      const win = frames.current[slot]?.contentWindow;
      if (win) win.location.href = path;
    }
  }, []);

  const reload = useCallback((slots: Slot[]) => {
    for (const slot of slots) frames.current[slot]?.contentWindow?.location.reload();
  }, []);

  // Forget the side's account and send it to the sign-in page for a fresh guest.
  const newGuest = useCallback((slots: Slot[]) => {
    for (const slot of slots) {
      localStorage.removeItem(testSlotStorageKey(slot));
      const win = frames.current[slot]?.contentWindow;
      if (win) win.location.replace('/auth');
    }
  }, []);

  return (
    <div className="flex h-screen flex-col gap-3 bg-slate-950 p-3 text-white">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-lg font-bold">Two-player test</h1>
        <Button size="sm" onClick={() => go(SLOTS, '/matchmaking-new')}>Both: find match</Button>
        <Button size="sm" variant="secondary" onClick={() => go(SLOTS, '/')}>Both: home</Button>
        <Button size="sm" variant="secondary" onClick={() => reload(SLOTS)}>Reload both</Button>
        <Button size="sm" variant="secondary" onClick={() => newGuest(SLOTS)}>New guests</Button>
        <div className="ml-2 flex overflow-hidden rounded-md border border-white/20">
          {(Object.keys(SIZES) as SizeKey[]).map((key) => (
            <button
              key={key}
              onClick={() => setSize(key)}
              className={`px-3 py-1 text-sm ${size === key ? 'bg-white text-black' : 'text-white/70 hover:bg-white/10'}`}
            >
              {SIZES[key].label}
            </button>
          ))}
        </div>
        <Button size="sm" variant="ghost" className="ml-auto text-white/70" onClick={() => navigate('/admin/dashboard')}>
          Back to admin
        </Button>
      </header>
      <p className="text-xs text-white/50">
        Each side is the real game with its own guest account. Guests made here are test accounts: they are only
        matched with each other, never with real players. Pick the same subject and level on both sides.
      </p>

      <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-2">
        {SLOTS.map((slot) => (
          <section key={slot} className="flex min-h-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">Player {slot}</span>
              <span className="truncate text-white/60">{accounts[slot] ?? 'Not signed in'}</span>
              <span className="truncate font-mono text-xs text-white/40">{paths[slot]}</span>
              <span className="ml-auto flex gap-1">
                <Button size="sm" variant="ghost" className="h-7 px-2 text-white/70" onClick={() => go([slot], '/')}>Home</Button>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-white/70" onClick={() => reload([slot])}>Reload</Button>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-white/70" onClick={() => newGuest([slot])}>New guest</Button>
              </span>
            </div>
            <TestFrame
              slot={slot}
              size={size}
              frameRef={(el) => {
                frames.current[slot] = el;
              }}
            />
          </section>
        ))}
      </main>
    </div>
  );
}

function safePath(frame: HTMLIFrameElement | null): string {
  try {
    const loc = frame?.contentWindow?.location;
    return loc ? `${loc.pathname}${loc.search}` : '';
  } catch {
    return '';
  }
}
