import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { ScienceText } from '@/components/chem/ScienceText';
import { Rank, UserRankData, getNextRank, getRankByPoints } from '@/types/ranking';
import { ResultsPatternBackground } from '@/components/ResultsPatternBackground';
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

const DISPLAY_FONT = { fontFamily: "'Orbitron', sans-serif" } as const;
const LABEL_FONT = { fontFamily: "'Exo 2', 'Inter', sans-serif" } as const;
const EASE = [0.22, 1, 0.36, 1] as const;

const clampPct = (value: number): number => Math.max(0, Math.min(100, value));

const getProgressPct = (points: number, rank: Rank): number => {
  const range = Math.max(1, rank.maxPoints + 1 - rank.minPoints);
  return clampPct(((points - rank.minPoints) / range) * 100);
};

const formatSigned = (value: number): string => (value > 0 ? `+${value}` : value < 0 ? `\u2212${Math.abs(value)}` : '0');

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

/** Colours for each result. Loss stays calm: cool slate with a muted rose accent. */
const TONES: Record<Outcome, {
  title: string;
  titleGlow: string;
  accent: string;
  accentSoft: string;
  delta: string;
  line: string;
  primaryButton: string;
}> = {
  win: {
    title: 'text-amber-200',
    titleGlow: '0 0 48px rgba(250,204,21,0.35), 0 0 120px rgba(250,204,21,0.15)',
    accent: 'text-emerald-300',
    accentSoft: 'bg-emerald-400/10 border-emerald-300/25',
    delta: 'text-emerald-300',
    line: 'from-transparent via-amber-200/60 to-transparent',
    primaryButton: 'bg-amber-300 text-slate-950 hover:bg-amber-200',
  },
  loss: {
    title: 'text-slate-200',
    titleGlow: '0 0 40px rgba(244,63,94,0.22)',
    accent: 'text-rose-300',
    accentSoft: 'bg-rose-400/10 border-rose-300/20',
    delta: 'text-rose-300',
    line: 'from-transparent via-rose-300/50 to-transparent',
    primaryButton: 'bg-slate-100 text-slate-950 hover:bg-white',
  },
  draw: {
    title: 'text-sky-100',
    titleGlow: '0 0 44px rgba(56,189,248,0.25)',
    accent: 'text-sky-300',
    accentSoft: 'bg-sky-400/10 border-sky-300/20',
    delta: 'text-sky-300',
    line: 'from-transparent via-sky-200/50 to-transparent',
    primaryButton: 'bg-sky-200 text-slate-950 hover:bg-sky-100',
  },
};

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-3xl border border-white/[0.08] bg-[#070a14]/75 backdrop-blur-xl shadow-[0_30px_80px_rgba(0,0,0,0.45)]',
        className,
      )}
    >
      {children}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/40" style={LABEL_FONT}>
      {children}
    </div>
  );
}

function RankEmblem({ rank, className }: { rank: Rank; className?: string }) {
  return rank.imageUrl ? (
    <img src={rank.imageUrl} alt={rank.displayName} className={cn('object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.5)]', className)} />
  ) : (
    <span className={cn('grid place-items-center text-4xl', className)}>{rank.emoji}</span>
  );
}

const PostMatchResults: React.FC<PostMatchResultsProps> = ({
  matchStats,
  userData,
  onContinue,
  onPlayAgain,
  stepStats,
  questionReport = [],
  reportLoading = false,
  isPlayer1 = false,
  isBotMatch = false,
  botMinAccuracyPct = 65,
  challengeLabel = 'Solo Challenge',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [revealed, setRevealed] = useState(!!prefersReducedMotion);

  useEffect(() => {
    if (prefersReducedMotion) {
      setRevealed(true);
      return;
    }
    const timer = setTimeout(() => setRevealed(true), 450);
    return () => clearTimeout(timer);
  }, [prefersReducedMotion]);

  const outcome: Outcome = matchStats.outcome ?? (matchStats.won ? 'win' : 'loss');
  const tone = TONES[outcome];

  // --- Rank math ---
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
  const progressBefore = !nextRank
    ? 100
    : promoted
      ? 0
      : demoted
        ? 100
        : getProgressPct(previousPoints, currentRank);
  const pointsToNext = nextRank ? Math.max(0, nextRank.minPoints - currentPoints) : 0;

  const animatedDelta = useAnimatedNumber(0, delta, revealed, 900);
  const animatedPoints = useAnimatedNumber(previousPoints, currentPoints, revealed, 1400);

  // --- Match numbers ---
  const accuracy = matchStats.totalQuestions > 0
    ? Math.floor((matchStats.correctAnswers / matchStats.totalQuestions) * 100)
    : 0;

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

  const title = isBotMatch
    ? matchStats.won ? 'Cleared' : 'Not cleared'
    : outcome === 'win' ? 'Victory' : outcome === 'loss' ? 'Defeat' : 'Draw';
  const modeLabel = isBotMatch ? challengeLabel : stepStats ? 'Step battle' : 'Ranked match';

  const reveal = (delay: number) => ({
    initial: prefersReducedMotion ? false : { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: prefersReducedMotion ? 0 : 0.6, delay: prefersReducedMotion ? 0 : delay, ease: EASE },
  });

  const winnerScoreClass = (mine: boolean) => {
    if (outcome === 'draw') return 'text-white';
    const mineWon = outcome === 'win';
    return mine === mineWon ? 'text-white' : 'text-white/35';
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden px-4 pb-16 pt-10 text-white md:pt-16">
      <ResultsPatternBackground outcome={outcome} />
      {/* Calm the busy pattern behind the content column so the result reads first. */}
      <div
        className="pointer-events-none fixed inset-0 -z-[5]"
        style={{ background: 'radial-gradient(620px 900px at 50% 40%, rgba(2,3,10,0.72) 0%, rgba(2,3,10,0.35) 60%, transparent 100%)' }}
      />

      <main className="relative z-10 mx-auto flex w-full max-w-[720px] flex-col gap-5">
        {/* ---------- Result ---------- */}
        <section className="flex flex-col items-center text-center">
          <motion.div {...reveal(0)} className="text-xs font-semibold uppercase tracking-[0.4em] text-white/45" style={LABEL_FONT}>
            {modeLabel}
          </motion.div>

          <motion.h1
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 1.08, letterSpacing: '0.3em' }}
            animate={{ opacity: 1, scale: 1, letterSpacing: '0.08em' }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.8, delay: prefersReducedMotion ? 0 : 0.08, ease: EASE }}
            className={cn('mt-3 text-[2.75rem] font-black uppercase leading-none sm:text-7xl md:text-8xl', tone.title)}
            style={{ ...DISPLAY_FONT, textShadow: tone.titleGlow }}
          >
            {title}
          </motion.h1>

          <motion.div {...reveal(0.25)} className={cn('mt-6 h-px w-48 bg-gradient-to-r', tone.line)} />

          {isBotMatch ? (
            <motion.div {...reveal(0.3)} className="mt-6 flex items-end gap-8">
              <div>
                <div className="text-6xl font-black tabular-nums md:text-7xl" style={DISPLAY_FONT}>{accuracy}%</div>
                <div className="mt-2 text-xs uppercase tracking-[0.24em] text-white/45" style={LABEL_FONT}>Your accuracy</div>
              </div>
              <div className="pb-1">
                <div className="text-3xl font-bold tabular-nums text-white/40" style={DISPLAY_FONT}>{botMinAccuracyPct}%</div>
                <div className="mt-2 text-xs uppercase tracking-[0.24em] text-white/35" style={LABEL_FONT}>Needed</div>
              </div>
            </motion.div>
          ) : (
            <motion.div {...reveal(0.3)} className="mt-6">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-5 md:gap-8">
                <div className="text-right">
                  <div className={cn('text-6xl font-black tabular-nums md:text-7xl', winnerScoreClass(true))} style={DISPLAY_FONT}>
                    {matchStats.playerScore}
                  </div>
                  <div className="mt-2 text-xs uppercase tracking-[0.28em] text-white/50" style={LABEL_FONT}>You</div>
                </div>
                <div className="pb-6 text-2xl text-white/25" style={DISPLAY_FONT}>:</div>
                <div className="text-left">
                  <div className={cn('text-6xl font-black tabular-nums md:text-7xl', winnerScoreClass(false))} style={DISPLAY_FONT}>
                    {matchStats.opponentScore}
                  </div>
                  <div className="mt-2 text-xs uppercase tracking-[0.28em] text-white/50" style={LABEL_FONT}>Opponent</div>
                </div>
              </div>
              <div className="mt-3 text-xs text-white/40">Correct answers</div>
            </motion.div>
          )}
        </section>

        {/* ---------- Rank ---------- */}
        <motion.div {...reveal(0.45)}>
          <Panel className="p-5 md:p-6">
            <div className="flex items-center gap-4 md:gap-5">
              {promoted ? (
                <div className="flex shrink-0 items-center gap-2">
                  <RankEmblem rank={previousRank} className="h-10 w-10 opacity-50 grayscale-[40%] md:h-12 md:w-12" />
                  <ArrowRight size={16} className="text-white/30" />
                  <motion.div
                    initial={prefersReducedMotion ? false : { scale: 0.6, opacity: 0 }}
                    animate={revealed ? { scale: 1, opacity: 1 } : {}}
                    transition={{ type: 'spring', stiffness: 220, damping: 14, delay: 0.5 }}
                  >
                    <RankEmblem rank={currentRank} className="h-16 w-16 md:h-20 md:w-20" />
                  </motion.div>
                </div>
              ) : (
                <RankEmblem rank={currentRank} className="h-16 w-16 shrink-0 md:h-20 md:w-20" />
              )}

              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/40" style={LABEL_FONT}>
                  {promoted ? 'Promoted' : demoted ? 'Rank down' : 'Rank'}
                </div>
                <div className="mt-1 truncate text-2xl font-bold md:text-3xl" style={{ ...DISPLAY_FONT, color: currentRank.color }}>
                  {currentRank.displayName}
                </div>
                <div className="mt-1 text-sm tabular-nums text-white/55">{animatedPoints} RP</div>
              </div>

              <div className="text-right">
                <div className={cn('text-4xl font-black tabular-nums md:text-5xl', tone.delta)} style={DISPLAY_FONT}>
                  {formatSigned(animatedDelta)}
                </div>
                <div className="mt-1 text-xs uppercase tracking-[0.2em] text-white/40" style={LABEL_FONT}>RP</div>
              </div>
            </div>

            <div className="mt-5">
              <div className="relative h-2.5 overflow-hidden rounded-full bg-white/[0.07]">
                <motion.div
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{ background: currentRank.gradient, boxShadow: `0 0 18px ${currentRank.glowColor}` }}
                  initial={{ width: `${prefersReducedMotion ? progressNow : progressBefore}%` }}
                  animate={{ width: `${revealed ? progressNow : progressBefore}%` }}
                  transition={{ duration: prefersReducedMotion ? 0 : 1.4, delay: prefersReducedMotion ? 0 : 0.2, ease: EASE }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs text-white/45">
                <span>{currentRank.displayName}</span>
                <span className="font-medium text-white/75">
                  {nextRank ? `${pointsToNext} RP to ${nextRank.displayName}` : 'Top rank'}
                </span>
              </div>
            </div>
          </Panel>
        </motion.div>

        {/* ---------- Breakdown ---------- */}
        <motion.div {...reveal(0.6)}>
          <Panel className="overflow-hidden">
            <div className="grid grid-cols-3 divide-x divide-white/[0.07] border-b border-white/[0.07]">
              {[
                { label: 'Accuracy', value: `${accuracy}%` },
                { label: 'Correct', value: `${matchStats.correctAnswers}/${matchStats.totalQuestions}` },
                isBotMatch
                  ? { label: 'Needed', value: `${botMinAccuracyPct}%` }
                  : stepStats
                    ? { label: 'Marks', value: `${stepStats.playerMarks}/${stepStats.totalPossibleMarks}` }
                    : { label: 'Rounds', value: rounds.length > 0 ? String(rounds.length) : '\u2013' },
              ].map((stat) => (
                <div key={stat.label} className="px-4 py-4 text-center md:py-5">
                  <div className="text-xl font-bold tabular-nums md:text-2xl" style={DISPLAY_FONT}>{stat.value}</div>
                  <div className="mt-1 text-[11px] uppercase tracking-[0.22em] text-white/40" style={LABEL_FONT}>{stat.label}</div>
                </div>
              ))}
            </div>

            {!isBotMatch && (
              <div className="p-3 md:p-4">
                <div className="flex items-center justify-between px-2 pb-2 pt-1">
                  <SectionLabel>Rounds</SectionLabel>
                  {rounds.length > 0 && (
                    <div className="flex gap-6 pr-1 text-[11px] uppercase tracking-[0.2em] text-white/35" style={LABEL_FONT}>
                      <span className="w-10 text-center">You</span>
                      <span className="w-10 text-center">Opp</span>
                    </div>
                  )}
                </div>

                {reportLoading ? (
                  <div className="space-y-1.5">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="h-12 animate-pulse rounded-2xl bg-white/[0.04]" />
                    ))}
                  </div>
                ) : rounds.length === 0 ? (
                  <div className="px-2 py-4 text-sm text-white/45">Round details aren't available for this match.</div>
                ) : (
                  <ul className="max-h-[340px] space-y-1 overflow-y-auto">
                    {rounds.map((round) => (
                      <li
                        key={round.key}
                        className="flex items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors hover:bg-white/[0.03]"
                      >
                        <span
                          className={cn(
                            'grid h-8 w-8 shrink-0 place-items-center rounded-xl border text-xs font-bold tabular-nums',
                            round.result === 'win'
                              ? 'border-emerald-300/30 bg-emerald-400/10 text-emerald-200'
                              : round.result === 'loss'
                                ? 'border-rose-300/25 bg-rose-400/10 text-rose-200'
                                : 'border-white/10 bg-white/[0.04] text-white/60',
                          )}
                          style={DISPLAY_FONT}
                          title={round.result === 'win' ? 'Round won' : round.result === 'loss' ? 'Round lost' : 'Round even'}
                        >
                          {round.number}
                        </span>
                        <ScienceText text={round.title} className="block min-w-0 flex-1 truncate text-sm text-white/80" />
                        <div className="flex shrink-0 gap-6 pr-1 text-sm tabular-nums">
                          <span className={cn('w-10 text-center font-semibold', round.result === 'loss' ? 'text-white/45' : 'text-white')}>
                            {round.mine.c}/{round.mine.t}
                          </span>
                          <span className={cn('w-10 text-center', round.result === 'win' ? 'text-white/40' : 'text-white/80')}>
                            {round.theirs.c}/{round.theirs.t}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Panel>
        </motion.div>

        {/* ---------- Actions ---------- */}
        <motion.div {...reveal(0.75)} className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/12 bg-white/[0.05] px-8 py-4 text-sm font-semibold uppercase tracking-[0.22em] text-white/80 transition hover:bg-white/10 hover:text-white"
            style={LABEL_FONT}
          >
            Continue
            <ArrowRight size={16} />
          </button>
          {onPlayAgain ? (
            <button
              type="button"
              onClick={onPlayAgain}
              className={cn(
                'inline-flex items-center justify-center gap-2 rounded-2xl px-9 py-4 text-sm font-bold uppercase tracking-[0.22em] transition hover:-translate-y-0.5',
                tone.primaryButton,
              )}
              style={LABEL_FONT}
            >
              <RotateCcw size={16} />
              Play again
            </button>
          ) : null}
        </motion.div>
      </main>
    </div>
  );
};

export default PostMatchResults;
