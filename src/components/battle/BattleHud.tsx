import { useRef } from 'react';
import { Check } from 'lucide-react';
import type { RankName } from '@/types/ranking';
import { RANKS } from '@/types/ranking';

/** Battle screen pieces in the home-screen style: top bar, player sides and the round timer. */

const SKY = '#55c7ff';
const ORANGE = '#fb923c';
const LIME = '#a3e635';

function rankImage(rank: RankName): string | undefined {
  return RANKS.find((r) => r.tier === rank.tier)?.imageUrl;
}

export function BattleTopBar({
  roundNumber,
  totalRounds,
  subtitle,
  onLeave,
}: {
  roundNumber: number;
  totalRounds: number;
  subtitle: string;
  onLeave: () => void;
}) {
  const rounds = Array.from({ length: totalRounds }, (_, i) => i + 1);
  return (
    <header className="relative z-20 flex items-center justify-between gap-4 px-4 pt-4 md:px-10 md:pt-5 shrink-0">
      <div className="flex items-center gap-3 min-w-0 md:min-w-[240px]">
        <img src="/brand/mascot.png" alt="" className="h-9 w-9 md:h-10 md:w-10 object-contain" />
        <div className="leading-tight min-w-0">
          <div className="font-bold text-sm md:text-[15px]">BattleNerds</div>
          <div className="text-xs text-white/60 truncate">{subtitle}</div>
        </div>
      </div>

      <ol className="hidden md:flex items-center gap-2.5" aria-label="Rounds">
        {rounds.map((n) => {
          const done = n < roundNumber;
          const now = n === roundNumber;
          return (
            <li key={n} className="flex items-center gap-2.5">
              <span
                className="flex items-center gap-[7px] text-xs font-semibold"
                style={{ color: now ? '#ffffff' : done ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.4)' }}
                aria-current={now ? 'step' : undefined}
              >
                {done ? (
                  <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full" style={{ background: SKY }}>
                    <Check className="h-3 w-3 text-[#071229]" strokeWidth={3} />
                  </span>
                ) : now ? (
                  <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full border-2" style={{ borderColor: LIME }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: LIME }} />
                  </span>
                ) : (
                  <span className="h-[18px] w-[18px] rounded-full border-2 border-white/20" />
                )}
                R{n}
              </span>
              {n < totalRounds && <span className="h-px w-[22px] bg-white/20" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>

      <div className="flex justify-end md:min-w-[240px]">
        <button
          type="button"
          onClick={onLeave}
          className="h-11 rounded-2xl border border-white/[0.12] bg-white/[0.06] px-4 text-[13px] font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
        >
          Leave
        </button>
      </div>
    </header>
  );
}

export function BattlePlayerSide({
  name,
  rank,
  score,
  color,
  align,
  label = 'ROUNDS',
}: {
  name: string;
  rank: RankName;
  score: number;
  color: string;
  align: 'start' | 'end';
  label?: string;
}) {
  const img = rankImage(rank);
  const rankLabel = `${rank.tier} ${rank.subRank}`;
  const end = align === 'end';
  return (
    <div className={`flex flex-col gap-4 ${end ? 'items-end text-right' : 'items-start text-left'}`}>
      {img ? (
        <img
          src={img}
          alt={`${rankLabel} rank`}
          title={rankLabel}
          className="h-24 w-24 rounded-full object-cover"
          style={{ filter: 'drop-shadow(0 10px 22px rgba(0,0,0,.55))' }}
        />
      ) : (
        <div className="h-24 w-24 rounded-full bg-white/10" title={rankLabel} />
      )}
      <div className="max-w-full truncate text-2xl font-extrabold tracking-tight">{name}</div>
      <div
        className="text-[120px] font-extrabold leading-[0.85] tracking-[-0.04em] tabular-nums"
        style={{ color }}
        aria-label={`${name}: ${score} ${label.toLowerCase()}`}
      >
        {score}
      </div>
      <div className="-mt-1.5 text-xs tracking-[0.14em] text-white/50">{label}</div>
    </div>
  );
}

/** Compact version for phones, where the sides don't fit next to the paper. */
export function BattlePlayersCompact({
  me,
  opp,
}: {
  me: { name: string; rank: RankName; score: number };
  opp: { name: string; rank: RankName; score: number };
}) {
  const Item = ({ p, color, end }: { p: typeof me; color: string; end?: boolean }) => {
    const img = rankImage(p.rank);
    return (
      <div className={`flex items-center gap-3 min-w-0 ${end ? 'flex-row-reverse text-right' : ''}`}>
        {img && <img src={img} alt={`${p.rank.tier} ${p.rank.subRank} rank`} className="h-10 w-10 rounded-full object-cover" />}
        <div className="min-w-0">
          <div className="truncate text-sm font-bold">{p.name}</div>
          <div className="text-3xl font-extrabold leading-none tabular-nums" style={{ color }}>{p.score}</div>
        </div>
      </div>
    );
  };
  return (
    <div className="flex items-center justify-between gap-4 px-4 lg:hidden">
      <Item p={me} color={SKY} />
      <Item p={opp} color={ORANGE} end />
    </div>
  );
}

function barColor(fraction: number): string {
  if (fraction > 0.5) return '#22c55e';
  if (fraction > 0.3) return '#facc15';
  if (fraction > 0.15) return '#f97316';
  return '#ef4444';
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Round timer: the label and time on top, and a separate thick bar under it that drains and
 * goes green, yellow, orange, red. The full length is the largest time seen for `timerKey`, so
 * it works for any phase length without knowing the server's durations.
 */
export function BattleTimer({
  label,
  secondsLeft,
  timerKey,
}: {
  label: string;
  secondsLeft: number | null;
  timerKey: string;
}) {
  const totalRef = useRef<{ key: string; total: number }>({ key: '', total: 0 });
  if (secondsLeft !== null) {
    if (totalRef.current.key !== timerKey || secondsLeft > totalRef.current.total) {
      totalRef.current = { key: timerKey, total: Math.max(secondsLeft, 1) };
    }
  }
  const total = totalRef.current.total || 1;
  const fraction = secondsLeft === null ? 0 : Math.min(1, Math.max(0, secondsLeft / total));
  const color = barColor(fraction);

  return (
    <div className="flex w-full flex-col items-center gap-3.5">
      <div className="flex flex-col items-center gap-1">
        <span className="text-[13px] font-semibold tracking-[0.28em] text-white/60">{label}</span>
        <span className="text-5xl md:text-6xl font-extrabold leading-none tracking-tight tabular-nums">
          {secondsLeft === null ? '–' : formatTime(secondsLeft)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Time left"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={secondsLeft ?? 0}
        className="h-[38px] w-full rounded-full border border-white/[0.12] p-[5px]"
        style={{ background: 'rgba(15,23,42,.7)', boxShadow: 'inset 0 2px 6px rgba(0,0,0,.5)' }}
      >
        <div
          className="h-full rounded-full motion-safe:transition-[width,background-color] motion-safe:duration-1000 motion-safe:ease-linear"
          style={{ width: `${fraction * 100}%`, background: color }}
        />
      </div>
    </div>
  );
}

export const BATTLE_COLORS = { me: SKY, opp: ORANGE };
