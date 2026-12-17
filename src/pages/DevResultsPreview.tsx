import { Link, useSearchParams } from 'react-router-dom'
import PostMatchResults, { type ResultsDesign } from '@/components/PostMatchResults'
import { getRankByPoints } from '@/types/ranking'

/**
 * Local-dev only: renders the match end screen with sample data so it can be checked
 * without playing a match. Use ?o=win | loss | draw | promo | bot-win | bot-loss
 * and &design=a | b | c | c1..c8 (a = clean card, b = head-to-head, c = big headline,
 * c1..c8 = big headline with different rank progress styles, g1..g8 = gauge designs),
 * and &rank=bronze | silver | gold | platinum | diamond | ruby to try each rank's colour.
 */

const DESIGNS: { id: ResultsDesign; name: string }[] = [
  { id: 'a', name: 'A' },
  { id: 'b', name: 'B' },
  { id: 'c', name: 'C' },
  { id: 'c1', name: 'C1 Ring' },
  { id: 'c2', name: 'C2 Dots' },
  { id: 'c3', name: 'C3 Gauge' },
  { id: 'c4', name: 'C4 Ladder' },
  { id: 'c5', name: 'C5 Track' },
  { id: 'c6', name: 'C6 Badge' },
  { id: 'c7', name: 'C7 RP gain' },
  { id: 'c8', name: 'C8 Steps' },
  { id: 'g1', name: 'G1' },
  { id: 'g2', name: 'G2' },
  { id: 'g3', name: 'G3' },
  { id: 'g4', name: 'G4' },
  { id: 'g5', name: 'G5' },
  { id: 'g6', name: 'G6' },
  { id: 'g7', name: 'G7' },
  { id: 'g8', name: 'G8' },
]

// The switcher shows the newest gauge designs and C3, the one they were built from.
// The older designs still open by their address (design=a, b, c, c1 to c8).
const SHOWN = ['c3', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8']

// ?rank= moves the sample player into that tier, to see the arc colour for each rank.
const TIERS: Record<string, { base: number; min: number }> = {
  bronze: { base: 60, min: 0 },
  silver: { base: 180, min: 100 },
  gold: { base: 330, min: 249 },
  platinum: { base: 520, min: 450 },
  diamond: { base: 880, min: 800 },
  ruby: { base: 1400, min: 1250 },
}

const report = [
  { title: 'Projectile launched from a cliff', p1: [3, 3], p2: [1, 3] },
  { title: 'Moles of CO₂ from burning propane', p1: [2, 2], p2: [2, 2] },
  { title: 'Current through parallel resistors', p1: [1, 3], p2: [2, 3] },
  { title: 'Equilibrium constant for H₂ + I₂', p1: [3, 3], p2: [0, 3] },
  { title: 'Momentum in an elastic collision', p1: [2, 3], p2: [1, 3] },
].map((r, i) => ({
  round_index: i,
  question_id: `q${i}`,
  title: r.title,
  stem: '',
  p1_correct_parts: r.p1[0],
  p1_total_parts: r.p1[1],
  p2_correct_parts: r.p2[0],
  p2_total_parts: r.p2[1],
}))

// Same rounds with an even total, for the draw sample (9 vs 9).
const drawReport = report.map((r, i) =>
  i === 0 ? { ...r, p2_correct_parts: 3 } : i === 2 ? { ...r, p1_correct_parts: 0, p2_correct_parts: 3 } : i === 4 ? { ...r, p1_correct_parts: 1, p2_correct_parts: 1 } : r,
)

const scenarios = {
  win: { outcome: 'win', points: 10, delta: 5, mine: 11, opp: 6, total: 14 },
  loss: { outcome: 'loss', points: 132, delta: -8, mine: 6, opp: 11, total: 14, swap: true },
  draw: { outcome: 'draw', points: 210, delta: 2, mine: 9, opp: 9, total: 14 },
  promo: { outcome: 'win', points: 104, delta: 12, mine: 11, opp: 6, total: 14 },
  'bot-win': { outcome: 'win', points: 74, delta: 9, mine: 11, opp: 0, total: 14, bot: true },
  'bot-loss': { outcome: 'loss', points: 61, delta: -4, mine: 7, opp: 0, total: 14, bot: true },
} as const

export default function DevResultsPreview() {
  const [params] = useSearchParams()
  const key = (params.get('o') ?? 'win') as keyof typeof scenarios
  const s = scenarios[key] ?? scenarios.win
  const tierKey = params.get('rank') ?? ''
  const tier = TIERS[tierKey]
  const points = tier ? (key === 'promo' ? tier.min + 4 : tier.base) : s.points
  const rank = getRankByPoints(points)
  const designParam = params.get('design')
  const design: ResultsDesign = DESIGNS.find((d) => d.id === designParam)?.id ?? 'a'
  const rounds = 'bot' in s ? [] : key === 'draw' ? drawReport : report

  return (
    <>
    <PostMatchResults
      key={`${key}-${design}-${tierKey}`}
      design={design}
      matchStats={{
        totalQuestions: s.total,
        correctAnswers: s.mine,
        wrongAnswers: s.total - s.mine,
        playerScore: s.mine,
        opponentScore: s.opp,
        pointsEarned: s.delta,
        won: s.outcome === 'win',
        outcome: s.outcome,
      }}
      userData={{
        username: 'Preview',
        currentPoints: points,
        currentRank: { tier: rank.tier, subRank: rank.subRank },
        winStreak: 0,
        totalMatches: 0,
        wins: 0,
        losses: 0,
        accuracy: Math.floor((s.mine / s.total) * 100),
        history: [],
      }}
      onContinue={() => {}}
      onPlayAgain={() => {}}
      questionReport={rounds}
      isPlayer1={!('swap' in s)}
      isBotMatch={'bot' in s}
      botMinAccuracyPct={65}
      challengeLabel="Solo Challenge"
    />
    <PreviewSwitcher current={key} design={design} tier={tierKey} />
    </>
  )
}

function PreviewSwitcher({ current, design, tier }: { current: string; design: ResultsDesign; tier: string }) {
  const pill = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs transition ${active ? 'bg-white text-slate-950' : 'text-white/60 hover:text-white'}`
  const to = (o: string, d: string, r: string) => `?o=${o}&design=${d}${r ? `&rank=${r}` : ''}`
  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex w-[min(96vw,760px)] -translate-x-1/2 flex-col items-center gap-1 rounded-2xl border border-white/10 bg-black/75 p-1.5 font-sans backdrop-blur">
      <div className="flex flex-wrap justify-center gap-1">
        {DESIGNS.filter((d) => SHOWN.includes(d.id) || d.id === design).map((d) => (
          <Link key={d.id} to={to(current, d.id, tier)} className={pill(d.id === design)}>
            {d.name}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-1 border-t border-white/10 pt-1">
        {Object.keys(scenarios).map((o) => (
          <Link key={o} to={to(o, design, tier)} className={pill(o === current)}>
            {o}
          </Link>
        ))}
        <span className="mx-1 h-4 w-px self-center bg-white/15" />
        {Object.keys(TIERS).map((r) => (
          <Link key={r} to={to(current, design, r === tier ? '' : r)} className={pill(r === tier)}>
            {r}
          </Link>
        ))}
      </div>
    </div>
  )
}
