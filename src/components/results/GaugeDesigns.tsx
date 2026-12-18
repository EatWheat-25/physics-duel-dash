import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ScienceText } from '@/components/chem/ScienceText';
import type { Rank } from '@/types/ranking';
import { cn } from '@/lib/utils';

/**
 * The gauge end screen (designs g1 to g8), built from the player's sketch:
 * score on top, rank emblem with the progress arc around it, accuracy, then the rounds.
 * The arc takes the colour of the player's rank, so it changes as they rank up.
 */

type Outcome = 'win' | 'loss' | 'draw';

export interface GaugeRound {
  key: string;
  number: number;
  title: string;
  mine: { c: number; t: number };
  theirs: { c: number; t: number };
  result: Outcome;
}

export interface GaugeModel {
  outcome: Outcome;
  tone: { rgb: string; text: string };
  headline: string;
  modeLabel: string;
  delta: number;
  currentPoints: number;
  previousPoints: number;
  currentRank: Rank;
  nextRank: Rank | null;
  promoted: boolean;
  demoted: boolean;
  progressNow: number;
  progressBefore: number;
  pointsToNext: number;
  myAccuracy: number;
  oppAccuracy: number | null;
  rounds: GaugeRound[];
  roundsWon: number;
  roundsLost: number;
  isBotMatch: boolean;
  botMinAccuracyPct: number;
  myScore: number;
  oppScore: number;
  myTotal: number;
}

type ArcShape = { kind: 'arc'; sweep: number } | { kind: 'u'; leg: number };

interface GaugeStyle {
  shape: ArcShape;
  thickness: number;
  glow: boolean;
  /** Split the arc into this many pieces instead of one line. */
  segments?: number;
  /** Small marks at each quarter of the rank. */
  ticks?: boolean;
  /** A dot at the end of the filled part. */
  knob?: boolean;
  /** How the part gained or lost this match is coloured on the arc. */
  gain: 'white' | 'tone' | 'none';
  /** Where the big RP change sits. */
  rp: 'under-score' | 'in-arc' | 'below-arc';
  /** Current and next rank names under the two ends of the arc. */
  endLabels: boolean;
  emblem: 'ring' | 'filled' | 'bare';
  accuracy: 'plain' | 'compare' | 'meter';
  rounds: 'dashes' | 'dots' | 'blocks' | 'pills';
  summary: boolean;
}

export type GaugeDesignId = 'g1' | 'g2' | 'g3' | 'g4' | 'g5' | 'g6' | 'g7' | 'g8';

export const GAUGE_STYLES: Record<GaugeDesignId, GaugeStyle> = {
  // Closest to the sketch: a smooth arc, white for this match's gain, big RP under the score.
  g1: { shape: { kind: 'arc', sweep: 240 }, thickness: 10, glow: false, gain: 'white', rp: 'under-score', endLabels: false, emblem: 'ring', accuracy: 'plain', rounds: 'dashes', summary: true },
  // Upside-down U with straight sides like the drawing, soft glow, RP sits inside the arc.
  g2: { shape: { kind: 'u', leg: 46 }, thickness: 12, glow: true, gain: 'white', rp: 'in-arc', endLabels: true, emblem: 'filled', accuracy: 'plain', rounds: 'dashes', summary: false },
  // Wide thin arc with quarter marks and a dot at the tip.
  g3: { shape: { kind: 'arc', sweep: 270 }, thickness: 6, glow: true, ticks: true, knob: true, gain: 'tone', rp: 'under-score', endLabels: false, emblem: 'ring', accuracy: 'compare', rounds: 'dots', summary: true },
  // Arc made of ten pieces, each piece is a tenth of the rank.
  g4: { shape: { kind: 'arc', sweep: 240 }, thickness: 14, glow: false, segments: 10, gain: 'white', rp: 'below-arc', endLabels: true, emblem: 'bare', accuracy: 'plain', rounds: 'blocks', summary: false },
  // Thick glowing arc, very big RP inside it.
  g5: { shape: { kind: 'arc', sweep: 250 }, thickness: 16, glow: true, gain: 'tone', rp: 'in-arc', endLabels: false, emblem: 'bare', accuracy: 'meter', rounds: 'dashes', summary: true },
  // U shape, thin, with a dot at the tip and the rank names under the ends.
  g6: { shape: { kind: 'u', leg: 52 }, thickness: 7, glow: false, knob: true, gain: 'white', rp: 'under-score', endLabels: true, emblem: 'ring', accuracy: 'compare', rounds: 'pills', summary: true },
  // Arc of twenty small pieces, the gain in the result colour, RP under the arc.
  g7: { shape: { kind: 'arc', sweep: 230 }, thickness: 12, glow: true, segments: 20, gain: 'tone', rp: 'below-arc', endLabels: false, emblem: 'filled', accuracy: 'meter', rounds: 'dots', summary: false },
  // Quiet version: no gain colour, arc and emblem do the talking, RP huge under the score.
  g8: { shape: { kind: 'arc', sweep: 240 }, thickness: 8, glow: false, knob: true, gain: 'none', rp: 'under-score', endLabels: true, emblem: 'filled', accuracy: 'plain', rounds: 'blocks', summary: true },
};

const EASE = [0.22, 1, 0.36, 1] as const;

const ROUND_COLOR: Record<Outcome, string> = {
  win: 'bg-emerald-400',
  loss: 'bg-rose-400/80',
  draw: 'bg-white/30',
};

function useTween(from: number, to: number, active: boolean, ms: number) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(reduce ? to : from);
  useEffect(() => {
    if (reduce) {
      setValue(to);
      return;
    }
    if (!active) {
      setValue(from);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      setValue(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, to, active, ms, reduce]);
  return value;
}

function signed(n: number) {
  return n > 0 ? `+${n}` : n < 0 ? `\u2212${Math.abs(n)}` : '0';
}

/* ------------------------------------------------------------------ */
/* Arc geometry                                                        */
/* ------------------------------------------------------------------ */

const W = 280;
const CX = W / 2;
const R = 100;

function geometry(shape: ArcShape) {
  if (shape.kind === 'arc') {
    const a0 = -90 - shape.sweep / 2;
    const cy = 122;
    const pt = (deg: number, r = R) => {
      const rad = (deg * Math.PI) / 180;
      return [CX + r * Math.cos(rad), cy + r * Math.sin(rad)] as const;
    };
    const angleAt = (p: number) => a0 + (shape.sweep * p) / 100;
    const path = (from = 0, to = 100) => {
      const [x0, y0] = pt(angleAt(from));
      const [x1, y1] = pt(angleAt(to));
      const large = (shape.sweep * (to - from)) / 100 > 180 ? 1 : 0;
      return `M ${x0} ${y0} A ${R} ${R} 0 ${large} 1 ${x1} ${y1}`;
    };
    const [, endY] = pt(a0);
    return {
      cy,
      height: Math.max(endY, cy) + 34,
      path,
      point: (p: number) => pt(angleAt(p)),
      tickAt: (p: number) => [pt(angleAt(p), R + 12), pt(angleAt(p), R + 18)] as const,
      ends: [pt(a0), pt(a0 + shape.sweep)] as const,
    };
  }
  const cy = 112;
  const leg = shape.leg;
  const total = 2 * leg + Math.PI * R;
  const point = (p: number) => {
    const d = (total * p) / 100;
    if (d <= leg) return [CX - R, cy + leg - d] as const;
    if (d <= leg + Math.PI * R) {
      const rad = Math.PI + (d - leg) / R;
      return [CX + R * Math.cos(rad), cy + R * Math.sin(rad)] as const;
    }
    return [CX + R, cy + (d - leg - Math.PI * R)] as const;
  };
  const full = `M ${CX - R} ${cy + leg} L ${CX - R} ${cy} A ${R} ${R} 0 0 1 ${CX + R} ${cy} L ${CX + R} ${cy + leg}`;
  return {
    cy,
    height: cy + leg + 34,
    path: () => full,
    point,
    tickAt: (p: number) => {
      const [x, y] = point(p);
      const dx = x - CX;
      const dy = y - cy;
      const len = Math.hypot(dx, dy) || 1;
      const ux = y > cy ? Math.sign(dx) : dx / len;
      const uy = y > cy ? 0 : dy / len;
      return [[x + ux * 12, y + uy * 12], [x + ux * 18, y + uy * 18]] as const;
    },
    ends: [point(0), point(100)] as const,
  };
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function Gauge({ m, s, revealed }: { m: GaugeModel; s: GaugeStyle; revealed: boolean }) {
  const g = geometry(s.shape);
  const p = useTween(m.progressBefore, m.progressNow, revealed, 1500);
  const rpShown = useTween(0, m.delta, revealed, 1200);
  const color = m.currentRank.color;
  const lo = Math.min(m.progressBefore, p);
  const hi = Math.max(m.progressBefore, p);
  const gained = m.progressNow >= m.progressBefore;
  const gainStroke = s.gain === 'white' ? 'rgba(255,255,255,0.95)' : `rgba(${m.tone.rgb},1)`;
  const baseEnd = s.gain === 'none' ? p : gained ? lo : p;
  const [kx, ky] = g.point(p);
  const glow = s.glow ? `drop-shadow(0 0 8px ${m.currentRank.glowColor})` : undefined;
  const emblemSize = s.rp === 'in-arc' ? 92 : 112;
  const emblemTop = s.rp === 'in-arc' ? g.cy - 18 : g.cy;

  // A dash along the whole path, so a piece from a to b can be drawn on its own.
  const piece = (a: number, b: number, stroke: string, key: string, opacity = 1) =>
    b - a > 0.2 ? (
      <path
        key={key}
        d={g.path()}
        pathLength={100}
        fill="none"
        stroke={stroke}
        strokeOpacity={opacity}
        strokeWidth={s.thickness}
        strokeLinecap="round"
        strokeDasharray={`${b - a} 200`}
        strokeDashoffset={-a}
      />
    ) : null;

  let arc: React.ReactNode;
  if (s.segments && s.shape.kind === 'arc') {
    const n = s.segments;
    const gap = n > 12 ? 1.2 : 2.4;
    arc = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 100 + gap / 2;
      const b = ((i + 1) / n) * 100 - gap / 2;
      const mid = (a + b) / 2;
      const lit = mid <= p;
      const isGain = s.gain !== 'none' && gained && lit && mid > m.progressBefore;
      const isLost = s.gain !== 'none' && !gained && !lit && mid <= m.progressBefore;
      const stroke = isGain ? gainStroke : lit ? color : isLost ? `rgba(${m.tone.rgb},0.35)` : 'rgba(255,255,255,0.08)';
      return (
        <path key={i} d={g.path(a, b)} fill="none" stroke={stroke} strokeWidth={s.thickness} strokeLinecap="butt" />
      );
    });
  } else {
    arc = (
      <>
        <path d={g.path()} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={s.thickness} strokeLinecap="round" />
        <g style={{ filter: glow }}>
          {piece(0, baseEnd, color, 'base')}
          {s.gain !== 'none' && gained && piece(lo, hi, gainStroke, 'gain')}
          {s.gain !== 'none' && !gained && piece(p, m.progressBefore, `rgba(${m.tone.rgb},1)`, 'lost', 0.4)}
        </g>
      </>
    );
  }

  return (
    <div className="relative mx-auto" style={{ width: W, height: g.height }}>
      <svg viewBox={`0 0 ${W} ${g.height}`} width={W} height={g.height} className="absolute inset-0 overflow-visible">
        {arc}
        {s.ticks &&
          [25, 50, 75].map((t) => {
            const [[x1, y1], [x2, y2]] = g.tickAt(t);
            return <line key={t} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.25)" strokeWidth={2} strokeLinecap="round" />;
          })}
        {s.knob && (
          <circle cx={kx} cy={ky} r={s.thickness / 2 + 4} fill="#0b0d12" stroke={color} strokeWidth={3} style={{ filter: glow }} />
        )}
      </svg>

      <div
        className={cn(
          'absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full',
          s.emblem === 'ring' && 'border',
          s.emblem === 'filled' && 'bg-white/[0.05]',
        )}
        style={{
          left: CX,
          top: emblemTop,
          width: emblemSize,
          height: emblemSize,
          borderColor: s.emblem === 'ring' ? `color-mix(in srgb, ${color} 45%, transparent)` : undefined,
          boxShadow: s.emblem === 'filled' ? `inset 0 0 0 1px rgba(255,255,255,0.06), 0 0 40px ${m.currentRank.glowColor}` : undefined,
        }}
      >
        {m.currentRank.imageUrl ? (
          <img src={m.currentRank.imageUrl} alt={m.currentRank.displayName} className="h-[72%] w-[72%] object-contain" />
        ) : (
          <span className="text-4xl">{m.currentRank.emoji}</span>
        )}
      </div>

      {s.rp === 'in-arc' && (
        <div
          className={cn('absolute -translate-x-1/2 font-semibold tabular-nums leading-none tracking-tight', m.tone.text, s.thickness >= 14 ? 'text-5xl' : 'text-4xl')}
          style={{ left: CX, top: emblemTop + emblemSize / 2 + 10 }}
        >
          {signed(Math.round(rpShown))}
          <span className="ml-1 text-xl font-medium">RP</span>
        </div>
      )}

      {s.endLabels && (
        <>
          <div className="absolute -translate-x-1/2 text-xs text-white/50" style={{ left: g.ends[0][0], top: g.ends[0][1] + 14 }}>
            {m.currentRank.displayName}
          </div>
          <div className="absolute -translate-x-1/2 text-xs text-white/35" style={{ left: g.ends[1][0], top: g.ends[1][1] + 14 }}>
            {m.nextRank ? m.nextRank.displayName : 'Max'}
          </div>
        </>
      )}
    </div>
  );
}

function BigRp({ m, revealed, size }: { m: GaugeModel; revealed: boolean; size: 'xl' | 'lg' }) {
  const shown = useTween(0, m.delta, revealed, 1200);
  return (
    <div className={cn('text-center font-semibold tabular-nums leading-none tracking-tight', m.tone.text, size === 'xl' ? 'text-6xl md:text-7xl' : 'text-5xl')}>
      {signed(Math.round(shown))}
      <span className={cn('ml-1.5 font-medium', size === 'xl' ? 'text-3xl' : 'text-2xl')}>RP</span>
    </div>
  );
}

function RankLine({ m, short }: { m: GaugeModel; short: boolean }) {
  // With the rank names already under the arc ends, only the distance is left to say.
  return (
    <div className="text-center text-sm text-white/55">
      {!short && <span className="font-medium" style={{ color: m.currentRank.color }}>{m.currentRank.displayName}</span>}
      {m.promoted && <span className="text-emerald-300">{short ? 'Promoted' : ' · promoted'}</span>}
      {m.demoted && <span className="text-rose-300">{short ? 'Moved down' : ' · moved down'}</span>}
      <span>
        {!short || m.promoted || m.demoted ? ' · ' : ''}
        {m.nextRank ? (short ? `${m.pointsToNext} RP to go` : `${m.pointsToNext} RP to ${m.nextRank.displayName}`) : 'highest rank'}
      </span>
    </div>
  );
}

function Accuracy({ m, s, revealed }: { m: GaugeModel; s: GaugeStyle; revealed: boolean }) {
  const shown = useTween(0, m.myAccuracy, revealed, 1200);
  const big = (
    <div className="font-semibold tabular-nums leading-none tracking-tight text-5xl">
      {Math.round(shown)}
      <span className="text-3xl text-white/60">%</span>
    </div>
  );
  if (s.accuracy === 'compare' && m.oppAccuracy !== null) {
    return (
      <div className="mx-auto flex w-full max-w-[360px] items-end justify-center gap-8">
        <div className="text-center">
          {big}
          <div className="mt-1.5 text-sm text-white/50">your accuracy</div>
        </div>
        <div className="pb-1 text-center">
          <div className="text-2xl font-medium tabular-nums text-white/40">{m.oppAccuracy}%</div>
          <div className="mt-1.5 text-sm text-white/35">opponent</div>
        </div>
      </div>
    );
  }
  if (s.accuracy === 'meter') {
    return (
      <div className="mx-auto w-full max-w-[320px] text-center">
        {big}
        <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
          <div className="absolute inset-y-0 left-0 rounded-full bg-white/80" style={{ width: `${shown}%` }} />
          {m.isBotMatch && (
            <div className="absolute inset-y-[-3px] w-0.5 bg-white/60" style={{ left: `${m.botMinAccuracyPct}%` }} />
          )}
        </div>
        <div className="mt-1.5 text-sm text-white/50">
          accuracy{m.isBotMatch ? `, ${m.botMinAccuracyPct}% needed` : m.oppAccuracy !== null ? `, opponent ${m.oppAccuracy}%` : ''}
        </div>
      </div>
    );
  }
  return (
    <div className="text-center">
      {big}
      <div className="mt-1.5 text-sm text-white/50">accuracy{m.isBotMatch ? `, ${m.botMinAccuracyPct}% needed` : ''}</div>
    </div>
  );
}

function Rounds({ m, s }: { m: GaugeModel; s: GaugeStyle }) {
  const reduce = useReducedMotion();
  if (m.rounds.length === 0) return null;
  const enter = (i: number) => ({
    initial: reduce ? false : { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduce ? 0 : 0.35, delay: reduce ? 0 : 0.9 + i * 0.08, ease: EASE },
  });
  const tip = (r: GaugeRound) => `Round ${r.number}: ${r.mine.c}/${r.mine.t} vs ${r.theirs.c}/${r.theirs.t}`;

  return (
    <div className="mx-auto w-full max-w-[420px]">
      {s.rounds === 'dashes' && (
        <div className="flex gap-3">
          {m.rounds.map((r, i) => (
            <motion.div key={r.key} {...enter(i)} title={tip(r)} className={cn('h-2 flex-1 rounded-full', ROUND_COLOR[r.result])} />
          ))}
        </div>
      )}
      {s.rounds === 'dots' && (
        <div className="flex justify-center gap-5">
          {m.rounds.map((r, i) => (
            <motion.div key={r.key} {...enter(i)} title={tip(r)} className="flex flex-col items-center gap-1.5">
              <span className={cn('h-4 w-4 rounded-full', ROUND_COLOR[r.result])} />
              <span className="text-xs text-white/40">{r.number}</span>
            </motion.div>
          ))}
        </div>
      )}
      {s.rounds === 'blocks' && (
        <div className="flex gap-2">
          {m.rounds.map((r, i) => (
            <motion.div
              key={r.key}
              {...enter(i)}
              title={tip(r)}
              className={cn(
                'flex h-12 flex-1 flex-col items-center justify-center rounded-lg text-sm font-semibold tabular-nums',
                r.result === 'win' ? 'bg-emerald-400/15 text-emerald-300' : r.result === 'loss' ? 'bg-rose-400/12 text-rose-300' : 'bg-white/[0.06] text-white/60',
              )}
            >
              {r.mine.c}–{r.theirs.c}
            </motion.div>
          ))}
        </div>
      )}
      {s.rounds === 'pills' && (
        <div className="flex flex-wrap justify-center gap-2">
          {m.rounds.map((r, i) => (
            <motion.div key={r.key} {...enter(i)} title={tip(r)} className="flex items-center gap-2 rounded-full bg-white/[0.05] py-1 pl-1.5 pr-3 text-xs">
              <span className={cn('h-2.5 w-2.5 rounded-full', ROUND_COLOR[r.result])} />
              <span className="text-white/45">Round {r.number}</span>
              <span className="font-medium tabular-nums text-white/80">{r.mine.c}/{r.mine.t}</span>
            </motion.div>
          ))}
        </div>
      )}
      {(s.rounds === 'dashes' || s.rounds === 'blocks') && (
        <div className="mt-2 flex justify-between text-xs text-white/35">
          <span>Round 1</span>
          <span>Round {m.rounds.length}</span>
        </div>
      )}
    </div>
  );
}

function Summary({ m }: { m: GaugeModel }) {
  if (m.rounds.length === 0) return null;
  const best = [...m.rounds].sort((a, b) => b.mine.c / (b.mine.t || 1) - a.mine.c / (a.mine.t || 1))[0];
  const draws = m.rounds.length - m.roundsWon - m.roundsLost;
  return (
    <div className="mx-auto max-w-[420px] text-center text-sm leading-relaxed text-white/50">
      You took {m.roundsWon} of {m.rounds.length} rounds
      {draws > 0 ? `, ${draws} even` : ''}. Best round:{' '}
      <span className="text-white/75">
        <ScienceText text={best.title} />
      </span>
      , {best.mine.c} of {best.mine.t}.
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function GaugeDesign({
  id, m, revealed, actions,
}: { id: GaugeDesignId; m: GaugeModel; revealed: boolean; actions: React.ReactNode }) {
  const s = GAUGE_STYLES[id];
  const reduce = useReducedMotion();
  const rise = (delay: number) => ({
    initial: reduce ? false : { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduce ? 0 : 0.5, delay: reduce ? 0 : delay, ease: EASE },
  });
  const loser = (mine: boolean) =>
    m.outcome === 'draw' ? 'text-white' : mine === (m.outcome === 'win') ? 'text-white' : 'text-white/35';

  return (
    <main className="relative mx-auto flex w-full max-w-[560px] flex-col items-center pb-28">
      <motion.div {...rise(0)} className="text-sm text-white/45">
        {m.modeLabel} · <span className="text-white/80">{m.headline}</span>
      </motion.div>

      <motion.div
        initial={reduce ? false : { opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: reduce ? 0 : 0.6, ease: EASE }}
        className="mt-1 flex items-baseline gap-4 font-semibold tabular-nums leading-none tracking-tighter text-7xl md:text-8xl"
      >
        {m.isBotMatch ? (
          <span>
            {m.myScore}
            <span className="text-4xl font-medium text-white/35"> of {m.myTotal}</span>
          </span>
        ) : (
          <>
            <span className={loser(true)}>{m.myScore}</span>
            <span className="text-5xl font-extralight text-white/20">–</span>
            <span className={loser(false)}>{m.oppScore}</span>
          </>
        )}
      </motion.div>

      {s.rp === 'under-score' && (
        <motion.div {...rise(0.15)} className="mt-4">
          <BigRp m={m} revealed={revealed} size="xl" />
        </motion.div>
      )}

      <motion.div {...rise(0.25)} className="mt-8">
        <Gauge m={m} s={s} revealed={revealed} />
      </motion.div>

      {s.rp === 'below-arc' && (
        <motion.div {...rise(0.3)} className="-mt-2">
          <BigRp m={m} revealed={revealed} size="lg" />
        </motion.div>
      )}

      <motion.div {...rise(0.35)} className={cn(s.endLabels ? 'mt-6' : 'mt-3')}>
        <RankLine m={m} short={s.endLabels} />
      </motion.div>

      <motion.div {...rise(0.45)} className="mt-8 w-full">
        <Accuracy m={m} s={s} revealed={revealed} />
      </motion.div>

      <motion.div {...rise(0.55)} className="mt-9 w-full">
        <Rounds m={m} s={s} />
      </motion.div>

      {s.summary && (
        <motion.div {...rise(0.65)} className="mt-5 w-full">
          <Summary m={m} />
        </motion.div>
      )}

      <motion.div {...rise(0.7)} className="mt-10 grid w-full max-w-[420px] grid-cols-2 gap-3">
        {actions}
      </motion.div>
    </main>
  );
}
