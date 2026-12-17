import { motion, useReducedMotion } from 'framer-motion';
import { Lock } from 'lucide-react';
import { RANKS, type Rank } from '@/types/ranking';
import { cn } from '@/lib/utils';

/**
 * Rank progress ideas for the big-headline end screen (designs c1 to c8).
 * Each one gets the same data and shows the player's rank and progress a different way.
 */

export type RankVariant = 'ring' | 'pips' | 'arc' | 'ladder' | 'track' | 'badge' | 'gain' | 'steps';

export interface RankView {
  current: Rank;
  previous: Rank;
  next: Rank | null;
  points: number;
  previousPoints: number;
  delta: number;
  progressNow: number; // 0..100 inside the current rank
  progressBefore: number; // 0..100 inside the current rank, before this match
  pointsToNext: number;
  promoted: boolean;
  demoted: boolean;
  revealed: boolean;
  toneRgb: string;
  toneText: string;
}

const EASE = [0.22, 1, 0.36, 1] as const;

function useDur(seconds: number) {
  const reduce = useReducedMotion();
  return reduce ? 0 : seconds;
}

function Emblem({ rank, className, dim }: { rank: Rank; className?: string; dim?: boolean }) {
  return rank.imageUrl ? (
    <img
      src={rank.imageUrl}
      alt={rank.displayName}
      className={cn('object-contain', dim && 'opacity-40 grayscale-[60%]', className)}
    />
  ) : (
    <span className={cn('grid place-items-center text-3xl', dim && 'opacity-40', className)}>{rank.emoji}</span>
  );
}

function rangeOf(rank: Rank) {
  return rank.maxPoints + 1 - rank.minPoints;
}

function NextLine({ v, className }: { v: RankView; className?: string }) {
  return (
    <div className={cn('text-sm text-white/55', className)}>
      {v.promoted && <span className="text-emerald-300">Promoted. </span>}
      {v.next ? (
        <>
          <span className="font-medium text-white">{v.pointsToNext} RP</span> to {v.next.displayName}
        </>
      ) : (
        'Highest rank reached'
      )}
    </div>
  );
}

/* 1. Ring around the emblem ---------------------------------------- */

function Ring({ v }: { v: RankView }) {
  const dur = useDur(1.4);
  const r = 54;
  const c = 2 * Math.PI * r;
  const now = v.revealed ? v.progressNow : v.progressBefore;
  return (
    <div className="flex flex-col items-center">
      <div className="relative h-40 w-40">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="6" />
          <motion.circle
            cx="60" cy="60" r={r} fill="none" strokeWidth="6" strokeLinecap="round"
            stroke={v.current.color}
            strokeDasharray={c}
            initial={{ strokeDashoffset: c * (1 - v.progressBefore / 100) }}
            animate={{ strokeDashoffset: c * (1 - now / 100) }}
            transition={{ duration: dur, ease: EASE }}
            style={{ filter: `drop-shadow(0 0 6px ${v.current.glowColor})` }}
          />
        </svg>
        <Emblem rank={v.current} className="absolute inset-[22%] h-[56%] w-[56%]" />
      </div>
      <div className="mt-3 text-lg font-semibold">{v.current.displayName}</div>
      <div className="text-sm tabular-nums text-white/45">
        {v.points - v.current.minPoints} / {rangeOf(v.current)} RP
      </div>
      <NextLine v={v} className="mt-2" />
    </div>
  );
}

/* 2. Ring of pips -------------------------------------------------- */

function Pips({ v }: { v: RankView }) {
  const reduce = useReducedMotion();
  const count = 20;
  const filledBefore = Math.floor((v.progressBefore / 100) * count);
  const filledNow = Math.floor(((v.revealed ? v.progressNow : v.progressBefore) / 100) * count);
  return (
    <div className="flex flex-col items-center">
      <div className="relative h-40 w-40">
        {Array.from({ length: count }, (_, i) => {
          const angle = (i / count) * 2 * Math.PI - Math.PI / 2;
          const x = 50 + Math.cos(angle) * 44;
          const y = 50 + Math.sin(angle) * 44;
          const on = i < filledNow;
          const gained = on && i >= filledBefore;
          return (
            <motion.span
              key={i}
              className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${x}%`, top: `${y}%` }}
              initial={false}
              animate={{
                backgroundColor: on ? (gained ? `rgba(${v.toneRgb},1)` : v.current.color) : 'rgba(255,255,255,0.1)',
                scale: gained ? [1, 1.5, 1] : 1,
              }}
              transition={{ duration: reduce ? 0 : 0.4, delay: reduce ? 0 : gained ? 0.3 + (i - filledBefore) * 0.08 : 0 }}
            />
          );
        })}
        <Emblem rank={v.current} className="absolute inset-[24%] h-[52%] w-[52%]" />
      </div>
      <div className="mt-3 text-lg font-semibold">{v.current.displayName}</div>
      <div className="text-xs text-white/40">Each dot is {Math.round(rangeOf(v.current) / count)} RP</div>
      <NextLine v={v} className="mt-2" />
    </div>
  );
}

/* 3. Half-circle gauge --------------------------------------------- */

function Arc({ v }: { v: RankView }) {
  const dur = useDur(1.4);
  const r = 80;
  const len = Math.PI * r;
  const now = v.revealed ? v.progressNow : v.progressBefore;
  const d = `M ${100 - r} 100 A ${r} ${r} 0 0 1 ${100 + r} 100`;
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-64">
        <svg viewBox="0 0 200 108" className="w-full">
          <path d={d} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="10" strokeLinecap="round" />
          <motion.path
            d={d} fill="none" strokeWidth="10" strokeLinecap="round" stroke={v.current.color}
            strokeDasharray={len}
            initial={{ strokeDashoffset: len * (1 - v.progressBefore / 100) }}
            animate={{ strokeDashoffset: len * (1 - now / 100) }}
            transition={{ duration: dur, ease: EASE }}
          />
        </svg>
        <Emblem rank={v.current} className="absolute bottom-0 left-1/2 h-16 w-16 -translate-x-1/2" />
      </div>
      <div className="mt-1 flex w-64 justify-between text-xs text-white/45">
        <span>{v.current.displayName}</span>
        <span>{v.next ? v.next.displayName : 'Max'}</span>
      </div>
      <NextLine v={v} className="mt-3" />
    </div>
  );
}

/* 4. Ladder: previous, current, next -------------------------------- */

function Ladder({ v }: { v: RankView }) {
  const dur = useDur(1.2);
  const idx = RANKS.findIndex((r) => r.displayName === v.current.displayName);
  const below = idx > 0 ? RANKS[idx - 1] : null;
  const now = v.revealed ? v.progressNow : v.progressBefore;
  return (
    <div className="flex flex-col items-center">
      <div className="flex w-full max-w-[420px] items-center">
        <div className="flex w-20 flex-col items-center gap-1">
          {below ? <Emblem rank={below} dim className="h-10 w-10" /> : <div className="h-10 w-10" />}
          <span className="text-xs text-white/35">{below?.displayName ?? ''}</span>
        </div>
        <div className="h-px flex-1 bg-white/15" />
        <div className="flex w-28 flex-col items-center gap-1">
          <div
            className="grid h-20 w-20 place-items-center rounded-full"
            style={{ boxShadow: `0 0 0 2px ${v.current.color}, 0 0 30px ${v.current.glowColor}` }}
          >
            <Emblem rank={v.current} className="h-14 w-14" />
          </div>
          <span className="text-sm font-semibold">{v.current.displayName}</span>
        </div>
        <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/10">
          <motion.div
            className="absolute inset-y-0 left-0 rounded-full"
            style={{ background: v.current.gradient }}
            initial={{ width: `${v.progressBefore}%` }}
            animate={{ width: `${now}%` }}
            transition={{ duration: dur, ease: EASE }}
          />
        </div>
        <div className="flex w-20 flex-col items-center gap-1">
          {v.next ? (
            <div className="relative">
              <Emblem rank={v.next} dim className="h-10 w-10" />
              <Lock size={12} className="absolute -bottom-0.5 -right-0.5 text-white/60" />
            </div>
          ) : (
            <div className="h-10 w-10" />
          )}
          <span className="text-xs text-white/35">{v.next?.displayName ?? ''}</span>
        </div>
      </div>
      <NextLine v={v} className="mt-4" />
    </div>
  );
}

/* 5. Whole ladder track with tier markers --------------------------- */

function Track({ v }: { v: RankView }) {
  const dur = useDur(1.4);
  const n = RANKS.length;
  const idxNow = RANKS.findIndex((r) => r.displayName === v.current.displayName);
  const idxBefore = RANKS.findIndex((r) => r.displayName === v.previous.displayName);
  const pos = (idx: number, p: number) => ((idx + p / 100) / n) * 100;
  const prevInPrevRank = ((v.previousPoints - v.previous.minPoints) / rangeOf(v.previous)) * 100;
  const start = pos(idxBefore, Math.max(0, Math.min(100, prevInPrevRank)));
  const end = pos(idxNow, v.progressNow);
  // One marker per tier, placed where that tier starts.
  const tiers = RANKS.map((r, i) => ({ r, i })).filter(({ r, i }) => i === 0 || RANKS[i - 1].tier !== r.tier);
  return (
    <div className="mx-auto w-full max-w-[460px]">
      <div className="relative h-14">
        {tiers.map(({ r, i }) => (
          <div key={r.displayName} className="absolute top-0 -translate-x-1/2" style={{ left: `${(i / n) * 100}%` }}>
            <Emblem rank={r} dim={i > idxNow} className="h-7 w-7" />
          </div>
        ))}
        <div className="absolute inset-x-0 bottom-2 h-1.5 rounded-full bg-white/[0.07]" />
        <motion.div
          className="absolute bottom-2 left-0 h-1.5 rounded-full"
          style={{ background: `linear-gradient(90deg, rgba(255,255,255,0.25), ${v.current.color})` }}
          initial={{ width: `${start}%` }}
          animate={{ width: `${v.revealed ? end : start}%` }}
          transition={{ duration: dur, ease: EASE }}
        />
        <motion.div
          className="absolute bottom-0.5 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-[#0b0d12] bg-white"
          initial={{ left: `${start}%` }}
          animate={{ left: `${v.revealed ? end : start}%` }}
          transition={{ duration: dur, ease: EASE }}
        />
      </div>
      <div className="mt-3 flex items-center justify-between text-sm">
        <span>
          <span className="font-semibold">{v.current.displayName}</span>
          <span className="text-white/45"> · {v.points} RP</span>
        </span>
        <span className="text-xs text-white/40">{RANKS[0].displayName} to {RANKS[n - 1].displayName}</span>
      </div>
      <NextLine v={v} className="mt-1" />
    </div>
  );
}

/* 6. Badge with a filling border ------------------------------------ */

function Badge({ v }: { v: RankView }) {
  const dur = useDur(1.4);
  const now = v.revealed ? v.progressNow : v.progressBefore;
  const size = 132;
  const stroke = 5;
  const inset = stroke / 2;
  const w = size - stroke;
  const perimeter = 4 * (w - 2 * 28) + 2 * Math.PI * 28;
  return (
    <div className="flex items-center justify-center gap-5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0">
          <rect x={inset} y={inset} width={w} height={w} rx="28" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
          <motion.rect
            x={inset} y={inset} width={w} height={w} rx="28" fill="none" strokeWidth={stroke} strokeLinecap="round"
            stroke={v.current.color}
            strokeDasharray={perimeter}
            initial={{ strokeDashoffset: perimeter * (1 - v.progressBefore / 100) }}
            animate={{ strokeDashoffset: perimeter * (1 - now / 100) }}
            transition={{ duration: dur, ease: EASE }}
          />
        </svg>
        <Emblem rank={v.current} className="absolute inset-[20%] h-[60%] w-[60%]" />
      </div>
      <div className="text-left">
        <div className="text-sm text-white/45">{v.current.tier}</div>
        <div className="text-2xl font-semibold">{v.current.displayName}</div>
        <div className="mt-1 text-sm tabular-nums text-white/55">{Math.round(v.progressNow)}% to next rank</div>
        <NextLine v={v} className="mt-1" />
      </div>
    </div>
  );
}

/* 7. Old RP to new RP, with the gain highlighted -------------------- */

function Gain({ v }: { v: RankView }) {
  const dur = useDur(1.2);
  const gainedFrom = Math.min(v.progressBefore, v.progressNow);
  const gainedTo = Math.max(v.progressBefore, v.progressNow);
  const lost = v.delta < 0;
  return (
    <div className="mx-auto w-full max-w-[440px]">
      <div className="flex items-end justify-between">
        <div className="flex items-center gap-3">
          <Emblem rank={v.current} className="h-11 w-11" />
          <div>
            <div className="text-base font-semibold">{v.current.displayName}</div>
            <div className="text-sm tabular-nums text-white/50">
              {v.previousPoints} <span className="text-white/30">→</span> <span className="text-white">{v.points} RP</span>
            </div>
          </div>
        </div>
        <div className="text-right text-sm text-white/45">{v.next ? `${v.next.displayName} at ${v.next.minPoints}` : 'Top rank'}</div>
      </div>
      <div className="relative mt-4 h-3 overflow-hidden rounded-full bg-white/[0.07]">
        <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${gainedFrom}%` }} />
        <motion.div
          className="absolute inset-y-0 rounded-full"
          style={{ left: `${gainedFrom}%`, background: lost ? 'rgba(251,113,133,0.35)' : `rgba(${v.toneRgb},1)` }}
          initial={{ width: 0 }}
          animate={{ width: v.revealed ? `${gainedTo - gainedFrom}%` : 0 }}
          transition={{ duration: dur, delay: 0.2, ease: EASE }}
        />
      </div>
      <div className="mt-2 flex justify-between text-xs">
        <span className={cn('font-medium', v.toneText)}>
          {v.delta > 0 ? `+${v.delta}` : v.delta < 0 ? `\u2212${Math.abs(v.delta)}` : '0'} RP this match
        </span>
        <span className="text-white/45">{v.next ? `${v.pointsToNext} RP to go` : ''}</span>
      </div>
    </div>
  );
}

/* 8. Rank split into five steps -------------------------------------- */

function Steps({ v }: { v: RankView }) {
  const reduce = useReducedMotion();
  const steps = 5;
  const now = v.revealed ? v.progressNow : v.progressBefore;
  const perStep = Math.round(rangeOf(v.current) / steps);
  const stepNow = Math.min(steps, Math.floor(v.progressNow / (100 / steps)) + 1);
  return (
    <div className="mx-auto w-full max-w-[420px]">
      <div className="flex items-center gap-3">
        <Emblem rank={v.current} className="h-12 w-12" />
        <div className="flex-1">
          <div className="text-base font-semibold">
            {v.current.displayName} <span className="font-normal text-white/45">· step {stepNow} of {steps}</span>
          </div>
          <div className="mt-2 flex gap-1.5">
            {Array.from({ length: steps }, (_, i) => {
              const lo = (i / steps) * 100;
              const fill = Math.max(0, Math.min(100, ((now - lo) / (100 / steps)) * 100));
              return (
                <div key={i} className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                  <motion.div
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ background: v.current.color }}
                    initial={false}
                    animate={{ width: `${fill}%` }}
                    transition={{ duration: reduce ? 0 : 0.5, delay: reduce ? 0 : 0.2 + i * 0.12, ease: EASE }}
                  />
                </div>
              );
            })}
          </div>
        </div>
        {v.next && <Emblem rank={v.next} dim className="h-8 w-8" />}
      </div>
      <div className="mt-2 flex justify-between pl-[60px] text-xs text-white/40">
        <span>{v.promoted ? <span className="text-emerald-300">Promoted</span> : `${perStep} RP per step`}</span>
        <span>{v.next ? `${v.pointsToNext} RP to ${v.next.displayName}` : 'Top rank'}</span>
      </div>
    </div>
  );
}

export const RANK_VARIANTS: Record<RankVariant, (props: { v: RankView }) => JSX.Element> = {
  ring: Ring,
  pips: Pips,
  arc: Arc,
  ladder: Ladder,
  track: Track,
  badge: Badge,
  gain: Gain,
  steps: Steps,
};
