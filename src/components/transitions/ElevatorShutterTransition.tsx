import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useAnimation, useReducedMotion } from 'framer-motion';
import { LobbyPlayerCard } from '@/components/lobby/LobbyPlayerCard';
import { getRankByPoints } from '@/types/ranking';
import { PREMIUM_EASE } from '@/lib/motion';
import {
  playDoorsClosing,
  playDoorsImpact,
  playDoorsLatch,
  playDoorsOpening,
  playVersusSting,
} from '@/utils/doorSounds';

export type MatchDoorPlayer = {
  displayName: string;
  rankPoints: number | null;
  level: number;
  initial: string;
  isPlaceholder?: boolean;
};

export type MatchDoorPlayers = {
  left: MatchDoorPlayer;
  right: MatchDoorPlayer;
};

type StartMatchOptions = {
  message?: string;
  /**
   * When waitForReady is false: how long to keep doors closed after onClosed (fixed delay).
   * When waitForReady is true: a timeout fallback (doors open when ready is signaled or when this elapses).
   */
  loadingMs?: number;
  onClosed?: () => void;
  /**
   * If true, keep doors closed until someone calls signalReady() (or loadingMs timeout elapses).
   * This is used to ensure the first question is fully rendered before revealing the battle screen.
   */
  waitForReady?: boolean;
  players?: MatchDoorPlayers | null;
};

type ElevatorShutterContextValue = {
  startMatch: (options?: StartMatchOptions) => Promise<void>;
  signalReady: () => void;
  setMatchPlayers: (players: MatchDoorPlayers | null) => void;
  isRunning: boolean;
};

const ElevatorShutterContext = createContext<ElevatorShutterContextValue | null>(null);

// Dark team doors (left blue, right red)
const DOOR_BLUE = '#22356F';
const DOOR_BLUE_DARK = '#121B3C';
const DOOR_RED = '#6F1F2D';
const DOOR_RED_DARK = '#3A0F17';

// Heavy door driven by a motor: a short wind-up, then still travelling fast when the edges meet.
const CLOSE_EASE: [number, number, number, number] = [0.55, 0, 0.85, 0.45];
const CLOSE_SECONDS = 0.46;
// Motorised open: eases in as the motor takes up the weight, glides, then settles.
const OPEN_EASE: [number, number, number, number] = [0.5, 0, 0.15, 1];
const OPEN_SECONDS = 0.75;
const OPEN_RELEASE_SECONDS = 0.09;

// Sparks thrown from the seam on impact: [x px, y px, size px] per particle.
const SPARKS: Array<[number, number, number]> = [
  [-46, -70, 3], [38, -84, 2], [-22, -112, 2], [58, -40, 3], [-64, -28, 2],
  [-40, 72, 3], [30, 92, 2], [62, 54, 2], [-14, 118, 2], [12, -136, 2],
];

// Brushed-metal finish + two horizontal panel grooves, layered over each door's colour.
const METAL_TEXTURE = [
  'repeating-linear-gradient(90deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 3px)',
  'linear-gradient(180deg, transparent calc(33% - 1px), rgba(0,0,0,0.35) calc(33% - 1px), rgba(0,0,0,0.35) 33%, rgba(255,255,255,0.06) 33%, rgba(255,255,255,0.06) calc(33% + 1px), transparent calc(33% + 1px))',
  'linear-gradient(180deg, transparent calc(67% - 1px), rgba(0,0,0,0.35) calc(67% - 1px), rgba(0,0,0,0.35) 67%, rgba(255,255,255,0.06) 67%, rgba(255,255,255,0.06) calc(67% + 1px), transparent calc(67% + 1px))',
].join(', ');

/** Bevelled metal edge with a rubber seal, on the side of the door that meets the other one. */
function DoorEdge({ side }: { side: 'left' | 'right' }) {
  const toward = side === 'right' ? '90deg' : '270deg';
  return (
    <div
      className="absolute inset-y-0 w-[14px] pointer-events-none z-20"
      style={{
        [side]: 0,
        background: `linear-gradient(${toward}, rgba(255,255,255,0.10) 0px, rgba(255,255,255,0.22) 2px, rgba(0,0,0,0.15) 6px, rgba(0,0,0,0.35) 10px, #07070a 10px, #111116 14px)`,
      }}
    />
  );
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));

// Browsers pause animation frames in background tabs, so an awaited framer-motion animation
// never finishes there. Every awaited step is capped with a timer (timers still run, just
// throttled), so the transition - and the navigation to the match - can't stall.
const bounded = (p: Promise<unknown>, ms = 1500) => Promise.race([p, sleep(ms)]);

export function ElevatorShutterProvider({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState('MATCH FOUND');
  const [isRunning, setIsRunning] = useState(false);
  const [matchPlayers, setMatchPlayersState] = useState<MatchDoorPlayers | null>(null);

  const leftControls = useAnimation();
  const rightControls = useAnimation();
  const textControls = useAnimation();
  const shakeControls = useAnimation();
  const flashControls = useAnimation();
  const sparkControls = useAnimation();
  const backdropControls = useAnimation();
  const sheenControls = useAnimation();
  const cardLeftControls = useAnimation();
  const cardRightControls = useAnimation();
  const vsControls = useAnimation();
  const overlayControls = useAnimation();
  const prefersReducedMotion = useReducedMotion();

  const runningRef = useRef(false);
  const readyResolveRef = useRef<(() => void) | null>(null);
  const readyTokenRef = useRef<number>(0);
  const noiseLeftId = useMemo(() => `shutterNoiseLeft-${Math.random().toString(36).slice(2, 9)}`, []);
  const noiseRightId = useMemo(() => `shutterNoiseRight-${Math.random().toString(36).slice(2, 9)}`, []);

  const setMatchPlayers = useCallback((players: MatchDoorPlayers | null) => {
    setMatchPlayersState(players);
  }, []);

  const signalReady = useCallback(() => {
    const resolve = readyResolveRef.current;
    if (!resolve) return;
    readyResolveRef.current = null;
    resolve();
  }, []);

  const startMatch = useCallback(
    async ({
      message = 'MATCH FOUND',
      loadingMs = 2000,
      onClosed,
      waitForReady = false,
      players = null,
    }: StartMatchOptions = {}) => {
      if (runningRef.current) return;
      runningRef.current = true;
      setIsRunning(true);

      // Create a fresh "ready" signal for this run (used when waitForReady=true).
      readyTokenRef.current += 1;
      const token = readyTokenRef.current;
      const readyPromise =
        waitForReady
          ? new Promise<void>((resolve) => {
              readyResolveRef.current = () => {
                // Ignore stale resolves from older runs.
                if (readyTokenRef.current !== token) return;
                resolve();
              };
            })
          : null;

      setMessage(message);
      setMatchPlayers(players);
      setActive(true);

      // Navigate behind the shutter exactly once: normally when the doors are shut, but
      // immediately if this tab is (or becomes) hidden, and in any case after a fallback delay.
      let closedCalled = false;
      const callClosed = () => {
        if (closedCalled) return;
        closedCalled = true;
        onClosed?.();
      };
      const onVisibility = () => {
        if (document.hidden) callClosed();
      };
      document.addEventListener('visibilitychange', onVisibility);
      const closedFallback = window.setTimeout(callClosed, (CLOSE_SECONDS + 1.5) * 1000);
      if (document.hidden) callClosed();

      // Hold closed:
      // - If waitForReady: open as soon as signalReady() is called, with a timeout fallback (loadingMs).
      // - Otherwise: fixed delay (loadingMs).
      const holdClosed = async () => {
        if (waitForReady && readyPromise) {
          await Promise.race([readyPromise, sleep(loadingMs)]);
        } else {
          await sleep(loadingMs);
        }
        // Clear any lingering resolver before opening (prevents accidental future resolves).
        if (readyResolveRef.current) readyResolveRef.current = null;
      };

      const finish = () => {
        document.removeEventListener('visibilitychange', onVisibility);
        window.clearTimeout(closedFallback);
        callClosed();
        setActive(false);
        setMatchPlayers(null);
        setIsRunning(false);
        runningRef.current = false;
      };

      // Reduced motion: simple fade to closed doors and back — no slam, shake, or flash.
      if (prefersReducedMotion) {
        leftControls.set({ x: '0%' });
        rightControls.set({ x: '0%' });
        cardLeftControls.set({ opacity: 1, x: 0 });
        cardRightControls.set({ opacity: 1, x: 0 });
        flashControls.set({ opacity: 0 });
        sparkControls.set({ opacity: 0 });
        backdropControls.set({ opacity: 0.6 });
        shakeControls.set({ x: 0, y: 0, scale: 1 });
        overlayControls.set({ opacity: 0 });

        await bounded(overlayControls.start({ opacity: 1, transition: { duration: 0.3, ease: 'easeOut' } }));
        playDoorsLatch(0);
        // Mounted after the fade; reveal content without motion.
        await bounded(Promise.all([
          vsControls.start({ opacity: 1, scale: 1, transition: { duration: 0.2 } }),
          textControls.start({
            opacity: 1,
            scale: 1,
            filter: 'blur(0px)',
            transition: { duration: 0.2 },
          }),
        ]));

        callClosed();
        await holdClosed();

        await bounded(overlayControls.start({ opacity: 0, transition: { duration: 0.3, ease: 'easeIn' } }));
        overlayControls.set({ opacity: 1 });
        backdropControls.set({ opacity: 0 });
        leftControls.set({ x: '-100%' });
        rightControls.set({ x: '100%' });
        finish();
        return;
      }

      // Ensure consistent initial positions
      overlayControls.set({ opacity: 1 });
      leftControls.set({ x: '-100%' });
      rightControls.set({ x: '100%' });
      cardLeftControls.set({ opacity: 0, x: -180 });
      cardRightControls.set({ opacity: 0, x: 180 });
      flashControls.set({ opacity: 0 });
      sparkControls.set({ opacity: 0, x: 0, y: 0, scale: 1 });
      backdropControls.set({ opacity: 0 });
      shakeControls.set({ x: 0, y: 0, scale: 1 });
      sheenControls.set({ x: '-25vw' });

      // 1. Close: motor-driven doors slide in; the room darkens as they cut off the light.
      playDoorsClosing(CLOSE_SECONDS);
      await bounded(Promise.all([
        backdropControls.start({ opacity: 0.6, transition: { duration: CLOSE_SECONDS, ease: 'easeIn' } }),
        leftControls.start({ x: '0%', transition: { duration: CLOSE_SECONDS, ease: CLOSE_EASE } }),
        rightControls.start({ x: '0%', transition: { duration: CLOSE_SECONDS, ease: CLOSE_EASE } }),
      ]));

      // 2. Impact: doors bounce back a little and settle, the frame jolts once, a few sparks fly.
      playDoorsImpact();
      playDoorsLatch();
      const settle = { duration: 0.34, times: [0, 0.28, 0.62, 1], ease: 'easeOut' as const };
      const impact = Promise.all([
        leftControls.start({ x: ['0%', '-0.9%', '0.15%', '0%'], transition: settle }),
        rightControls.start({ x: ['0%', '0.9%', '-0.15%', '0%'], transition: settle }),
        shakeControls.start({
          x: [0, -5, 4, -2, 1, 0],
          y: [0, 3, -2, 1, 0, 0],
          scale: [1, 1.012, 1, 1, 1, 1],
          transition: { duration: 0.36, ease: 'easeOut' },
        }),
        flashControls.start({
          opacity: [0, 0.9, 0],
          transition: { duration: 0.22, times: [0, 0.12, 1], ease: 'easeOut' },
        }),
        sparkControls.start((i: number) => {
          const [dx, dy] = SPARKS[i];
          return {
            x: [0, dx * 0.7, dx],
            y: [0, dy * 0.7, dy + 40],
            opacity: [0, 1, 0],
            scale: [1, 1, 0.4],
            transition: { duration: 0.55, times: [0, 0.35, 1], ease: 'easeOut' },
          };
        }),
      ]);

      // 3. Reveal: staggered cards, VS stamp, message punch-in (overlaps the impact tail).
      const cardSpring = { type: 'spring' as const, stiffness: 240, damping: 19, mass: 0.9 };
      const reveal = (async () => {
        await sleep(160);
        playVersusSting();
        await bounded(Promise.all([
          cardLeftControls.start({ opacity: 1, x: 0, transition: cardSpring }),
          (async () => {
            await sleep(120);
            await bounded(cardRightControls.start({ opacity: 1, x: 0, transition: cardSpring }));
          })(),
          vsControls.start({
            opacity: 1,
            scale: 1,
            transition: { type: 'spring', stiffness: 320, damping: 15, delay: 0.18 },
          }),
          textControls.start({
            opacity: 1,
            scale: 1,
            filter: 'blur(0px)',
            transition: { duration: 0.45, ease: PREMIUM_EASE, delay: 0.1 },
          }),
        ]));
      })();

      await bounded(Promise.all([impact, reveal]), 2500);

      // 4. Sheen pass across the closed doors (fire and forget during the hold).
      sheenControls.start({
        x: ['-25vw', '125vw'],
        transition: { duration: 0.9, ease: 'easeInOut', delay: 0.15 },
      });

      // Navigate behind the shutter while fully closed
      callClosed();
      await holdClosed();

      // Hide content before opening
      await bounded(Promise.all([
        textControls.start({ opacity: 0, transition: { duration: 0.15, ease: 'easeIn' } }),
        vsControls.start({ opacity: 0, transition: { duration: 0.15, ease: 'easeIn' } }),
      ]));

      // 5. Open: bolts release with a small jolt, a beat, then the motor slides the doors apart.
      playDoorsOpening(OPEN_RELEASE_SECONDS + 0.06, OPEN_SECONDS);
      await bounded(Promise.all([
        leftControls.start({ x: '-0.5%', transition: { duration: OPEN_RELEASE_SECONDS, ease: 'easeOut' } }),
        rightControls.start({ x: '0.5%', transition: { duration: OPEN_RELEASE_SECONDS, ease: 'easeOut' } }),
        shakeControls.start({ y: [0, 1.5, 0], transition: { duration: OPEN_RELEASE_SECONDS * 2 } }),
      ]));
      await sleep(60);
      await bounded(Promise.all([
        backdropControls.start({ opacity: 0, transition: { duration: OPEN_SECONDS, ease: 'easeOut' } }),
        leftControls.start({ x: '-100%', transition: { duration: OPEN_SECONDS, ease: OPEN_EASE } }),
        rightControls.start({ x: '100%', transition: { duration: OPEN_SECONDS, ease: OPEN_EASE } }),
      ]));

      finish();
    },
    [
      leftControls,
      rightControls,
      textControls,
      shakeControls,
      flashControls,
      sparkControls,
      backdropControls,
      sheenControls,
      cardLeftControls,
      cardRightControls,
      vsControls,
      overlayControls,
      prefersReducedMotion,
      setMatchPlayers,
    ]
  );

  const value = useMemo(
    () => ({ startMatch, signalReady, setMatchPlayers, isRunning }),
    [startMatch, signalReady, setMatchPlayers, isRunning]
  );

  // Dev-only: preview the transition from the console without a real match.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__previewMatchTransition = (loadingMs = 2500) =>
      startMatch({ loadingMs });
    return () => {
      delete (window as unknown as Record<string, unknown>).__previewMatchTransition;
    };
  }, [startMatch]);

  const leftPlayer = matchPlayers?.left ?? {
    displayName: 'YOU',
    rankPoints: null,
    level: 1,
    initial: 'Y',
    isPlaceholder: true,
  };
  const rightPlayer = matchPlayers?.right ?? {
    displayName: 'OPPONENT',
    rankPoints: null,
    level: 1,
    initial: 'O',
    isPlaceholder: true,
  };
  const leftRank = getRankByPoints(leftPlayer.rankPoints ?? 0);
  const rightRank = getRankByPoints(rightPlayer.rankPoints ?? 0);

  return (
    <ElevatorShutterContext.Provider value={value}>
      {children}

      {/* Overlay */}
      <motion.div
        className="fixed inset-0"
        initial={{ opacity: 1 }}
        animate={overlayControls}
        style={{
          zIndex: 10000,
          pointerEvents: active ? 'auto' : 'none',
        }}
        aria-hidden={!active}
      >
        {/* Room darkens while the doors are shut */}
        <motion.div
          className="absolute inset-0 bg-black pointer-events-none"
          initial={{ opacity: 0 }}
          animate={backdropControls}
          aria-hidden="true"
        />
        {/* Shake wrapper: everything inside shudders on door impact */}
        <motion.div className="absolute inset-0" animate={shakeControls}>
        {/* Left door */}
        <motion.div
          className="absolute left-0 top-0 h-full w-1/2 overflow-hidden"
          initial={{ x: '-100%' }}
          animate={leftControls}
          style={{
            background: `${METAL_TEXTURE}, linear-gradient(180deg, ${DOOR_BLUE} 0%, ${DOOR_BLUE_DARK} 100%)`,
            boxShadow:
              'inset 0 0 0 1px rgba(0,0,0,0.06), inset -18px 0 28px rgba(0,0,0,0.18), 12px 0 40px rgba(0,0,0,0.55)',
            willChange: 'transform',
          }}
        >
          <DoorEdge side="right" />
          <motion.div
            className="absolute inset-0 flex items-center justify-center z-10"
            initial={{ opacity: 0, x: -180 }}
            animate={cardLeftControls}
          >
            <LobbyPlayerCard
              rank={leftRank}
              level={leftPlayer.level}
              points={leftPlayer.rankPoints}
              username={leftPlayer.displayName}
              initial={leftPlayer.initial}
              showPoints={false}
              isInteractive={false}
              isPlaceholder={leftPlayer.isPlaceholder}
            />
          </motion.div>
          {/* Matte grain texture */}
          <svg className="absolute inset-0 w-full h-full opacity-[0.08] pointer-events-none z-0">
            <filter id={noiseLeftId}>
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
              <feColorMatrix type="saturate" values="0" />
            </filter>
            <rect width="100%" height="100%" filter={`url(#${noiseLeftId})`} />
          </svg>
          {/* Soft toon-ish shading to feel more “ceramic” than flat */}
          <div
            className="absolute inset-0 pointer-events-none opacity-40 z-0"
            style={{
              background:
                'radial-gradient(900px 700px at 18% 18%, rgba(59,130,246,0.18) 0%, transparent 55%), radial-gradient(800px 700px at 85% 75%, rgba(96,165,250,0.14) 0%, transparent 60%)',
            }}
          />
        </motion.div>

        {/* Right door */}
        <motion.div
          className="absolute right-0 top-0 h-full w-1/2 overflow-hidden"
          initial={{ x: '100%' }}
          animate={rightControls}
          style={{
            background: `${METAL_TEXTURE}, linear-gradient(180deg, ${DOOR_RED} 0%, ${DOOR_RED_DARK} 100%)`,
            boxShadow:
              'inset 0 0 0 1px rgba(0,0,0,0.06), inset 18px 0 28px rgba(0,0,0,0.18), -12px 0 40px rgba(0,0,0,0.55)',
            willChange: 'transform',
          }}
        >
          <DoorEdge side="left" />
          <motion.div
            className="absolute inset-0 flex items-center justify-center z-10"
            initial={{ opacity: 0, x: 180 }}
            animate={cardRightControls}
          >
            <LobbyPlayerCard
              rank={rightRank}
              level={rightPlayer.level}
              points={rightPlayer.rankPoints}
              username={rightPlayer.displayName}
              initial={rightPlayer.initial}
              showPoints={false}
              isInteractive={false}
              isPlaceholder={rightPlayer.isPlaceholder}
            />
          </motion.div>
          {/* Matte grain texture */}
          <svg className="absolute inset-0 w-full h-full opacity-[0.08] pointer-events-none z-0">
            <filter id={noiseRightId}>
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
              <feColorMatrix type="saturate" values="0" />
            </filter>
            <rect width="100%" height="100%" filter={`url(#${noiseRightId})`} />
          </svg>
          {/* Soft toon-ish shading to feel more “ceramic” than flat */}
          <div
            className="absolute inset-0 pointer-events-none opacity-40 z-0"
            style={{
              background:
                'radial-gradient(900px 700px at 82% 18%, rgba(239,68,68,0.18) 0%, transparent 55%), radial-gradient(800px 700px at 18% 75%, rgba(248,113,113,0.14) 0%, transparent 60%)',
            }}
          />
        </motion.div>

        {/* Impact: thin hot line along the seam */}
        <motion.div
          className="absolute inset-y-0 left-1/2 w-[36px] pointer-events-none"
          initial={{ opacity: 0 }}
          animate={flashControls}
          style={{
            x: '-50%',
            background:
              'linear-gradient(90deg, transparent, rgba(255,236,200,0.55) 40%, rgba(255,255,255,0.95) 50%, rgba(255,236,200,0.55) 60%, transparent)',
            filter: 'blur(3px)',
            willChange: 'opacity',
          }}
          aria-hidden="true"
        />

        {/* Impact sparks from the middle of the seam */}
        <div className="absolute left-1/2 top-1/2 pointer-events-none" aria-hidden="true">
          {SPARKS.map(([, , size], i) => (
            <motion.div
              key={i}
              custom={i}
              className="absolute rounded-full"
              initial={{ opacity: 0 }}
              animate={sparkControls}
              style={{
                width: size,
                height: size,
                marginLeft: -size / 2,
                marginTop: -size / 2,
                background: '#FFE7B0',
                boxShadow: '0 0 6px 1px rgba(255,190,90,0.9)',
              }}
            />
          ))}
        </div>

        {/* Diagonal sheen sweep across closed doors */}
        <motion.div
          className="absolute top-[-25%] left-0 h-[150%] w-[24vw] pointer-events-none"
          initial={{ x: '-25vw' }}
          animate={sheenControls}
          style={{
            rotate: 12,
            background:
              'linear-gradient(90deg, transparent, rgba(255,255,255,0.09), transparent)',
            willChange: 'transform',
          }}
          aria-hidden="true"
        />

        {active && (
          <>
            {/* Center seam + VS badge */}
            <div className="absolute left-1/2 top-0 h-full w-px bg-black/20 shadow-[0_0_12px_rgba(0,0,0,0.4)]" />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <motion.div
                className="relative"
                initial={{ opacity: 0, scale: 2.2 }}
                animate={vsControls}
                style={{ willChange: 'transform, opacity' }}
              >
                <div className="absolute left-1/2 top-[-160px] h-[320px] w-px bg-white/15" />
                <motion.div
                  className="relative rounded-full border border-white/20 bg-black/40 px-6 py-3 text-lg md:text-xl font-extrabold tracking-[0.4em] text-white"
                  style={{
                    textShadow:
                      '0 0 16px rgba(196,181,253,0.6), 0 0 40px rgba(168,85,247,0.25)',
                  }}
                  animate={active ? { scale: [1, 1.06, 1] } : { scale: 1 }}
                  transition={{
                    duration: 0.9,
                    repeat: active ? Infinity : 0,
                    ease: 'easeInOut',
                  }}
                >
                  VS
                </motion.div>
              </motion.div>
            </div>

            {/* Top message */}
            <motion.div
              className="absolute inset-x-0 top-8 flex justify-center text-center"
              initial={{ opacity: 0, scale: 1.4, filter: 'blur(6px)' }}
              animate={textControls}
              style={{ willChange: 'opacity, transform, filter' }}
            >
              <div
                className="relative text-center"
                style={{
                  color: '#F8FAFC',
                  textShadow:
                    '0 0 18px rgba(196,181,253,0.85), 0 0 48px rgba(168,85,247,0.35)',
                }}
              >
                {/* Subtle animated glow blob behind text (transform/opacity only for 60fps) */}
                <motion.div
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
                  style={{
                    width: 420,
                    height: 180,
                    background: 'rgba(168, 85, 247, 0.25)',
                  }}
                  animate={
                    active
                      ? { opacity: [0.18, 0.32, 0.18], scale: [1, 1.08, 1] }
                      : { opacity: 0, scale: 1 }
                  }
                  transition={{
                    duration: 1.1,
                    repeat: active ? Infinity : 0,
                    ease: 'easeInOut',
                  }}
                />

                <motion.div
                  className="text-3xl md:text-4xl font-extrabold tracking-wider relative"
                  animate={active ? { y: [0, -2, 0] } : { y: 0 }}
                  transition={{
                    duration: 0.85,
                    repeat: active ? Infinity : 0,
                    ease: 'easeInOut',
                  }}
                >
                  {message}
                </motion.div>

                {/* Small scan line animation */}
                <div className="mt-4 h-px w-64 mx-auto bg-black/10 overflow-hidden">
                  <motion.div
                    className="h-full w-24"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(196,181,253,0), rgba(196,181,253,0.95), rgba(196,181,253,0))',
                    }}
                    animate={active ? { x: ['-40%', '160%'] } : { x: '-40%' }}
                    transition={{
                      duration: 1.15,
                      repeat: active ? Infinity : 0,
                      ease: 'easeInOut',
                    }}
                  />
                </div>
              </div>
            </motion.div>
          </>
        )}
        </motion.div>
      </motion.div>
    </ElevatorShutterContext.Provider>
  );
}

export function useElevatorShutter() {
  const ctx = useContext(ElevatorShutterContext);
  if (!ctx) {
    throw new Error('useElevatorShutter must be used within ElevatorShutterProvider');
  }
  return ctx;
}


