import { Link, useSearchParams } from 'react-router-dom'
import PostMatchResults, { type ResultsDesign } from '@/components/PostMatchResults'
import { getRankByPoints } from '@/types/ranking'

/**
 * Local-dev only: renders the match end screen with sample data so it can be checked
 * without playing a match. Use ?o=win | loss | draw | promo | bot-win | bot-loss
 * and &design=a | b | c | c1..c8 (a = clean card, b = head-to-head, c = big headline,
 * c1..c8 = big headline with different rank progress styles).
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
]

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
  const rank = getRankByPoints(s.points)
  const designParam = params.get('design')
  const design: ResultsDesign = DESIGNS.find((d) => d.id === designParam)?.id ?? 'a'
  const rounds = 'bot' in s ? [] : key === 'draw' ? drawReport : report

  return (
    <>
    <PostMatchResults
      key={`${key}-${design}`}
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
        currentPoints: s.points,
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
    <PreviewSwitcher current={key} design={design} />
    </>
  )
}

function PreviewSwitcher({ current, design }: { current: string; design: ResultsDesign }) {
  const pill = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs transition ${active ? 'bg-white text-slate-950' : 'text-white/60 hover:text-white'}`
  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex w-[min(96vw,760px)] -translate-x-1/2 flex-col items-center gap-1 rounded-2xl border border-white/10 bg-black/75 p-1.5 font-sans backdrop-blur">
      <div className="flex flex-wrap justify-center gap-1">
        {DESIGNS.map((d) => (
          <Link key={d.id} to={`?o=${current}&design=${d.id}`} className={pill(d.id === design)}>
            {d.name}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-1 border-t border-white/10 pt-1">
        {Object.keys(scenarios).map((o) => (
          <Link key={o} to={`?o=${o}&design=${design}`} className={pill(o === current)}>
            {o}
          </Link>
        ))}
      </div>
    </div>
  )
}
