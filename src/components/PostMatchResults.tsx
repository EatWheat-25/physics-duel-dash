import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, ChevronDown, Handshake, RotateCcw, Target, Trophy, type LucideIcon } from 'lucide-react';
import { ScienceText } from '@/components/chem/ScienceText';
import { Rank, UserRankData, getNextRank, getRankByPoints } from '@/types/ranking';
import { cn } from '@/lib/utils';
import { GAUGE_STYLES, GaugeDesign, type GaugeDesignId } from '@/components/results/GaugeDesigns';
import { RANK_VARIANTS, type RankVariant, type RankView } from '@/components/results/RankProgressVariants';

interface MatchStats {
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  playerScore: number;
  opponentScore: number;
  pointsEarned: number;
  won: boolean;
  outcome?: 'win' | 'loss' | 'draw';
}

interface StepMatchStats {
  totalQuestions: number;
  totalSteps: number;
  playerMarks: number;
  opponentMarks: number;
  totalPossibleMarks: number;
  accuracy: number;
  won: boolean;
}

interface QuestionReportRow {
  round_index: number;
  question_id: string;
  title: string;
  stem: string;
  p1_correct_parts: number;
  p1_total_parts: number;
  p2_correct_parts: number;
  p2_total_parts: number;
}

/** a = clean card, b = head-to-head, c = big headline. */
export type ResultsDesign = 'a' | 'b' | 'c' | 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6' | 'c7' | 'c8' | GaugeDesignId;

/** Rank progress style used by each big-headline variant. */
const C_VARIANTS: Partial<Record<ResultsDesign, RankVariant>> = {
  c1: 'ring', c2: 'pips', c3: 'arc', c4: 'ladder', c5: 'track', c6: 'badge', c7: 'gain', c8: 'steps',
};
/** These are big pictures, so they sit right under the headline. The flat ones sit under the rounds. */
const C_RANK_ON_TOP: RankVariant[] = ['ring', 'pips', 'arc', 'badge'];

interface PostMatchResultsProps {
  matchStats: MatchStats;
  userData: UserRankData;
  onContinue: () => void;
  onPlayAgain?: () => void;
  stepStats?: StepMatchStats;
  questionReport?: QuestionReportRow[];
  reportLoading?: boolean;
  isPlayer1?: boolean;
  isBotMatch?: boolean;
  botMinAccuracyPct?: number;
  challengeLabel?: string;
  design?: ResultsDesign;
}

type Outcome = 'win' | 'loss' | 'draw';

const EASE = [0.22, 1, 0.36, 1] as const;

const clampPct = (value: number): number => Math.max(0, Math.min(100, value));

const getProgressPct = (points: number, rank: Rank): number => {
  const range = Math.max(1, rank.maxPoints + 1 - rank.minPoints);
  return clampPct(((points - rank.minPoints) / range) * 100);
};

const formatSigned = (value: number): string =>
  value > 0 ? `+${value}` : value < 0 ? `\u2212${Math.abs(value)}` : '0';

const pct = (correct: number, total: number) => (total > 0 ? Math.floor((correct / total) * 100) : 0);

function useAnimatedNumber(from: number, to: number, active: boolean, duration = 1200) {
  const prefersReducedMotion = useReducedMotion();
  const [value, setValue] = useState(from);

  useEffect(() => {
    if (!active) {
      setValue(from);
      return;
    }
    if (prefersReducedMotion || from === to) {
      setValue(to);
      return;
    }
    let frame = 0;
    const startedAt = performance.now();
    const ease = (t: number) => 1 - Math.pow(1 - t, 4);
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      setValue(Math.round(from + (to - from) * ease(progress)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, duration, from, prefersReducedMotion, to]);

  return value;
}

/** One accent colour per result. A loss is calm rose, never harsh red. */
const TONES: Record<Outcome, { rgb: string; icon: LucideIcon; text: string; chip: string; bar: string }> = {
  win: { rgb: '52,211,153', icon: Trophy, text: 'text-emerald-300', chip: 'bg-emerald-400/12 text-emerald-300', bar: 'bg-emerald-400' },
  loss: { rgb: '251,113,133', icon: Target, text: 'text-rose-300', chip: 'bg-rose-400/12 text-rose-300', bar: 'bg-rose-400' },
  draw: { rgb: '125,211,252', icon: Handshake, text: 'text-sky-300', chip: 'bg-sky-400/12 text-sky-300', bar: 'bg-white/30' },
};

/* ------------------------------------------------------------------ */
/* Data shared by every design                                         */
/* ------------------------------------------------------------------ */

function useResultModel(props: PostMatchResultsProps, revealed: boolean) {
  const {
    matchStats, userData, stepStats, questionReport = [], isPlayer1 = false,
    isBotMatch = false, botMinAccuracyPct = 65, challengeLabel = 'Solo Challenge',
  } = props;

  const outcome: Outcome = matchStats.outcome ?? (matchStats.won ? 'win' : 'loss');

  const delta = matchStats.pointsEarned;
  const currentPoints = userData.currentPoints;
  const previousPoints = currentPoints - delta;
  const currentRank = getRankByPoints(currentPoints);
  const previousRank = getRankByPoints(previousPoints);
  const nextRank = getNextRank(currentRank);
  const rankChanged = currentRank.displayName !== previousRank.displayName;
  const promoted = rankChanged && delta > 0;
  const demoted = rankChanged && delta < 0;
  const progressNow = nextRank ? getProgressPct(currentPoints, currentRank) : 100;
  const progressBefore = !nextRank ? 100 : promoted ? 0 : demoted ? 100 : getProgressPct(previousPoints, currentRank);
  const pointsToNext = nextRank ? Math.max(0, nextRank.minPoints - currentPoints) : 0;
  const animatedPoints = useAnimatedNumber(previousPoints, currentPoints, revealed, 1400);

  const rounds = questionReport.map((row) => {
    const mine = isPlayer1
      ? { c: row.p1_correct_parts, t: row.p1_total_parts }
      : { c: row.p2_correct_parts, t: row.p2_total_parts };
    const theirs = isPlayer1
      ? { c: row.p2_correct_parts, t: row.p2_total_parts }
      : { c: row.p1_correct_parts, t: row.p1_total_parts };
    const result: Outcome = mine.c > theirs.c ? 'win' : mine.c < theirs.c ? 'loss' : 'draw';
    return { key: `${row.question_id}-${row.round_index}`, number: row.round_index + 1, title: row.title, mine, theirs, result };
  });

  const myAccuracy = pct(matchStats.correctAnswers, matchStats.totalQuestions);
  const oppTotal = rounds.reduce((sum, r) => sum + r.theirs.t, 0);
  const oppAccuracy = oppTotal > 0 ? pct(matchStats.opponentScore, oppTotal) : null;
  const roundsWon = rounds.filter((r) => r.result === 'win').length;
  const roundsLost = rounds.filter((r) => r.result === 'loss').length;

  const modeLabel = isBotMatch ? challengeLabel : stepStats ? 'Step battle' : 'Ranked match';
  const headline = isBotMatch
    ? matchStats.won ? 'Challenge cleared' : 'Not cleared'
    : outcome === 'win' ? 'You won' : outcome === 'loss' ? 'You lost' : 'Draw';

  return {
    outcome, tone: TONES[outcome], delta, currentPoints, previousPoints, currentRank, previousRank, nextRank, promoted, demoted,
    progressNow, progressBefore, pointsToNext, animatedPoints, rounds, myAccuracy, oppAccuracy,
    roundsWon, roundsLost, modeLabel, headline, isBotMatch, botMinAccuracyPct,
    myScore: matchStats.playerScore, oppScore: matchStats.opponentScore, myTotal: matchStats.totalQuestions,
    username: userData.username,
  };
}

type Model = ReturnType<typeof useResultModel>;

/* ------------------------------------------------------------------ */
/* Small shared pieces                                                 */
/* ------------------------------------------------------------------ */

function Backdrop({ rgb }: { rgb: string }) {
  return (
    <div
      className="pointer-events-none fixed inset-0"
      style={{ background: `radial-gradient(720px 420px at 50% -60px, rgba(${rgb},0.14), transparent 70%)` }}
    />
  );
}

function RankEmblem({ rank, className }: { rank: Rank; className?: string }) {
  return rank.imageUrl ? (
    <img src={rank.imageUrl} alt={rank.displayName} className={cn('object-contain', className)} />
  ) : (
    <span className={cn('grid place-items-center text-3xl', className)}>{rank.emoji}</span>
  );
}

function ProgressBar({ m, revealed, className }: { m: Model; revealed: boolean; className?: string }) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-white/[0.07]', className)}>
      <motion.div
        className="h-full rounded-full"
        style={{ background: m.currentRank.gradient }}
        initial={{ width: `${prefersReducedMotion ? m.progressNow : m.progressBefore}%` }}
        animate={{ width: `${revealed ? m.progressNow : m.progressBefore}%` }}
        transition={{ duration: prefersReducedMotion ? 0 : 1.3, ease: EASE }}
      />
    </div>
  );
}

function RankCard({ m, revealed }: { m: Model; revealed: boolean }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-5">
      <div className="flex items-center gap-4">
        <RankEmblem rank={m.currentRank} className="h-12 w-12 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-base font-semibold">{m.currentRank.displayName}</span>
            {m.promoted && <span className="rounded-full bg-emerald-400/12 px-2 py-0.5 text-xs font-medium text-emerald-300">Promoted</span>}
            {m.demoted && <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs font-medium text-white/60">Rank down</span>}
          </div>
          <div className="mt-0.5 text-sm tabular-nums text-white/50">{m.animatedPoints} RP</div>
        </div>
        <div className={cn('rounded-full px-3 py-1 text-sm font-semibold tabular-nums', m.tone.chip)}>
          {formatSigned(m.delta)} RP
        </div>
      </div>
      <ProgressBar m={m} revealed={revealed} className="mt-4" />
      <div className="mt-2 text-right text-xs text-white/45">
        {m.nextRank ? `${m.pointsToNext} RP to ${m.nextRank.displayName}` : 'Highest rank'}
      </div>
    </div>
  );
}

function RoundsList({ m, loading }: { m: Model; loading: boolean }) {
  if (loading) {
    return (
      <div className="space-y-1">
        {[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-white/[0.04]" />)}
      </div>
    );
  }
  if (m.rounds.length === 0) {
    return <div className="px-3 py-2 text-sm text-white/45">Round details aren't available for this match.</div>;
  }
  return (
    <div>
      <div className="flex justify-end gap-2 px-3 pb-1 text-xs text-white/35">
        <span className="w-9 text-center">You</span>
        <span className="w-9 text-center">Opp</span>
      </div>
      <ul className="max-h-[320px] overflow-y-auto">
        {m.rounds.map((round) => (
          <li key={round.key} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-white/[0.03]">
            <span className={cn('h-2 w-2 shrink-0 rounded-full', TONES[round.result].bar)} />
            <span className="w-5 shrink-0 text-sm tabular-nums text-white/40">{round.number}</span>
            <ScienceText text={round.title} className="block min-w-0 flex-1 truncate text-sm text-white/80" />
            <div className="flex shrink-0 gap-2 text-sm tabular-nums">
              <span className={cn('w-9 text-center', round.result === 'loss' ? 'text-white/45' : 'font-medium text-white')}>
                {round.mine.c}/{round.mine.t}
              </span>
              <span className={cn('w-9 text-center', round.result === 'win' ? 'text-white/40' : 'text-white/80')}>
                {round.theirs.c}/{round.theirs.t}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PrimaryButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 text-sm font-semibold text-slate-950 transition hover:bg-white/90"
    >
      {children}
    </button>
  );
}

function SecondaryButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-6 text-sm font-medium text-white/80 transition hover:bg-white/[0.08] hover:text-white"
    >
      {children}
    </button>
  );
}

function useRise() {
  const prefersReducedMotion = useReducedMotion();
  return (delay: number) => ({
    initial: prefersReducedMotion ? false : { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: prefersReducedMotion ? 0 : 0.5, delay: prefersReducedMotion ? 0 : delay, ease: EASE },
  });
}

function scoreClass(m: Model, mine: boolean) {
  if (m.outcome === 'draw') return 'text-white';
  return mine === (m.outcome === 'win') ? 'text-white' : 'text-white/35';
}

/* ------------------------------------------------------------------ */
/* A. Clean card                                                       */
/* ------------------------------------------------------------------ */

function DesignA({ m, props, revealed }: { m: Model; props: PostMatchResultsProps; revealed: boolean }) {
  const rise = useRise();
  const [showReview, setShowReview] = useState(false);
  const reviewRef = useRef<HTMLDivElement>(null);
  const Icon = m.tone.icon;

  const toggleReview = () => {
    if (!showReview) setTimeout(() => reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    setShowReview(!showReview);
  };

  return (
    <main className="relative mx-auto flex w-full max-w-[520px] flex-col gap-4">
      <motion.section {...rise(0)} className="flex flex-col items-center pb-2 text-center">
        <div
          className="grid h-14 w-14 place-items-center rounded-full"
          style={{ background: `rgba(${m.tone.rgb},0.12)`, boxShadow: `inset 0 0 0 1px rgba(${m.tone.rgb},0.25)` }}
        >
          <Icon size={26} strokeWidth={1.75} className={m.tone.text} />
        </div>
        <div className="mt-4 text-sm text-white/50">{m.modeLabel}</div>
        <h1 className="mt-1 text-4xl font-semibold tracking-tight md:text-5xl">{m.headline}</h1>
        {m.isBotMatch ? (
          <p className="mt-3 text-base text-white/60">{m.myAccuracy}% accuracy, {m.botMinAccuracyPct}% needed</p>
        ) : (
          <>
            <div className="mt-5 flex items-baseline gap-3 text-5xl font-semibold tabular-nums tracking-tight">
              <span className={scoreClass(m, true)}>{m.myScore}</span>
              <span className="text-3xl font-light text-white/25">–</span>
              <span className={scoreClass(m, false)}>{m.oppScore}</span>
            </div>
            <div className="mt-2 text-sm text-white/40">correct answers, you vs opponent</div>
          </>
        )}
      </motion.section>

      <motion.div {...rise(0.15)}>
        <RankCard m={m} revealed={revealed} />
      </motion.div>

      <motion.div {...rise(0.25)} className="grid grid-cols-2 gap-3 pt-1">
        {m.isBotMatch ? (
          <SecondaryButton onClick={props.onContinue}>Continue <ArrowRight size={16} /></SecondaryButton>
        ) : (
          <SecondaryButton onClick={toggleReview}>
            Review <ChevronDown size={16} className={cn('transition-transform', showReview && 'rotate-180')} />
          </SecondaryButton>
        )}
        <PrimaryButton onClick={props.onPlayAgain ?? props.onContinue}>
          <RotateCcw size={16} /> Play again
        </PrimaryButton>
      </motion.div>

      {!m.isBotMatch && (
        <>
          {showReview && (
            <motion.div
              ref={reviewRef}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: EASE }}
              className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-2 pt-4"
            >
              <div className="mb-1 flex items-center justify-between px-3">
                <span className="text-sm font-medium text-white/70">Rounds</span>
                <span className="text-xs text-white/40">{m.myAccuracy}% accuracy</span>
              </div>
              <RoundsList m={m} loading={!!props.reportLoading} />
            </motion.div>
          )}
          <motion.button {...rise(0.3)} type="button" onClick={props.onContinue} className="mx-auto mt-1 text-sm text-white/45 hover:text-white/80">
            Back to lobby
          </motion.button>
        </>
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* B. Head-to-head                                                     */
/* ------------------------------------------------------------------ */

function Avatar({ label, highlight, rgb }: { label: string; highlight: boolean; rgb: string }) {
  return (
    <div
      className="grid h-16 w-16 place-items-center rounded-full bg-white/[0.06] text-xl font-semibold text-white/85"
      style={
        highlight
          ? { boxShadow: `0 0 0 2px rgba(${rgb},0.9), 0 0 24px rgba(${rgb},0.25)` }
          : { boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)' }
      }
    >
      {label}
    </div>
  );
}

function CompareRow({ label, mine, theirs, mineBetter }: { label: string; mine: string; theirs: string; mineBetter: boolean | null }) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 py-3.5">
      <span className={cn('text-right text-base tabular-nums', mineBetter === false ? 'text-white/45' : 'font-semibold text-white')}>{mine}</span>
      <span className="w-32 text-center text-sm text-white/45">{label}</span>
      <span className={cn('text-left text-base tabular-nums', mineBetter === true ? 'text-white/45' : 'font-semibold text-white')}>{theirs}</span>
    </div>
  );
}

function DesignB({ m, props, revealed }: { m: Model; props: PostMatchResultsProps; revealed: boolean }) {
  const rise = useRise();
  const youWon = m.outcome === 'win';
  const theyWon = m.outcome === 'loss';
  const initial = (m.username?.trim()[0] ?? 'Y').toUpperCase();
  const better = (a: number, b: number): boolean | null => (a === b ? null : a > b);

  return (
    <main className="relative mx-auto flex w-full max-w-[560px] flex-col gap-4">
      <motion.div {...rise(0)} className="text-center">
        <div className="text-sm text-white/50">{m.modeLabel}</div>
        <h1 className="mt-1 text-4xl font-semibold tracking-tight md:text-5xl">{m.headline}</h1>
      </motion.div>

      <motion.section {...rise(0.1)} className="rounded-2xl border border-white/[0.07] bg-white/[0.03]">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 pb-5 pt-6">
          <div className="flex flex-col items-center gap-2">
            <Avatar label={initial} highlight={youWon} rgb={m.tone.rgb} />
            <div className="text-sm font-medium">You</div>
            {youWon && <div className={cn('rounded-full px-2 py-0.5 text-xs font-medium', m.tone.chip)}>Winner</div>}
          </div>
          <div className="flex items-baseline gap-3 text-5xl font-semibold tabular-nums tracking-tight">
            <span className={scoreClass(m, true)}>{m.isBotMatch ? `${m.myAccuracy}%` : m.myScore}</span>
            {!m.isBotMatch && (
              <>
                <span className="text-3xl font-light text-white/25">–</span>
                <span className={scoreClass(m, false)}>{m.oppScore}</span>
              </>
            )}
          </div>
          <div className="flex flex-col items-center gap-2">
            <Avatar label={m.isBotMatch ? 'AI' : '?'} highlight={theyWon && !m.isBotMatch} rgb={m.tone.rgb} />
            <div className="text-sm font-medium text-white/80">{m.isBotMatch ? 'Target' : 'Opponent'}</div>
            {theyWon && !m.isBotMatch && <div className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs font-medium text-white/60">Winner</div>}
          </div>
        </div>

        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {m.isBotMatch ? (
            <CompareRow label="Accuracy" mine={`${m.myAccuracy}%`} theirs={`${m.botMinAccuracyPct}%`} mineBetter={m.myAccuracy >= m.botMinAccuracyPct} />
          ) : (
            <>
              <CompareRow label="Correct answers" mine={String(m.myScore)} theirs={String(m.oppScore)} mineBetter={better(m.myScore, m.oppScore)} />
              <CompareRow
                label="Accuracy"
                mine={`${m.myAccuracy}%`}
                theirs={m.oppAccuracy === null ? '\u2013' : `${m.oppAccuracy}%`}
                mineBetter={m.oppAccuracy === null ? null : better(m.myAccuracy, m.oppAccuracy)}
              />
              {m.rounds.length > 0 && (
                <CompareRow label="Rounds won" mine={String(m.roundsWon)} theirs={String(m.roundsLost)} mineBetter={better(m.roundsWon, m.roundsLost)} />
              )}
            </>
          )}
        </div>

        <div className="border-t border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-3">
            <RankEmblem rank={m.currentRank} className="h-9 w-9 shrink-0" />
            <div className="min-w-0 flex-1 text-sm">
              <span className="font-medium">{m.currentRank.displayName}</span>
              <span className="text-white/45"> · {m.animatedPoints} RP</span>
            </div>
            <span className={cn('rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums', m.tone.chip)}>{formatSigned(m.delta)} RP</span>
          </div>
          <ProgressBar m={m} revealed={revealed} className="mt-3" />
          <div className="mt-2 text-right text-xs text-white/45">
            {m.promoted ? 'Promoted · ' : ''}
            {m.nextRank ? `${m.pointsToNext} RP to ${m.nextRank.displayName}` : 'Highest rank'}
          </div>
        </div>
      </motion.section>

      <motion.div {...rise(0.2)} className="grid grid-cols-2 gap-3 pt-1">
        <SecondaryButton onClick={props.onContinue}>Continue <ArrowRight size={16} /></SecondaryButton>
        <PrimaryButton onClick={props.onPlayAgain ?? props.onContinue}><RotateCcw size={16} /> Play again</PrimaryButton>
      </motion.div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* C. Big headline                                                     */
/* ------------------------------------------------------------------ */

function DesignC({ m, props, revealed, variant }: { m: Model; props: PostMatchResultsProps; revealed: boolean; variant?: RankVariant }) {
  const rise = useRise();
  const prefersReducedMotion = useReducedMotion();
  const RankPart = variant ? RANK_VARIANTS[variant] : null;
  const rankOnTop = !!variant && C_RANK_ON_TOP.includes(variant);
  const rankView: RankView = {
    current: m.currentRank, previous: m.previousRank, next: m.nextRank, points: m.currentPoints,
    previousPoints: m.previousPoints, delta: m.delta, progressNow: m.progressNow, progressBefore: m.progressBefore,
    pointsToNext: m.pointsToNext, promoted: m.promoted, demoted: m.demoted, revealed,
    toneRgb: m.tone.rgb, toneText: m.tone.text,
  };

  return (
    <main className="relative mx-auto flex min-h-[calc(100vh-8rem)] w-full max-w-[640px] flex-col justify-center">
      <motion.div {...rise(0)} className="text-center text-sm text-white/45">{m.modeLabel}</motion.div>

      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.7, ease: EASE }}
        className="mt-2 flex items-baseline justify-center gap-4 font-semibold tabular-nums leading-none tracking-tighter"
      >
        {m.isBotMatch ? (
          <span className="text-[7rem] md:text-[10rem]">{m.myAccuracy}%</span>
        ) : (
          <>
            <span className={cn('text-[7rem] md:text-[10rem]', scoreClass(m, true))}>{m.myScore}</span>
            <span className="text-6xl font-extralight text-white/20 md:text-8xl">–</span>
            <span className={cn('text-[7rem] md:text-[10rem]', scoreClass(m, false))}>{m.oppScore}</span>
          </>
        )}
      </motion.div>

      <motion.div {...rise(0.2)} className="mt-4 text-center text-xl md:text-2xl">
        <span className="font-semibold">{m.headline}.</span>{' '}
        <span className={cn('font-semibold tabular-nums', m.tone.text)}>{formatSigned(m.delta)} RP</span>
        {m.isBotMatch && <span className="text-white/45"> · {m.botMinAccuracyPct}% needed</span>}
      </motion.div>

      {RankPart && rankOnTop && (
        <motion.div {...rise(0.3)} className="mt-8">
          <RankPart v={rankView} />
        </motion.div>
      )}

      {m.rounds.length > 0 && (
        <motion.div {...rise(0.3)} className="mx-auto mt-8 w-full max-w-[420px]">
          <div className="flex gap-1.5">
            {m.rounds.map((round, i) => (
              <motion.div
                key={round.key}
                title={`Round ${round.number}: ${round.mine.c}/${round.mine.t} vs ${round.theirs.c}/${round.theirs.t}`}
                initial={prefersReducedMotion ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.35, delay: prefersReducedMotion ? 0 : 0.45 + i * 0.07, ease: EASE }}
                className={cn('h-9 flex-1 origin-bottom rounded-md', TONES[round.result].bar, round.result === 'loss' && 'opacity-80')}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-white/40">
            <span>Round 1</span>
            <span>{m.roundsWon} won · {m.roundsLost} lost</span>
            <span>Round {m.rounds.length}</span>
          </div>
        </motion.div>
      )}

      {RankPart && !rankOnTop && (
        <motion.div {...rise(0.4)} className="mt-9">
          <RankPart v={rankView} />
        </motion.div>
      )}

      {!RankPart && (
      <motion.div {...rise(0.4)} className="mx-auto mt-8 w-full max-w-[420px]">
        <div className="flex items-center justify-center gap-2 text-sm text-white/70">
          <RankEmblem rank={m.currentRank} className="h-6 w-6" />
          <span>
            <span className="font-medium text-white">{m.currentRank.displayName}</span>
            {m.promoted && <span className="text-emerald-300"> (promoted)</span>}
            , {m.nextRank ? `${m.pointsToNext} RP to ${m.nextRank.displayName}` : 'highest rank'}
          </span>
        </div>
        <ProgressBar m={m} revealed={revealed} className="mt-3" />
      </motion.div>
      )}

      <motion.div {...rise(0.5)} className="mx-auto mt-10 grid w-full max-w-[420px] grid-cols-2 gap-3">
        <SecondaryButton onClick={props.onContinue}>Continue <ArrowRight size={16} /></SecondaryButton>
        <PrimaryButton onClick={props.onPlayAgain ?? props.onContinue}><RotateCcw size={16} /> Play again</PrimaryButton>
      </motion.div>
    </main>
  );
}

/* ------------------------------------------------------------------ */

const PostMatchResults: React.FC<PostMatchResultsProps> = (props) => {
  const prefersReducedMotion = useReducedMotion();
  const [revealed, setRevealed] = useState(!!prefersReducedMotion);

  useEffect(() => {
    if (prefersReducedMotion) {
      setRevealed(true);
      return;
    }
    const timer = setTimeout(() => setRevealed(true), 500);
    return () => clearTimeout(timer);
  }, [prefersReducedMotion]);

  const m = useResultModel(props, revealed);
  const design = props.design ?? 'a';

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0b0d12] px-4 py-10 font-sans text-white antialiased md:py-16">
      <Backdrop rgb={m.tone.rgb} />
      {design in GAUGE_STYLES ? (
        <GaugeDesign
          id={design as GaugeDesignId}
          m={m}
          revealed={revealed}
          actions={
            <>
              <SecondaryButton onClick={props.onContinue}>Continue <ArrowRight size={16} /></SecondaryButton>
              <PrimaryButton onClick={props.onPlayAgain ?? props.onContinue}><RotateCcw size={16} /> Play again</PrimaryButton>
            </>
          }
        />
      ) : design === 'b' ? (
        <DesignB m={m} props={props} revealed={revealed} />
      ) : design === 'c' || C_VARIANTS[design] ? (
        <DesignC m={m} props={props} revealed={revealed} variant={C_VARIANTS[design]} />
      ) : (
        <DesignA m={m} props={props} revealed={revealed} />
      )}
    </div>
  );
};

export default PostMatchResults;
