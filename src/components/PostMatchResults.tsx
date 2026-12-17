import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { Rank, UserRankData, getNextRank, getRankByPoints } from '@/types/ranking';
import { cn } from '@/lib/utils';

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
const TONES: Record<Outcome, { rgb: string; text: string; bar: string }> = {
  win: { rgb: '52,211,153', text: 'text-emerald-300', bar: 'bg-emerald-400' },
  loss: { rgb: '251,113,133', text: 'text-rose-300', bar: 'bg-rose-400' },
  draw: { rgb: '125,211,252', text: 'text-sky-300', bar: 'bg-white/30' },
};

/* ------------------------------------------------------------------ */
/* Data for the screen                                                  */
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
  const animatedDelta = useAnimatedNumber(0, delta, revealed, 900);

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
  const roundsWon = rounds.filter((r) => r.result === 'win').length;
  const roundsLost = rounds.filter((r) => r.result === 'loss').length;

  const modeLabel = isBotMatch ? challengeLabel : stepStats ? 'Step battle' : 'Ranked match';
  const headline = isBotMatch
    ? matchStats.won ? 'Challenge cleared' : 'Not cleared'
    : outcome === 'win' ? 'You won' : outcome === 'loss' ? 'You lost' : 'Draw';

  return {
    outcome, tone: TONES[outcome], delta, currentPoints, currentRank, nextRank, promoted, demoted,
    progressNow, progressBefore, pointsToNext, animatedDelta, rounds, myAccuracy,
    roundsWon, roundsLost, modeLabel, headline, isBotMatch, botMinAccuracyPct,
    myScore: matchStats.playerScore, oppScore: matchStats.opponentScore,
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
/* Big headline layout                                                 */
/* ------------------------------------------------------------------ */

function BigHeadline({ m, props, revealed }: { m: Model; props: PostMatchResultsProps; revealed: boolean }) {
  const rise = useRise();
  const prefersReducedMotion = useReducedMotion();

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
        <span className={cn('font-semibold tabular-nums', m.tone.text)}>{formatSigned(m.animatedDelta)} RP</span>
        {m.isBotMatch && <span className="text-white/45"> · {m.botMinAccuracyPct}% needed</span>}
      </motion.div>

      {props.reportLoading && m.rounds.length === 0 && (
        <div className="mx-auto mt-8 flex w-full max-w-[420px] gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-9 flex-1 animate-pulse rounded-md bg-white/[0.06]" />)}
        </div>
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

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0b0d12] px-4 py-10 font-sans text-white antialiased md:py-16">
      <Backdrop rgb={m.tone.rgb} />
      <BigHeadline m={m} props={props} revealed={revealed} />
    </div>
  );
};

export default PostMatchResults;
