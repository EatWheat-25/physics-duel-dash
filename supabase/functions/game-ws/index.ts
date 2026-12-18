// @ts-nocheck
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'
import { corsHeaders } from '../_shared/cors.ts'
import { getPublishableKey, getSecretKey } from '../_shared/keys.ts'
import {
  getDifficultyFallbackOrder,
  getDifficultyForAverageRankPoints,
} from '../../../shared/rankDifficulty.ts'

/**
 * Minimal Game WebSocket
 * 
 * Only handles:
 * - WebSocket connections
 * - JOIN_MATCH message validation
 * - Connection status tracking
 * - Broadcasting when both players connected
 */

interface GameErrorEvent {
  type: 'GAME_ERROR'
  message: string
}

interface ConnectedEvent {
  type: 'CONNECTED'
  player: 'player1' | 'player2'
  matchId: string
}

interface BothConnectedEvent {
  type: 'BOTH_CONNECTED'
  matchId: string
}

interface RoundStartEvent {
  type: 'ROUND_START'
  matchId: string
  roundId: string
  roundIndex: number
  phase: 'thinking' | 'main_question'
  question: {
    id: string
    title: string
    subject: string
    chapter: string
    level: string
    difficulty: string
    questionText: string
    stem?: string
    imageUrl?: string
    graph?: any
    totalMarks: number
    steps: Array<{
      id: string
      question: string
      prompt?: string
      options: string[]
      marks: number
    }>
    topicTags?: string[]
    rankTier?: string
  }
  thinkingEndsAt?: string
  mainQuestionEndsAt?: string
  mainQuestionTimerSeconds?: number
  totalSteps?: number
}

interface QuestionReceivedEvent {
  type: 'QUESTION_RECEIVED'
  question: any // Raw question object from questions_v2
  timer_end_at: string // ISO timestamp when timer expires (60 seconds from now)
}

interface AnswerReceivedEvent {
  type: 'ANSWER_RECEIVED'
  player: 'player1' | 'player2'
  waiting_for_opponent: boolean
}

interface PhaseChangeEvent {
  type: 'PHASE_CHANGE'
  matchId: string
  phase: 'steps'
  stepIndex: number
  segment: 'main' | 'sub'
  subStepIndex: number
  totalSteps: number
  stepEndsAt: string
  // Optional: indicates whether step progression is per-player (async) or match-synchronized (shared)
  progressMode?: 'async' | 'shared'
  currentStep: {
    id: string
    prompt: string
    options: string[]
    marks: number
  }
}

interface StepAnswerReceivedEvent {
  type: 'STEP_ANSWER_RECEIVED'
  stepIndex: number
  segment: 'main' | 'sub'
  subStepIndex: number
  playerId: string
  waitingForOpponent: boolean
}

interface AllStepsCompleteWaitingEvent {
  type: 'ALL_STEPS_COMPLETE_WAITING'
  p1Complete: boolean
  p2Complete: boolean
}

interface ResultsReceivedEvent {
  type: 'RESULTS_RECEIVED'
  player1_answer: number | null
  player2_answer: number | null
  correct_answer: number
  player1_correct: boolean
  player2_correct: boolean
  round_winner: string | null
  p1Score?: number
  p2Score?: number
  stepResults?: Array<{
    stepIndex: number
    correctAnswer: number
    p1AnswerIndex: number | null
    p2AnswerIndex: number | null
    p1Marks: number
    p2Marks: number
  }>
  roundNumber?: number
  targetRoundsToWin?: number
  playerRoundWins?: { [playerId: string]: number }
  matchOver?: boolean
  matchWinnerId?: string | null
}

interface MatchFinishedEvent {
  type: 'MATCH_FINISHED'
  winner_id: string | null
  total_rounds: number
}

interface RoundStartedEvent {
  type: 'ROUND_STARTED'
  round_number: number
  last_round_winner: string | null
  consecutive_wins_count: number
}

// Track sockets locally (for broadcasting) - each instance only tracks its own sockets
const sockets = new Map<string, Set<WebSocket>>() // matchId -> Set<WebSocket>

// Track timeouts per match (for cleanup)
const matchTimeouts = new Map<string, number>() // matchId -> timeoutId

// Auto-advance to next round after results
const AUTO_NEXT_ROUND_DELAY_MS = 10_000
const autoNextRoundTimeouts = new Map<string, number>() // matchId -> timeoutId

// Track async per-player progress sweeps (DB-driven timeouts) per match (per Edge instance)
const asyncProgressSweepIntervals = new Map<string, number>() // matchId -> intervalId
const lastAsyncProgressKeys = new Map<string, Map<string, string>>() // matchId -> (playerId -> key)
const multiStepResultsComputeInProgress = new Set<string>() // `${matchId}:${roundId}`

// Connection freshness window for considering a player "connected"
const CONNECTION_TTL_MS = 60_000

// Bot config (keep UUID in sync with DB migration).
const BOT_PLAYER_ID = Deno.env.get('BOT_PLAYER_ID') ?? '8f7f6c2a-1f4d-4f0b-9b7d-1a2b3c4d5e6f'
const BOT_ANSWER_MIN_DELAY_MS = 800
const BOT_ANSWER_MAX_DELAY_MS = 1600
const BOT_RESULTS_ACK_DELAY_MS = 2500

// Archetype anti-clumping (mirror of src/lib/archetypes.ts). The archetype is
// encoded as a single `archetype_<value>` entry in questions_v2.topic_tags.
const ARCHETYPE_PREFIX = 'archetype_'
function getArchetypeFromTags(topicTags: any): string {
  if (Array.isArray(topicTags)) {
    const found = topicTags.find(
      (tag: any) =>
        typeof tag === 'string' && tag.startsWith(ARCHETYPE_PREFIX) && tag.length > ARCHETYPE_PREFIX.length
    )
    if (found) return found
  }
  return `${ARCHETYPE_PREFIX}unclassified`
}

const botSingleAnswerTimeouts = new Map<string, number>()
const botStepAnswerTimeouts = new Map<string, number>()
const botResultsAckTimeouts = new Map<string, number>()

const BOT_NOOP_SOCKET: WebSocket = {
  readyState: WebSocket.OPEN,
  send: () => {}
} as WebSocket

interface ConnectionStatus {
  player1At: string | null
  player2At: string | null
  player1Fresh: boolean
  player2Fresh: boolean
}

function isFreshConnectionTimestamp(value: string | null, nowMs: number): boolean {
  if (!value) return false
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return false
  return nowMs - parsed <= CONNECTION_TTL_MS
}

async function fetchConnectionStatus(
  matchId: string,
  supabase: ReturnType<typeof createClient>
): Promise<ConnectionStatus | null> {
  const { data: matchStatus, error: statusError } = await (supabase
    .from('matches')
    .select('player1_connected_at, player2_connected_at')
    .eq('id', matchId)
    .single() as any)

  if (statusError || !matchStatus) {
    console.error(`[${matchId}] ❌ Failed to query connection status:`, statusError)
    return null
  }

  const nowMs = Date.now()
  const player1Fresh = isFreshConnectionTimestamp(matchStatus.player1_connected_at, nowMs)
  const player2Fresh = isFreshConnectionTimestamp(matchStatus.player2_connected_at, nowMs)

  const updates: Record<string, null> = {}
  if (matchStatus.player1_connected_at && !player1Fresh) {
    updates.player1_connected_at = null
  }
  if (matchStatus.player2_connected_at && !player2Fresh) {
    updates.player2_connected_at = null
  }

  if (Object.keys(updates).length > 0) {
    const { error: cleanupError } = await (supabase
      .from('matches')
      .update(updates as any)
      .eq('id', matchId) as any)
    if (cleanupError) {
      console.warn(`[${matchId}] ⚠️ Failed to clear stale connection timestamps:`, cleanupError)
    }
  }

  return {
    player1At: matchStatus.player1_connected_at ?? null,
    player2At: matchStatus.player2_connected_at ?? null,
    player1Fresh,
    player2Fresh
  }
}

async function refreshConnectionHeartbeat(
  matchId: string,
  socket: WebSocket,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  const role = (socket as any)._playerRole as 'player1' | 'player2' | undefined
  if (!role) return

  const connectionColumn = role === 'player1' ? 'player1_connected_at' : 'player2_connected_at'
  const { error: updateError } = await (supabase
    .from('matches')
    .update({ [connectionColumn]: new Date().toISOString() } as any)
    .eq('id', matchId) as any)

  if (updateError) {
    console.warn(`[${matchId}] ⚠️ Failed to refresh ${connectionColumn}:`, updateError)
  }
}

// Track game state for multi-step questions
interface GameState {
  currentPhase: 'question' | 'main_question' | 'steps' | 'result'
  // When set to 'async', step progression is per-player via DB progress rows.
  // Undefined means legacy/shared in-memory progression.
  progressMode?: 'async' | 'shared'
  currentStepIndex: number
  currentSegment: 'main' | 'sub'
  currentSubStepIndex: number
  mainQuestionTimer: number | null // timeout ID
  segmentTimer: number | null // timeout ID for the CURRENT (stepIndex, segment, subStepIndex)
  mainQuestionEndsAt: string | null
  stepEndsAt: string | null
  // Main answers: playerId -> stepIndex -> answerIndex (null = timeout/no answer)
  playerStepAnswers: Map<string, Map<number, number | null>>
  // Sub answers: playerId -> stepIndex -> subStepIndex -> answerIndex (null = timeout/no answer)
  playerSubStepAnswers: Map<string, Map<number, Map<number, number | null>>>
  currentQuestion: any | null
  p1Id: string | null
  p2Id: string | null
  eliminatedPlayers: Set<string> // playerIds eliminated for this round
  roundNumber: number
  targetRoundsToWin: number
  playerRoundWins: Map<string, number> // playerId -> round wins
  p1AllStepsComplete: boolean
  p2AllStepsComplete: boolean
  // Players who asked to skip the main-question phase early (both must agree)
  earlyAnswerRequests: Set<string>
  // Cross-instance poll: watches match_rounds.early_answer_player_ids while
  // the local player waits for the opponent (who may be on another instance).
  earlyAnswerPoll?: number | null
}

const gameStates = new Map<string, GameState>() // matchId -> GameState

// Track match-level state (round wins, etc.) for all matches
interface MatchState {
  roundNumber: number
  targetRoundsToWin: number
  playerRoundWins: Map<string, number> // playerId -> round wins
  p1Id: string | null
  p2Id: string | null
  p1ResultsAcknowledged: boolean
  p2ResultsAcknowledged: boolean
  roundTransitionInProgress: boolean
}

const matchStates = new Map<string, MatchState>() // matchId -> MatchState

/**
 * Broadcast message to all sockets for a match
 */
function broadcastToMatch(matchId: string, event: any): void {
  const matchSockets = sockets.get(matchId)
  if (!matchSockets || matchSockets.size === 0) {
    console.warn(`[${matchId}] ⚠️ No sockets found for match - cannot broadcast ${event.type}`)
    return
  }

  let sentCount = 0
  matchSockets.forEach((socket) => {
    if (socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(JSON.stringify(event))
        sentCount++
      } catch (error) {
        console.error(`[${matchId}] ❌ Error broadcasting ${event.type}:`, error)
      }
    }
  })

  console.log(`[${matchId}] 📊 Broadcast ${event.type} to ${sentCount}/${matchSockets.size} sockets`)
}

async function backfillResultsRoundId(
  matchId: string,
  supabase: ReturnType<typeof createClient>,
  context?: { resultsRoundId?: string | null; resultsPayload?: any }
): Promise<void> {
  const payloadRoundId = context?.resultsPayload?.round_id ?? context?.resultsPayload?.roundId ?? null
  const candidate =
    (typeof context?.resultsRoundId === 'string' && context.resultsRoundId.length > 0)
      ? context.resultsRoundId
      : (typeof payloadRoundId === 'string' && payloadRoundId.length > 0 ? payloadRoundId : null)

  if (candidate) {
    const { data: updated, error } = await (supabase
      .from('matches')
      .update({ results_round_id: candidate } as any)
      .eq('id', matchId)
      .is('results_round_id', null)
      .select('results_round_id')
      .maybeSingle() as any)

    if (error) {
      console.warn(`[${matchId}] ⚠️ Failed to backfill results_round_id:`, error)
      return
    }

    if (updated?.results_round_id) {
      console.log(`[${matchId}] ✅ Backfilled results_round_id -> ${updated.results_round_id}`)
    }
    return
  }

  const { data: matchRow, error: matchError } = await (supabase
    .from('matches')
    .select('results_round_id, current_round_id')
    .eq('id', matchId)
    .single() as any)

  if (matchError || !matchRow) {
    console.warn(`[${matchId}] ⚠️ Failed to load match for results_round_id backfill`, matchError)
    return
  }

  if (matchRow.results_round_id || !matchRow.current_round_id) {
    return
  }

  const { data: updated, error } = await (supabase
    .from('matches')
    .update({ results_round_id: matchRow.current_round_id } as any)
    .eq('id', matchId)
    .is('results_round_id', null)
    .select('results_round_id')
    .maybeSingle() as any)

  if (error) {
    console.warn(`[${matchId}] ⚠️ Failed to backfill results_round_id from current_round_id:`, error)
    return
  }

  if (updated?.results_round_id) {
    console.log(`[${matchId}] ✅ Backfilled results_round_id -> ${updated.results_round_id}`)
  }
}

function clearAutoNextRoundTimeout(matchId: string): void {
  const timeoutId = autoNextRoundTimeouts.get(matchId)
  if (timeoutId) {
    clearTimeout(timeoutId)
    autoNextRoundTimeouts.delete(matchId)
  }
}

function scheduleAutoNextRound(
  matchId: string,
  supabase: ReturnType<typeof createClient>,
  reason: string,
  expectedRoundId?: string | null
): void {
  clearAutoNextRoundTimeout(matchId)

  const timeoutId = setTimeout(async () => {
    autoNextRoundTimeouts.delete(matchId)

    try {
      const { data: matchRow, error: matchError } = await supabase
        .from('matches')
        .select('id, status, winner_id, results_computed_at, current_round_id')
        .eq('id', matchId)
        .single()

      if (matchError || !matchRow) {
        console.error(`[${matchId}] ❌ Auto-advance aborted - match not found`, matchError)
        return
      }

      if (matchRow.winner_id) {
        console.log(`[${matchId}] 🏁 Auto-advance skipped - match already finished`)
        return
      }

      if (matchRow.status !== 'in_progress') {
        console.log(`[${matchId}] ⏳ Auto-advance skipped - match not in progress (status=${matchRow.status})`)
        return
      }

      if (expectedRoundId && matchRow.current_round_id && matchRow.current_round_id !== expectedRoundId) {
        console.log(`[${matchId}] ⏭️ Auto-advance skipped - round already advanced`)
        return
      }

      if (!matchRow.results_computed_at) {
        console.log(`[${matchId}] ⏭️ Auto-advance skipped - results already cleared`)
        return
      }

      const { data: resetResult, error: resetError } = await supabase.rpc('start_next_round_stage3', {
        p_match_id: matchId
      })

      if (resetError) {
        if (
          resetError.code === '42883' ||
          resetError.message?.includes('does not exist') ||
          resetError.message?.includes('function')
        ) {
          console.warn(`[${matchId}] ⚠️ start_next_round_stage3 not available; using direct DB fallback`, resetError)
          await supabase
            .from('matches')
            .update({
              question_id: null,
              question_sent_at: null
            })
            .eq('id', matchId)
            .eq('status', 'in_progress')
            .is('winner_id', null)
        } else {
          console.warn(`[${matchId}] ⚠️ start_next_round_stage3 failed; continuing with idempotent selection`, resetError)
        }
      } else if (resetResult && resetResult.success === false) {
        console.warn(`[${matchId}] ⚠️ start_next_round_stage3 returned not-ready; continuing with idempotent selection`, resetResult)
      }

      console.log(`[${matchId}] ⏭️ Auto-advancing to next round (${reason})`)
      await selectAndBroadcastQuestion(matchId, supabase)
    } catch (err) {
      console.error(`[${matchId}] ❌ Auto-advance failed:`, err)
    }
  }, AUTO_NEXT_ROUND_DELAY_MS) as unknown as number

  autoNextRoundTimeouts.set(matchId, timeoutId)
  console.log(`[${matchId}] ⏳ Scheduling auto-advance in ${AUTO_NEXT_ROUND_DELAY_MS / 1000}s (${reason})`)
}

function progressKeyFromRow(row: any): string {
  const stepIndex = Number(row?.current_step_index ?? row?.currentStepIndex ?? row?.current_step ?? -999)
  const segment = (row?.current_segment === 'sub' || row?.currentSegment === 'sub') ? 'sub' : 'main'
  const subIdx = segment === 'sub'
    ? Number(row?.current_sub_step_index ?? row?.currentSubStepIndex ?? row?.subStepIndex ?? 0)
    : 0
  const endsAtRaw = row?.segment_ends_at ?? row?.segmentEndsAt ?? row?.stepEndsAt ?? ''
  const completedAtRaw = row?.completed_at ?? row?.completedAt ?? ''
  const endsAt = endsAtRaw ? (() => { try { return new Date(endsAtRaw).toISOString() } catch { return String(endsAtRaw) } })() : ''
  const completedAt = completedAtRaw ? (() => { try { return new Date(completedAtRaw).toISOString() } catch { return String(completedAtRaw) } })() : ''
  return `${stepIndex}|${segment}|${subIdx}|${endsAt}|${completedAt}`
}

function setLastAsyncProgressKey(matchId: string, playerId: string, key: string): void {
  if (!lastAsyncProgressKeys.has(matchId)) lastAsyncProgressKeys.set(matchId, new Map())
  lastAsyncProgressKeys.get(matchId)!.set(playerId, key)
}

function clearAsyncProgressSweep(matchId: string): void {
  const intervalId = asyncProgressSweepIntervals.get(matchId)
  if (intervalId) {
    clearInterval(intervalId)
    asyncProgressSweepIntervals.delete(matchId)
  }
  lastAsyncProgressKeys.delete(matchId)
}

function ensureAsyncProgressSweep(matchId: string, supabase: ReturnType<typeof createClient>): void {
  if (asyncProgressSweepIntervals.has(matchId)) return

  const intervalId = setInterval(() => {
    // Fire-and-forget: keep the loop alive even if one tick errors
    runAsyncProgressSweepTick(matchId, supabase).catch((err) => {
      console.error(`[${matchId}] ❌ Async progress sweep tick error:`, err)
    })
  }, 1000) as unknown as number

  asyncProgressSweepIntervals.set(matchId, intervalId)
  console.log(`[${matchId}] 🕒 Started async progress sweep (1s)`)
}

async function runAsyncProgressSweepTick(
  matchId: string,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  const gameState = gameStates.get(matchId)
  const matchSockets = sockets.get(matchId)

  // Stop sweep if match no longer active on this instance
  // 'main_question' too: a player who answered early is doing steps while the other is not.
  if (
    !matchSockets || matchSockets.size === 0 || !gameState || gameState.progressMode !== 'async' ||
    (gameState.currentPhase !== 'steps' && gameState.currentPhase !== 'main_question')
  ) {
    clearAsyncProgressSweep(matchId)
    return
  }

  const { data: matchRow, error: matchError } = await supabase
    .from('matches')
    .select('current_round_id, player1_id, player2_id')
    .eq('id', matchId)
    .single() as { data: any; error: any }

  if (matchError || !matchRow?.current_round_id) return
  const roundId = matchRow.current_round_id as string

  // Advance any overdue segments (idempotent + serialized by advisory locks in SQL)
  {
    // PostgREST cannot disambiguate overloaded functions unless we include all parameters.
    // Prefer the (p_match_id, p_round_id, p_force) signature; fallback to legacy 2-arg if needed.
    const { error: err3 } = await (supabase.rpc as any)('auto_advance_overdue_segments_v1', {
      p_match_id: matchId,
      p_round_id: roundId,
      p_force: false
    })
    if (err3) {
      // Fallback: older deployments may only have the 2-arg version
      const { error: err2 } = await (supabase.rpc as any)('auto_advance_overdue_segments_v1', {
        p_match_id: matchId,
        p_round_id: roundId
      })
      if (err2) {
        console.warn(`[${matchId}] ⚠️ auto_advance_overdue_segments_v1 error:`, err3, err2)
      }
    }
  }

  const playerIds = [matchRow.player1_id, matchRow.player2_id].filter(Boolean) as string[]
  if (playerIds.length === 0) return

  const { data: progressRows, error: progressRowsError } = await supabase
    .from('match_round_player_progress_v1')
    .select('*')
    .eq('match_id', matchId)
    .eq('round_id', roundId)
    .in('player_id', playerIds)

  if (progressRowsError || !Array.isArray(progressRows)) return

  const steps = normalizeSteps(gameState.currentQuestion?.steps)
  const hasSteps = steps.length > 0

  // Completion state (for waiting UI). We broadcast this when it changes.
  const byPlayer = new Map<string, any>()
  progressRows.forEach((row: any) => byPlayer.set(row.player_id, row))
  const p1Complete = !!(matchRow.player1_id && byPlayer.get(matchRow.player1_id)?.completed_at)
  const p2Complete = !!(matchRow.player2_id && byPlayer.get(matchRow.player2_id)?.completed_at)

  // Push per-player PHASE_CHANGE updates when progress changes
  for (const row of progressRows) {
    const pid = row.player_id as string
    const key = progressKeyFromRow(row)
    const prevKey = lastAsyncProgressKeys.get(matchId)?.get(pid)
    if (key === prevKey) continue
    setLastAsyncProgressKey(matchId, pid, key)

    // If player finished, waiting UI is driven by ALL_STEPS_COMPLETE_WAITING
    if (row.completed_at) continue

    if (!hasSteps) continue

    const stepIndex = Number(row.current_step_index ?? 0)
    const seg = (row.current_segment === 'sub' ? 'sub' : 'main') as 'main' | 'sub'
    const subIdx = seg === 'sub' ? Number(row.current_sub_step_index ?? 0) : 0
    const stepEndsAt = row.segment_ends_at ? String(row.segment_ends_at) : new Date().toISOString()

    if (!Number.isFinite(stepIndex) || stepIndex < 0 || stepIndex >= steps.length) continue
    const mainStep = steps[stepIndex]
    const subSteps = normalizeSubSteps(mainStep)
    const segStep = seg === 'main' ? mainStep : subSteps[subIdx]
    if (!segStep) continue

    const phaseChangeEvent: PhaseChangeEvent = {
      type: 'PHASE_CHANGE',
      matchId,
      phase: 'steps',
      stepIndex,
      segment: seg,
      subStepIndex: subIdx,
      totalSteps: steps.length,
      stepEndsAt,
      progressMode: 'async',
      currentStep: {
        id: segStep?.id || '',
        prompt: coercePrompt(segStep),
        options: coerceOptions(segStep),
        marks: mainStep?.marks || 0
      }
    }

    sendToPlayer(matchId, pid, phaseChangeEvent)
  }

  // If completion changed (or one player completed), broadcast waiting status so UI can show the correct end-of-steps screen.
  // We key off completion booleans only (not per-player step position).
  const completionKey = `${p1Complete}|${p2Complete}`
  const prevCompletionKey = lastAsyncProgressKeys.get(matchId)?.get('__completion__')
  if (completionKey !== prevCompletionKey) {
    setLastAsyncProgressKey(matchId, '__completion__', completionKey)
    const waitingEvent: AllStepsCompleteWaitingEvent = {
      type: 'ALL_STEPS_COMPLETE_WAITING',
      p1Complete,
      p2Complete
    }
    if (matchRow.player1_id) sendToPlayer(matchId, matchRow.player1_id, waitingEvent)
    if (matchRow.player2_id) sendToPlayer(matchId, matchRow.player2_id, waitingEvent)

    // If both players are complete, compute results immediately (idempotent).
    if (p1Complete && p2Complete) {
      await computeAndBroadcastMultiStepResultsV3(matchId, roundId, supabase)
    }
  }
}

async function computeAndBroadcastMultiStepResultsV3(
  matchId: string,
  roundId: string,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  const key = `${matchId}:${roundId}`
  if (multiStepResultsComputeInProgress.has(key)) return
  multiStepResultsComputeInProgress.add(key)

  try {
    const { data: rpcResult, error: rpcError } = await (supabase.rpc as any)('compute_multi_step_results_v3', {
      p_match_id: matchId,
      p_round_id: roundId
    }) as { data: any; error: any }

    if (rpcError) {
      console.error(`[${matchId}] ❌ Error calling compute_multi_step_results_v3:`, rpcError)
      return
    }

    if (!rpcResult?.success) {
      console.error(`[${matchId}] ❌ compute_multi_step_results_v3 returned error:`, rpcResult?.error)
      return
    }

    const payload = rpcResult.results_payload
    if (!payload) {
      console.error(`[${matchId}] ❌ compute_multi_step_results_v3 did not return results_payload`)
      return
    }

    const { error: ackResetError } = await (supabase
      .from('match_rounds')
      .update({
        p1_results_ack_at: null,
        p2_results_ack_at: null
      } as any)
      .eq('id', roundId)
      .eq('match_id', matchId) as any)
    if (ackResetError) {
      console.warn(`[${matchId}] ⚠️ Failed to reset results acks for round ${roundId}:`, ackResetError)
    }

    // FAST-PATH: broadcast via WebSocket (Realtime on matches delivers cross-instance)
    const resultsEvent = {
      type: 'RESULTS_RECEIVED',
      results_payload: payload,
      results_version: rpcResult.results_version,
      round_number: payload.round_number,
      round_id: payload.round_id ?? roundId
    }
    broadcastToMatch(matchId, resultsEvent)

    // Reset readiness tracking for results acknowledgment
    const matchState = matchStates.get(matchId)
    if (matchState) {
      matchState.p1ResultsAcknowledged = false
      matchState.p2ResultsAcknowledged = false
      matchState.roundTransitionInProgress = false
      if (payload.player_round_wins && typeof payload.player_round_wins === 'object') {
        const next = new Map<string, number>()
        Object.entries(payload.player_round_wins).forEach(([pid, wins]) => {
          next.set(pid, Number(wins) || 0)
        })
        matchState.playerRoundWins = next
      }
    }

    await maybeScheduleBotResultsAck(matchId, supabase)

    const gameState = gameStates.get(matchId)
    if (gameState) {
      gameState.currentPhase = 'result'
    }

    // Stop async sweep during results
    clearAsyncProgressSweep(matchId)

    const matchOver = !!payload.match_over
    const matchWinnerId = payload.match_winner_id ?? null

    if (matchOver) {
      console.log(`[${matchId}] 🏁 Match finished - Winner: ${matchWinnerId}`)
      matchStates.delete(matchId)
      setTimeout(() => {
        cleanupGameState(matchId)
      }, 5000)
    } else {
      console.log(`[${matchId}] ⏳ Waiting for both players to acknowledge results before starting next round`)
    }
  } finally {
    multiStepResultsComputeInProgress.delete(key)
  }
}

/**
 * Send an event to all sockets for a specific player in a match (supports multi-tab).
 * Falls back to the provided socket if metadata isn't available.
 */
function sendToPlayer(
  matchId: string,
  playerId: string,
  event: any,
  fallbackSocket?: WebSocket
): void {
  const matchSockets = sockets.get(matchId)
  if (!matchSockets || matchSockets.size === 0) return

  let sentCount = 0
  matchSockets.forEach((s) => {
    const metaPlayerId = (s as any)?._playerId as string | undefined
    if (s.readyState === WebSocket.OPEN && metaPlayerId === playerId) {
      try {
        s.send(JSON.stringify(event))
        sentCount++
      } catch (err) {
        console.error(`[${matchId}] ❌ Error sending ${event.type} to player ${playerId}:`, err)
      }
    }
  })

  if (sentCount === 0 && fallbackSocket && fallbackSocket.readyState === WebSocket.OPEN) {
    try {
      fallbackSocket.send(JSON.stringify(event))
      sentCount = 1
    } catch (err) {
      console.error(`[${matchId}] ❌ Error sending ${event.type} via fallback socket to player ${playerId}:`, err)
    }
  }

  console.log(`[${matchId}] 📤 Sent ${event.type} to player ${playerId}: ${sentCount} socket(s)`)
}

/**
 * Check if both players are connected using DATABASE (works across instances)
 * and broadcast BOTH_CONNECTED to all local sockets if so
 */
/**
 * Broadcast a question to all connected players in a match
 * Handles both multi-step and single-step questions
 */
async function broadcastQuestion(
  matchId: string,
  questionDb: any,
  supabase: ReturnType<typeof createClient>,
  roundId?: string
): Promise<void> {
  const matchSockets = sockets.get(matchId)
  if (!matchSockets || matchSockets.size === 0) {
    console.warn(`[${matchId}] ⚠️ [WS] No sockets found for match - cannot broadcast question`)
    return
  }
  
  console.log(`[${matchId}] ✅ [WS] Found ${matchSockets.size} socket(s) for match`)

  // Parse steps to check if multi-step
  let steps: any[] = []
  try {
    steps = Array.isArray(questionDb.steps) ? questionDb.steps : JSON.parse(questionDb.steps ?? '[]')
  } catch {
    steps = []
  }

  const isMultiStep = Array.isArray(steps) && steps.length >= 1

  // Get match players + target rounds for game state
  const { data: matchData } = await (supabase
    .from('matches')
    .select('player1_id, player2_id, target_rounds_to_win, bot_behavior')
    .eq('id', matchId)
    .single() as any)

  if (isMultiStep) {
    // Multi-step question flow
    console.log(`[${matchId}] 📚 Multi-step question detected (${steps.length} steps)`)
    
    // Get or initialize match-level state
    let matchState = matchStates.get(matchId)
    if (!matchState) {
      // First round - initialize match state
      matchState = {
        roundNumber: 1,
        targetRoundsToWin: matchData?.target_rounds_to_win || 3,
        playerRoundWins: new Map(),
        p1Id: matchData?.player1_id || null,
        p2Id: matchData?.player2_id || null,
        p1ResultsAcknowledged: false,
        p2ResultsAcknowledged: false,
        roundTransitionInProgress: false
      }
      matchStates.set(matchId, matchState)
    } else {
      // New round - increment round number and reset readiness
      matchState.roundNumber = (matchState.roundNumber || 0) + 1
      matchState.p1ResultsAcknowledged = false
      matchState.p2ResultsAcknowledged = false
      matchState.roundTransitionInProgress = false
    }

    // Initialize or reset game state for this round
    let gameState = gameStates.get(matchId)
    if (!gameState) {
      gameState = {
        currentPhase: 'main_question',
        currentStepIndex: 0,
        currentSegment: 'main',
        currentSubStepIndex: 0,
        mainQuestionTimer: null,
        segmentTimer: null,
        mainQuestionEndsAt: null,
        stepEndsAt: null,
        playerStepAnswers: new Map(),
        playerSubStepAnswers: new Map(),
        currentQuestion: questionDb,
        p1Id: matchData?.player1_id || null,
        p2Id: matchData?.player2_id || null,
        eliminatedPlayers: new Set(),
        roundNumber: matchState.roundNumber,
        targetRoundsToWin: matchState.targetRoundsToWin,
        playerRoundWins: new Map(matchState.playerRoundWins), // Copy match-level wins
        p1AllStepsComplete: false,
        p2AllStepsComplete: false,
        earlyAnswerRequests: new Set()
      }
      gameStates.set(matchId, gameState)
    } else {
      // New round - reset per-round state but keep match state
      gameState.currentPhase = 'main_question'
      gameState.currentStepIndex = 0
      gameState.currentSegment = 'main'
      gameState.currentSubStepIndex = 0
      gameState.mainQuestionTimer = null
      if (gameState.segmentTimer) {
        clearTimeout(gameState.segmentTimer)
      }
      gameState.segmentTimer = null
      gameState.mainQuestionEndsAt = null
      gameState.stepEndsAt = null
      gameState.playerStepAnswers.clear()
      gameState.playerSubStepAnswers.clear()
      gameState.currentQuestion = questionDb
      gameState.eliminatedPlayers.clear()
      gameState.roundNumber = matchState.roundNumber
      gameState.targetRoundsToWin = matchState.targetRoundsToWin
      gameState.playerRoundWins = new Map(matchState.playerRoundWins) // Sync with match state
      gameState.p1AllStepsComplete = false
      gameState.p2AllStepsComplete = false
      gameState.earlyAnswerRequests = new Set()
      if (gameState.earlyAnswerPoll) {
        clearInterval(gameState.earlyAnswerPoll)
        gameState.earlyAnswerPoll = null
      }
    }

    // Read main question timer from metadata or default to 180 seconds (clamped 5–600)
    const rawMainTimer = (questionDb as any)?.main_question_timer_seconds
    let mainQuestionTimerSeconds =
      typeof rawMainTimer === 'number' && Number.isFinite(rawMainTimer)
        ? rawMainTimer
        : Number.parseInt(String(rawMainTimer ?? 180), 10)

    if (!Number.isFinite(mainQuestionTimerSeconds)) {
      mainQuestionTimerSeconds = 180
    }

    mainQuestionTimerSeconds = Math.floor(mainQuestionTimerSeconds)

    if (mainQuestionTimerSeconds < 5 || mainQuestionTimerSeconds > 600) {
      console.warn(
        `[${matchId}] ⚠️ main_question_timer_seconds out of range (${rawMainTimer}). Clamping to 5–600.`
      )
      mainQuestionTimerSeconds = Math.max(5, Math.min(600, mainQuestionTimerSeconds))
    }
    const mainQuestionEndsAt = new Date(Date.now() + mainQuestionTimerSeconds * 1000).toISOString()
    gameState.mainQuestionEndsAt = mainQuestionEndsAt

    // Get round number from match state
    const currentMatchState = matchStates.get(matchId)
    const currentRoundNumber = currentMatchState?.roundNumber || 1

    const roundStartEvent: RoundStartEvent = {
      type: 'ROUND_START',
      matchId,
      // Use canonical match_rounds.id if provided; fallback to matchId only if absent
      roundId: roundId ?? matchId,
      roundIndex: currentRoundNumber - 1, // roundIndex is 0-based
      phase: 'main_question',
      question: {
        id: questionDb.id,
        title: questionDb.title,
        subject: questionDb.subject,
        chapter: questionDb.chapter,
        level: questionDb.level,
        difficulty: questionDb.difficulty,
        questionText: questionDb.question_text || questionDb.stem || '',
        stem: questionDb.question_text || questionDb.stem || questionDb.title,
        imageUrl: questionDb.image_url || undefined,
        graph: questionDb.graph || undefined,
        totalMarks: questionDb.total_marks || 0,
        // Step contents are sent one at a time as each step starts (PHASE_CHANGE).
        steps: steps.map((s: any) => ({
          id: s.id || '',
          question: '',
          prompt: '',
          options: [],
          marks: s.marks || 0
        })),
        topicTags: questionDb.topic_tags || [],
        rankTier: questionDb.rank_tier || undefined
      },
      mainQuestionEndsAt,
      mainQuestionTimerSeconds,
      totalSteps: steps.length
    }

    console.log(`[${matchId}] 📤 [WS] Broadcasting multi-step ROUND_START`, {
      questionId: questionDb.id,
      totalSteps: steps.length
    })
    broadcastToMatch(matchId, roundStartEvent)
    console.log(`[${matchId}] ✅ [WS] ROUND_START broadcast completed`)

    // Start main question timer
    const mainTimerId = setTimeout(() => {
      transitionToSteps(matchId, supabase)
    }, mainQuestionTimerSeconds * 1000) as unknown as number
    
    gameState.mainQuestionTimer = mainTimerId
    console.log(`[${matchId}] ⏰ Started main question timer (${mainQuestionTimerSeconds}s)`)
  } else {
    // Single-step question - use existing flow
    console.log(`[${matchId}] 📝 Single-step question - using existing flow`)
    
    // Initialize or get match state for single-step questions
    // Don't increment round number here - it will be incremented after results
    let matchState = matchStates.get(matchId)
    if (!matchState) {
      // First round - initialize match state
      matchState = {
        roundNumber: 1,
        targetRoundsToWin: matchData?.target_rounds_to_win || 3,
        playerRoundWins: new Map(),
        p1Id: matchData?.player1_id || null,
        p2Id: matchData?.player2_id || null,
        p1ResultsAcknowledged: false,
        p2ResultsAcknowledged: false,
        roundTransitionInProgress: false
      }
      matchStates.set(matchId, matchState)
    }
    
    // Clear any existing game state (multi-step state)
    cleanupGameState(matchId)

    // Timeout for answer submission (60 seconds / 1 minute)
    const TIMEOUT_SECONDS = 60
    
    // Calculate timer end time (60 seconds from now)
    const timerEndAt = new Date(Date.now() + TIMEOUT_SECONDS * 1000).toISOString()
    
    const questionReceivedEvent: QuestionReceivedEvent = {
      type: 'QUESTION_RECEIVED',
      question: sanitizeQuestionForClient(questionDb), // Steps stripped of answer keys
      timer_end_at: timerEndAt
    }
    
    console.log(`[${matchId}] 📤 [WS] Broadcasting single-step question`, {
      questionId: questionDb.id,
      timer_end_at: timerEndAt
    })
    
    let sentCount = 0
    let socketIndex = 0
    matchSockets.forEach((socket) => {
      socketIndex++
      if (socket.readyState === WebSocket.OPEN) {
        try {
          socket.send(JSON.stringify(questionReceivedEvent))
          sentCount++
          console.log(`[${matchId}] ✅ Sent QUESTION_RECEIVED to socket ${socketIndex}`)
        } catch (error) {
          console.error(`[${matchId}] ❌ Error sending QUESTION_RECEIVED to socket ${socketIndex}:`, error)
        }
      }
    })
    
    console.log(`[${matchId}] 📊 [WS] QUESTION_RECEIVED sent to ${sentCount}/${matchSockets.size} sockets`)
    console.log(`[${matchId}] ✅ [WS] QUESTION_RECEIVED broadcast completed`)
    
    // Update match status
    await (supabase
      .from('matches')
      .update({ status: 'in_progress' } as any)
      .eq('id', matchId)
      .neq('status', 'in_progress') as any)

    // If this is a bot match, schedule a random bot answer.
    if (matchData?.player1_id && matchData?.player2_id && !isIdleBotMatch(matchData)) {
      scheduleBotSingleAnswer(matchId, matchData, questionDb, supabase)
    }

    console.log(`[${matchId}] ✅ Question selection and broadcast completed!`)

    // Start timeout for answer submission (60 seconds / 1 minute)
    const timeoutId = setTimeout(async () => {
      console.log(`[${matchId}] ⏰ Timeout triggered after ${TIMEOUT_SECONDS}s`)
      
      const { data: match } = await supabase
        .from('matches')
        .select('player1_answer, player2_answer, results_computed_at')
        .eq('id', matchId)
        .single() as { data: any; error: any }
      
      if (!match) {
        console.error(`[${matchId}] ❌ Match not found during timeout`)
        matchTimeouts.delete(matchId)
        return
      }
      
      // If results not computed and one player hasn't answered
      if (!match.results_computed_at && 
          (match.player1_answer == null || match.player2_answer == null)) {
        console.log(`[${matchId}] ⏰ Applying timeout - marking unanswered player as wrong`)
        
        // Try force_timeout_stage3 first (Stage 3), fallback to force_timeout_stage2 (Stage 2)
        let timeoutError = null
        let timeoutResult = null
        
        const { data: stage3Result, error: stage3Error } = await (supabase.rpc as any)('force_timeout_stage3', {
          p_match_id: matchId
        }) as { data: any; error: any }
        
        if (stage3Error) {
          // Check if RPC function doesn't exist (Stage 3 migration not applied)
          if (stage3Error.code === '42883' || stage3Error.message?.includes('does not exist') || stage3Error.message?.includes('function')) {
            console.log(`[${matchId}] ⚠️ force_timeout_stage3 not found - falling back to force_timeout_stage2`)
            const { data: stage2Result, error: stage2Error } = await (supabase.rpc as any)('force_timeout_stage2', {
              p_match_id: matchId
            }) as { data: any; error: any }
            timeoutError = stage2Error
            timeoutResult = stage2Result
          } else {
            timeoutError = stage3Error
            timeoutResult = stage3Result
          }
        } else {
          timeoutResult = stage3Result
        }
        
        if (timeoutError) {
          console.error(`[${matchId}] ❌ Error applying timeout:`, timeoutError)
          matchTimeouts.delete(matchId)
          return
        }
        
        // Fetch and broadcast results after timeout (prefer DB payload)
        const { data: matchResults } = await supabase
          .from('matches')
          .select('results_payload, results_version, results_round_id, current_round_number, player1_answer, player2_answer, correct_answer, player1_correct, player2_correct, round_winner')
          .eq('id', matchId)
          .single() as { data: any; error: any }

        await backfillResultsRoundId(matchId, supabase, {
          resultsRoundId: matchResults?.results_round_id,
          resultsPayload: matchResults?.results_payload
        })

        if (matchResults?.results_round_id) {
          const { error: ackResetError } = await (supabase
            .from('match_rounds')
            .update({
              p1_results_ack_at: null,
              p2_results_ack_at: null
            } as any)
            .eq('id', matchResults.results_round_id)
            .eq('match_id', matchId) as any)
          if (ackResetError) {
            console.warn(`[${matchId}] ⚠️ Failed to reset results acks for timeout round ${matchResults.results_round_id}:`, ackResetError)
          }
        }

        if (matchResults?.results_payload) {
          const payload = matchResults.results_payload
          const resultsEvent = {
            type: 'RESULTS_RECEIVED',
            results_payload: payload,
            results_version: matchResults.results_version ?? 0,
            round_number: payload?.round_number ?? matchResults.current_round_number ?? 0
          }
          broadcastToMatch(matchId, resultsEvent)
          await maybeScheduleBotResultsAck(matchId, supabase)
        } else if (matchResults) {
          console.warn(`[${matchId}] ⚠️ Timeout results payload missing; falling back to legacy results event`)
          const resultsEvent: ResultsReceivedEvent = {
            type: 'RESULTS_RECEIVED',
            player1_answer: matchResults.player1_answer,
            player2_answer: matchResults.player2_answer,
            correct_answer: matchResults.correct_answer,
            player1_correct: matchResults.player1_correct,
            player2_correct: matchResults.player2_correct,
            round_winner: matchResults.round_winner
          }
          broadcastToMatch(matchId, resultsEvent)
          await maybeScheduleBotResultsAck(matchId, supabase)
        }
      }
      
      matchTimeouts.delete(matchId)
    }, TIMEOUT_SECONDS * 1000) as unknown as number
    
    matchTimeouts.set(matchId, timeoutId)
    console.log(`[${matchId}] ⏰ Started timeout timer (${TIMEOUT_SECONDS}s)`)
  }
}

/**
 * Atomic question selection and broadcast for Stage 1
 * 
 * Ensures both players see the same question by:
 * 1. Checking in-memory GameState.currentQuestion first (idempotent)
 * 2. Checking if question_id already exists (idempotency)
 * 3. Atomically claiming a question using UPDATE ... WHERE question_id IS NULL
 * 4. Filtering for True/False questions (2 options)
 * 5. Broadcasting QUESTION_RECEIVED with raw question object
 */
async function selectAndBroadcastQuestion(
  matchId: string,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  console.log(`[${matchId}] 🔒 [WS] selectAndBroadcastQuestion called`)
  
  try {
    // Get match with current_round_id for clearing old results
    const { data: match, error: matchError } = await (supabase
      .from('matches')
      .select('subject, mode, status, winner_id, question_id, question_sent_at, current_round_id, current_round_number, target_rounds_to_win, player1_id, player2_id')
      .eq('id', matchId)
      .single() as any)

    if (matchError) {
      console.error(`[${matchId}] ❌ Error fetching match:`, matchError)
      throw matchError
    }

    // Safety checks
    if (!match || match.status !== 'in_progress' || match.winner_id) {
      console.warn(`[${matchId}] ⚠️ [WS] Match not ready for question selection (status: ${match?.status}, winner: ${match?.winner_id})`)
      return
    }
    
    console.log(`[${matchId}] ✅ [WS] Match is ready (status: ${match.status}, winner: ${match.winner_id || 'none'})`)

    // ===== CRITICAL SEQUENCE: Clear old results first =====
    const previousRoundId = match.current_round_id
    if (previousRoundId) {
      console.log(`[${matchId}] 🧹 Clearing old results for round ${previousRoundId}`)
      const { data: clearResult, error: clearError } = await (supabase.rpc('clear_round_results', {
        p_match_id: matchId,
        p_expected_round_id: previousRoundId
      } as any) as any)
      
      if (clearError) {
        console.error(`[${matchId}] ❌ Error clearing round results:`, clearError)
        // Continue anyway - clear might have already been done
      } else if (!clearResult?.success && clearResult?.reason !== 'nothing_to_clear') {
        console.warn(`[${matchId}] ⚠️ Clear round results returned:`, clearResult)
      }
    }

    // Calculate new round number
    const newRoundNumber = (match.current_round_number || 0) + 1
    // If we detect an already-active round created by another instance, we should reuse its round_number
    let roundNumberForUpdate = newRoundNumber

    // Select question (reuse existing logic)
    let questionDb: any = null

    if (match.question_id) {
      // Question already assigned, fetch it
      console.log(`[${matchId}] ✅ Question already assigned: ${match.question_id}`)
      const { data: q, error: fetchError } = await supabase
        .from('questions_v2')
        .select('*')
        .eq('id', match.question_id)
        .single()

      if (fetchError || !q) {
        console.error(`[${matchId}] ❌ Failed to fetch existing question:`, fetchError)
        throw new Error(`Failed to fetch question ${match.question_id}`)
      }
      questionDb = q
      console.log(`[${matchId}] ✅ Fetched existing question: ${questionDb.id} - "${questionDb.title}"`)
    } else {
      // No question assigned, try to claim one atomically with tiered filtering
      console.log(`[${matchId}] 🔍 No question assigned, fetching questions with tiered filtering...`)

      // Avoid repeats within the same match: collect question_ids already used by prior rounds.
      // This is DB-backed so it works across Edge instances.
      const usedQuestionIds = new Set<string>()
      // System B (Exclusion Memory): track the archetype of the most recent round
      // so the next question is mechanically different. Stored on the round so it
      // works across Edge instances.
      let lastQuestionId: string | null = null
      let lastRoundNumber = -Infinity
      try {
        const { data: usedRows, error: usedErr } = await supabase
          .from('match_rounds')
          .select('question_id, round_number, created_at')
          .eq('match_id', matchId)

        if (usedErr) {
          console.warn(`[${matchId}] ⚠️ Could not query used match_rounds.question_id list:`, usedErr)
        } else {
          ;(usedRows ?? []).forEach((r: any) => {
            const qid = r?.question_id
            if (typeof qid === 'string' && qid.length > 0) {
              usedQuestionIds.add(qid)
              const roundNo = Number(r?.round_number)
              const order = Number.isFinite(roundNo) ? roundNo : Date.parse(r?.created_at ?? '') || 0
              if (order >= lastRoundNumber) {
                lastRoundNumber = order
                lastQuestionId = qid
              }
            }
          })
        }
      } catch (err) {
        console.warn(`[${matchId}] ⚠️ Error while collecting usedQuestionIds:`, err)
      }

      const subject = match.subject ?? null
      const level = match.mode ?? null // mode = level (A1/A2)
      const playerIds = [match.player1_id, match.player2_id].filter((id: any) => typeof id === 'string' && id.length > 0)
      let targetDifficulty = getDifficultyForAverageRankPoints([])

      if (playerIds.length > 0) {
        const { data: playerRanks, error: playerRanksError } = await supabase
          .from('players')
          .select('id, rank_points')
          .in('id', playerIds)

        if (playerRanksError) {
          console.warn(`[${matchId}] ⚠️ Failed to load player rank_points for difficulty gating:`, playerRanksError)
        } else {
          const rankPoints = (playerRanks ?? []).map((player: any) => Number(player?.rank_points ?? 0))
          targetDifficulty = getDifficultyForAverageRankPoints(rankPoints)
          console.log(
            `[${matchId}] 🎚️ Ranked difficulty gating -> average rank_points=${rankPoints.length > 0 ? Math.round(rankPoints.reduce((sum, value) => sum + value, 0) / rankPoints.length) : 0}, targetDifficulty=${targetDifficulty}`
          )
        }
      }

      const difficultyFallbackOrder = getDifficultyFallbackOrder(targetDifficulty)

      // Tiered fetching with early filtering
      const fetchTier = async (filters: { subject?: boolean; level?: boolean; difficulty?: string | null }) => {
        // Light rows only (no steps), so the whole eligible pool can be considered rather than
        // just the newest 200. The full row is loaded once a question has been picked.
        let q = supabase
          .from('questions_v2')
          .select('id, title, topic_tags')
          .eq('is_enabled', true)
          .limit(5000)
        
        if (filters.subject && subject) q = q.eq('subject', subject)
        if (filters.level && level) q = q.eq('level', level)
        if (filters.difficulty) q = q.eq('difficulty', filters.difficulty)
        
        const { data, error } = await q
        
        if (error) {
          console.warn(`[${matchId}] ⚠️ Tier fetch error:`, error)
          return []
        }
        
        return data ?? []
      }

      // Filter for valid questions (True/False or MCQ)
      const isValidQuestion = (q: any) => {
        try {
          const steps = Array.isArray(q.steps) ? q.steps : JSON.parse(q.steps ?? '[]')
          if (!Array.isArray(steps) || steps.length === 0) return false
          
          const first = steps[0]
          const opts = first?.options ?? []
          
          // Accept True/False questions (2 options) or MCQ questions (4 options)
          // Filter out invalid questions (0, 1, or >4 options)
          const optionCount = Array.isArray(opts) ? opts.filter((opt: any) => opt && opt.trim()).length : 0
          return optionCount === 2 || optionCount === 4 || first?.type === 'true_false' || first?.type === 'mcq'
        } catch {
          return false
        }
      }

      const poolsByDifficulty: Array<{ difficulty: string; pool: any[]; unusedPool: any[] }> = []

      for (const difficulty of difficultyFallbackOrder) {
        const tier1 = (await fetchTier({ subject: true, level: true, difficulty }))
        const tier2 = tier1.length === 0 ? (await fetchTier({ subject: true, level: false, difficulty })) : []
        const tier3 = tier1.length === 0 && tier2.length === 0 ? (await fetchTier({ subject: false, level: true, difficulty })) : []
        const tier4 = tier1.length === 0 && tier2.length === 0 && tier3.length === 0
          ? (await fetchTier({ subject: false, level: false, difficulty }))
          : []

        const pool = tier1.length > 0 ? tier1 : tier2.length > 0 ? tier2 : tier3.length > 0 ? tier3 : tier4
        if (pool.length === 0) continue

        const unusedPool = usedQuestionIds.size > 0
          ? pool.filter((question: any) => !usedQuestionIds.has(String(question?.id ?? '')))
          : pool

        poolsByDifficulty.push({ difficulty, pool, unusedPool })
      }

      const preferredPool =
        poolsByDifficulty.find((entry) => entry.unusedPool.length > 0) ??
        poolsByDifficulty[0]

      if (!preferredPool) {
        console.error(`[${matchId}] ❌ No valid questions available for ranked difficulty gating`)
        throw new Error('No valid questions available')
      }

      const selectionPool = preferredPool.unusedPool.length > 0 ? preferredPool.unusedPool : preferredPool.pool

      if (preferredPool.difficulty !== targetDifficulty) {
        console.warn(
          `[${matchId}] ⚠️ Target difficulty ${targetDifficulty} had no unused questions. Falling back to ${preferredPool.difficulty}.`
        )
      }

      if (preferredPool.unusedPool.length === 0 && usedQuestionIds.size > 0) {
        console.warn(
          `[${matchId}] ⚠️ Unused question pool exhausted (used=${usedQuestionIds.size}, pool=${preferredPool.pool.length}, difficulty=${preferredPool.difficulty}). Falling back to allowing repeats.`
        )
      } else {
        console.log(
          `[${matchId}] ✅ No-repeat selection active (used=${usedQuestionIds.size}, pool=${preferredPool.pool.length}, unused=${preferredPool.unusedPool.length}, difficulty=${preferredPool.difficulty}).`
        )
      }

      // System B (Exclusion Memory): determine the archetype of the previous
      // round, then prefer questions with a different archetype. Never stall: if
      // excluding the last archetype empties the pool, fall back to the full pool.
      let lastArchetype: string | null = null
      if (lastQuestionId) {
        const fromPool = poolsByDifficulty
          .flatMap((entry) => entry.pool)
          .find((question: any) => String(question?.id ?? '') === lastQuestionId)
        if (fromPool) {
          lastArchetype = getArchetypeFromTags(fromPool.topic_tags)
        } else {
          try {
            const { data: lastRow } = await supabase
              .from('questions_v2')
              .select('topic_tags')
              .eq('id', lastQuestionId)
              .maybeSingle()
            if (lastRow) lastArchetype = getArchetypeFromTags((lastRow as any).topic_tags)
          } catch (err) {
            console.warn(`[${matchId}] ⚠️ Could not resolve last archetype:`, err)
          }
        }
      }

      let varietyPool = selectionPool
      if (lastArchetype) {
        const filtered = selectionPool.filter(
          (question: any) => getArchetypeFromTags(question?.topic_tags) !== lastArchetype
        )
        if (filtered.length > 0) {
          varietyPool = filtered
          console.log(
            `[${matchId}] 🔀 Archetype anti-clumping active: excluding ${lastArchetype} (${selectionPool.length}->${filtered.length}).`
          )
        } else {
          console.warn(
            `[${matchId}] ⚠️ Only ${lastArchetype} questions available; skipping archetype exclusion to avoid stall.`
          )
        }
      }

      // Randomize across the full eligible pool so matches do not feel like they are walking a fixed sequence.
      // Load the full row for a random pick; skip any row that turns out to be invalid.
      let selectedQuestion: any = null
      const candidates = [...varietyPool]
      for (let attempt = 0; attempt < 10 && candidates.length > 0 && !selectedQuestion; attempt++) {
        const pick = candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0]
        const { data: full, error: fullError } = await (supabase
          .from('questions_v2')
          .select('*')
          .eq('id', pick.id)
          .maybeSingle() as any)
        if (fullError) console.warn(`[${matchId}] ⚠️ Could not load question ${pick.id}:`, fullError)
        else if (full && isValidQuestion(full)) selectedQuestion = full
        else console.warn(`[${matchId}] ⚠️ Skipping invalid question ${pick.id}`)
      }
      if (!selectedQuestion) throw new Error('No valid questions available')
      console.log(`[${matchId}] 🎯 Selected question: ${selectedQuestion.id} - "${selectedQuestion.title}"`)

      // Atomic claim: UPDATE only if question_id IS NULL
      const { data: lock, error: lockError } = await (supabase
        .from('matches')
        .update({
          question_sent_at: new Date().toISOString(),
          question_id: (selectedQuestion as any).id,
        } as any)
        .eq('id', matchId)
        .is('question_id', null)
        .select('id, question_id')
        .maybeSingle() as any)

      if (lockError) {
        console.error(`[${matchId}] ❌ Lock error:`, lockError)
        throw lockError
      }

      if (!lock) {
        // Lost race condition
        console.log(`[${matchId}] ⚠️ Lost atomic lock, re-reading question_id...`)
        
        const { data: matchAfterRace } = await (supabase
          .from('matches')
          .select('question_id, question_sent_at')
          .eq('id', matchId)
          .single() as any)

        if (!matchAfterRace?.question_id) {
          throw new Error('Failed to claim question and no question found after race')
        }

        const { data: qAfterRace } = await (supabase
          .from('questions_v2')
          .select('*')
          .eq('id', matchAfterRace.question_id)
          .single() as any)

        if (!qAfterRace) {
          throw new Error(`Failed to fetch question ${matchAfterRace.question_id} after race`)
        }

        questionDb = qAfterRace
        console.log(`[${matchId}] ✅ Using question claimed by other instance: ${questionDb.id}`)
      } else {
        questionDb = selectedQuestion
        console.log(`[${matchId}] ✅ Won atomic lock, claimed question: ${questionDb.id}`)
      }
    }

    const questionPayload = redactQuestionForClient(questionDb)
    let stepsForDeadline: any[] = []
    try {
      stepsForDeadline = Array.isArray(questionDb.steps) ? questionDb.steps : JSON.parse(questionDb.steps ?? '[]')
    } catch {
      stepsForDeadline = []
    }
    const isMultiStepQuestion = Array.isArray(stepsForDeadline) && stepsForDeadline.length >= 2
    let roundDeadline: string | null = null
    if (isMultiStepQuestion) {
      const rawMainTimer = (questionDb as any)?.main_question_timer_seconds
      let mainQuestionTimerSeconds =
        typeof rawMainTimer === 'number' && Number.isFinite(rawMainTimer)
          ? rawMainTimer
          : Number.parseInt(String(rawMainTimer ?? 180), 10)

      if (!Number.isFinite(mainQuestionTimerSeconds)) {
        mainQuestionTimerSeconds = 180
      }

      mainQuestionTimerSeconds = Math.floor(mainQuestionTimerSeconds)

      if (mainQuestionTimerSeconds < 5 || mainQuestionTimerSeconds > 600) {
        mainQuestionTimerSeconds = Math.max(5, Math.min(600, mainQuestionTimerSeconds))
      }
      roundDeadline = new Date(Date.now() + mainQuestionTimerSeconds * 1000).toISOString()
    } else {
      const TIMEOUT_SECONDS = 60
      roundDeadline = new Date(Date.now() + TIMEOUT_SECONDS * 1000).toISOString()
    }

    // ===== Create or reuse match_rounds row with question_id (idempotent across Edge instances) =====
    let newRound: any = null

    // IDEMPOTENCY: another instance may have already created an active round (status main/steps)
    const { data: existingRound, error: existingRoundError } = await (supabase
      .from('match_rounds')
      .select('id, question_id, round_number, status')
      .eq('match_id', matchId)
      .in('status', ['main', 'steps'])
      .maybeSingle() as any)

    if (existingRoundError) {
      // This shouldn't normally happen; log and continue with insert path
      console.warn(`[${matchId}] ⚠️ Error checking existing round:`, existingRoundError)
    }

    if (existingRound) {
      console.log(`[${matchId}] ✅ Round already exists: ${existingRound.id}, reusing...`)
      newRound = { id: existingRound.id }
      if (typeof existingRound.round_number === 'number') {
        roundNumberForUpdate = existingRound.round_number
      }

      // Treat existing round as authoritative if question_id differs (keep both clients in sync)
      if (existingRound.question_id && existingRound.question_id !== questionDb.id) {
        console.warn(
          `[${matchId}] ⚠️ Existing round has different question_id (${existingRound.question_id}); re-fetching question to stay consistent`
        )
        const { data: existingQuestion, error: existingQuestionError } = await supabase
          .from('questions_v2')
          .select('*')
          .eq('id', existingRound.question_id)
          .single()

        if (existingQuestionError || !existingQuestion) {
          console.error(`[${matchId}] ❌ Failed to fetch existing round question:`, existingQuestionError)
        } else {
          questionDb = existingQuestion
        }
      }
    } else {
      // ===== Create new match_rounds row with question_id (single source of truth) =====
      const { data: insertedRound, error: roundError } = await (supabase
        .from('match_rounds')
        .insert({
          match_id: matchId,
          question_id: questionDb.id, // Single source of truth for question
          round_number: newRoundNumber,
          status: 'main', // For simple questions, will transition to 'results' when computed
          question_payload: questionPayload,
          round_deadline: roundDeadline
        } as any)
        .select('id')
        .single() as any)

      if (roundError || !insertedRound) {
        // Handle unique constraint violation gracefully (another instance created the round)
        if (
          roundError?.code === '23505' ||
          roundError?.message?.includes('unique') ||
          roundError?.message?.includes('duplicate')
        ) {
          console.log(
            `[${matchId}] ⚠️ Round insert hit unique constraint; another instance created it. Fetching existing...`
          )

          const { data: fetchedRound, error: fetchedRoundError } = await (supabase
            .from('match_rounds')
            .select('id, question_id, round_number, status')
            .eq('match_id', matchId)
            .in('status', ['main', 'steps'])
            .maybeSingle() as any)

          if (fetchedRoundError) {
            console.error(`[${matchId}] ❌ Error fetching existing round after constraint violation:`, fetchedRoundError)
            throw fetchedRoundError
          }

          if (!fetchedRound) {
            console.error(`[${matchId}] ❌ Failed to find round after constraint violation`)
            throw new Error('Failed to create or find match_rounds row')
          }

          console.log(`[${matchId}] ✅ Found round created by other instance: ${fetchedRound.id}`)
          newRound = { id: fetchedRound.id }
          if (typeof fetchedRound.round_number === 'number') {
            roundNumberForUpdate = fetchedRound.round_number
          }

          // Align questionDb with the fetched round if needed
          if (fetchedRound.question_id && fetchedRound.question_id !== questionDb.id) {
            const { data: fetchedQuestion, error: fetchedQuestionError } = await (supabase
              .from('questions_v2')
              .select('*')
              .eq('id', fetchedRound.question_id)
              .single() as any)

            if (fetchedQuestionError || !fetchedQuestion) {
              console.error(`[${matchId}] ❌ Failed to fetch question for existing round:`, fetchedQuestionError)
            } else {
              questionDb = fetchedQuestion
            }
          }
        } else {
          console.error(`[${matchId}] ❌ Failed to create match_rounds row:`, roundError)
          throw roundError || new Error('Failed to create match_rounds row')
        }
      } else {
        newRound = insertedRound
        console.log(`[${matchId}] ✅ Created match_rounds row: ${newRound.id} for round ${roundNumberForUpdate}`)
      }
    }

    if (!newRound?.id) {
      throw new Error('Failed to obtain round ID')
    }

    const { error: roundUpdateError } = await (supabase
      .from('match_rounds')
      .update({
        question_payload: questionPayload,
        round_deadline: roundDeadline
      } as any)
      .eq('id', newRound.id)
      .eq('match_id', matchId) as any)
    if (roundUpdateError) {
      console.warn(`[${matchId}] ⚠️ Failed to persist question payload for round ${newRound.id}:`, roundUpdateError)
    }

    // ===== Update matches with current_round_id and current_round_number =====
    const { error: updateError } = await (supabase
      .from('matches')
      .update({
        current_round_id: newRound.id,
        current_round_number: roundNumberForUpdate,
        // Keep question_id for backwards compatibility, but we read from match_rounds.question_id
        question_id: questionDb.id
      } as any)
      .eq('id', matchId) as any)

    if (updateError) {
      console.error(`[${matchId}] ❌ Failed to update matches with round info:`, updateError)
      throw updateError
    }

    console.log(`[${matchId}] ✅ Updated matches.current_round_id = ${newRound.id}, current_round_number = ${roundNumberForUpdate}`)

    // After obtaining questionDb, set it in gameState for idempotency
    const existingGameState = gameStates.get(matchId)
    if (existingGameState) {
      existingGameState.currentQuestion = questionDb
      existingGameState.roundNumber = roundNumberForUpdate
    } else {
      // Get match players for game state initialization
      const { data: matchData } = await (supabase
        .from('matches')
        .select('player1_id, player2_id')
        .eq('id', matchId)
        .single() as any)
      
      const newGameState: GameState = {
        currentPhase: 'question',
        currentStepIndex: 0,
        currentSegment: 'main',
        currentSubStepIndex: 0,
        mainQuestionTimer: null,
        segmentTimer: null,
        mainQuestionEndsAt: null,
        stepEndsAt: null,
        playerStepAnswers: new Map(),
        playerSubStepAnswers: new Map(),
        currentQuestion: questionDb,
        p1Id: matchData?.player1_id || null,
        p2Id: matchData?.player2_id || null,
        eliminatedPlayers: new Set(),
        roundNumber: roundNumberForUpdate,
        targetRoundsToWin: match.target_rounds_to_win || 3,
        playerRoundWins: new Map(),
        p1AllStepsComplete: false,
        p2AllStepsComplete: false,
        earlyAnswerRequests: new Set()
      }
      gameStates.set(matchId, newGameState)
    }
    
    console.log(`[${matchId}] ✅ Selected new question from DB: ${questionDb.id}`)
    await broadcastQuestion(matchId, questionDb, supabase, newRound.id)
  } catch (error) {
    console.error(`[${matchId}] ❌ Error in atomic question selection:`, error)
    
    // Send error to all sockets
    const matchSockets = sockets.get(matchId)
    if (matchSockets) {
      const errorEvent: GameErrorEvent = {
        type: 'GAME_ERROR',
        message: 'Failed to select question'
      }
      matchSockets.forEach(socket => {
        if (socket.readyState === WebSocket.OPEN) {
          try {
            socket.send(JSON.stringify(errorEvent))
          } catch (err) {
            console.error(`[${matchId}] Failed to send error event:`, err)
          }
        }
      })
    }
  }
}

/**
 * Check if both players are connected and broadcast BOTH_CONNECTED if so
 * @returns true if broadcast was successful, false otherwise
 */
async function checkAndBroadcastBothConnected(
  matchId: string,
  match: any,
  supabase: ReturnType<typeof createClient>
): Promise<boolean> {
  // Query database to check connection status (works across all instances!)
  // IMPORTANT: We check RIGHT BEFORE broadcasting to catch disconnects
  const connectionStatus = await fetchConnectionStatus(matchId, supabase)
  if (!connectionStatus) return false

  const botId = getBotPlayerId(match)
  const botRole =
    botId && match.player1_id === botId
      ? 'player1'
      : botId && match.player2_id === botId
        ? 'player2'
        : null

  const player1Fresh = botRole === 'player1' ? true : connectionStatus.player1Fresh
  const player2Fresh = botRole === 'player2' ? true : connectionStatus.player2Fresh
  const bothConnected = player1Fresh && player2Fresh

  const player1Label = botRole === 'player1'
    ? '🤖 Bot (virtual)'
    : connectionStatus.player1Fresh
      ? '✅ Connected'
      : connectionStatus.player1At
        ? '⚠️ Stale'
        : '❌ Not connected'
  const player2Label = botRole === 'player2'
    ? '🤖 Bot (virtual)'
    : connectionStatus.player2Fresh
      ? '✅ Connected'
      : connectionStatus.player2At
        ? '⚠️ Stale'
        : '❌ Not connected'

  console.log(`[${matchId}] Checking both connected status (fresh <= ${CONNECTION_TTL_MS / 1000}s):`)
  console.log(`  - Player1 (${match.player1_id}): ${player1Label}`)
  console.log(`  - Player2 (${match.player2_id}): ${player2Label}`)
  console.log(`  - Both connected: ${bothConnected ? '✅ YES' : '❌ NO'}`)

  // If not both connected, return false immediately (don't broadcast)
  if (!bothConnected) {
    const connectedCount = (player1Fresh ? 1 : 0) + (player2Fresh ? 1 : 0)
    console.log(`[${matchId}] ⏳ Waiting for both players - currently ${connectedCount}/2 connected`)
    return false
  }

  // Both are connected - proceed with broadcast
  console.log(`[${matchId}] ✅ Both players connected! Broadcasting BOTH_CONNECTED to local sockets...`)
  
  const matchSockets = sockets.get(matchId)
  console.log(`[${matchId}] Local socket map has ${matchSockets?.size || 0} socket(s) for this match`)
  
  if (!matchSockets || matchSockets.size === 0) {
    console.warn(`[${matchId}] ⚠️  No local sockets found for match (other instance may have the sockets)`)
    // This is not a failure - the other instance will handle it
    // Return true to prevent infinite retries
    return true
  }

  const bothConnectedMessage: BothConnectedEvent = {
    type: 'BOTH_CONNECTED',
    matchId: matchId
  }
  let sentCount = 0
  let skippedCount = 0
  
  matchSockets.forEach((s, index) => {
    console.log(`[${matchId}] Socket ${index + 1}/${matchSockets.size} readyState: ${s.readyState} (OPEN=1, CONNECTING=0, CLOSING=2, CLOSED=3)`)
    
    if (s.readyState === WebSocket.OPEN) {
      try {
        s.send(JSON.stringify(bothConnectedMessage))
        sentCount++
        console.log(`[${matchId}] ✅ Sent BOTH_CONNECTED to socket ${index + 1}`)
      } catch (error) {
        console.error(`[${matchId}] ❌ Error sending BOTH_CONNECTED to socket ${index + 1}:`, error)
        skippedCount++
      }
    } else {
      console.warn(`[${matchId}] ⚠️  Socket ${index + 1} not ready (readyState: ${s.readyState}), skipping`)
      skippedCount++
    }
  })
  
  console.log(`[${matchId}] 📊 Broadcast summary: ${sentCount} sent, ${skippedCount} skipped, ${matchSockets.size} total`)
  
  // Return true only if we successfully sent to at least one socket
  // This allows retries if broadcast completely failed
  const success = sentCount > 0
  if (!success) {
    console.error(`[${matchId}] ❌ WARNING: Failed to send BOTH_CONNECTED to any socket! Will retry...`)
  }
  
  return success
}

/**
 * Cleanup game state for a match
 */
function cleanupGameState(matchId: string): void {
  // Clear any async progress sweep interval for this match (per-instance)
  clearAsyncProgressSweep(matchId)

  const state = gameStates.get(matchId)
  if (state) {
    if (state.mainQuestionTimer) {
      clearTimeout(state.mainQuestionTimer)
    }
    if (state.segmentTimer) {
      clearTimeout(state.segmentTimer)
    }
    if (state.earlyAnswerPoll) {
      clearInterval(state.earlyAnswerPoll)
      state.earlyAnswerPoll = null
    }
    gameStates.delete(matchId)
  }
  clearBotTimeout(botSingleAnswerTimeouts, matchId)
  clearBotTimeout(botStepAnswerTimeouts, matchId)
  clearBotTimeout(botResultsAckTimeouts, matchId)
  // Also cleanup match state if match is over
  matchStates.delete(matchId)
}

// ============================================================================
// Multi-step helpers (steps + nested subSteps)
// ============================================================================
function normalizeSteps(rawSteps: any): any[] {
  try {
    if (Array.isArray(rawSteps)) return rawSteps
    if (typeof rawSteps === 'string') {
      const parsed = JSON.parse(rawSteps)
      return Array.isArray(parsed) ? parsed : []
    }
    return []
  } catch {
    return []
  }
}

function normalizeSubSteps(step: any): any[] {
  if (!step || typeof step !== 'object') return []
  const raw =
    step.subSteps ??
    step.sub_steps ??
    null

  if (Array.isArray(raw)) return raw

  const legacy = step.subStep ?? step.sub_step ?? null
  if (legacy && typeof legacy === 'object') return [legacy]
  return []
}

// ─── Answer-key sanitization ─────────────────────────────────────────────────
// Clients must never receive correct answers / explanations before the reveal
// phase; grading happens server-side and results events carry the reveal.

function sanitizeStepForClient(step: any): any {
  if (!step || typeof step !== 'object') return step
  const { correctAnswer: _ca, correct_answer: _ca2, explanation: _ex, ...rest } = step

  for (const key of ['subSteps', 'sub_steps']) {
    if (Array.isArray(rest[key])) {
      rest[key] = rest[key].map((sub: any) => sanitizeStepForClient(sub))
    }
  }
  for (const key of ['subStep', 'sub_step']) {
    if (rest[key] && typeof rest[key] === 'object') {
      rest[key] = sanitizeStepForClient(rest[key])
    }
  }

  return rest
}

function sanitizeQuestionForClient(question: any): any {
  if (!question || typeof question !== 'object') return question
  return {
    ...question,
    steps: normalizeSteps(question.steps).map((s: any) => sanitizeStepForClient(s)),
  }
}

// Each step's prompt and options reach the client only when that step starts
// (PHASE_CHANGE.currentStep). Up front, the client and the match_rounds row (which the two
// players can read) get just each step's id and marks: no prompts, options, answers or
// explanations, so nobody can read ahead or look up the answers.
function redactQuestionForClient(question: any): any {
  if (!question || typeof question !== 'object') return question
  return {
    ...question,
    steps: normalizeSteps(question.steps).map((s: any, i: number) => ({
      id: s?.id || '',
      index: typeof s?.index === 'number' ? s.index : i,
      type: s?.type || 'mcq',
      marks: s?.marks || 1,
      prompt: '',
      options: [],
    })),
  }
}

function coerceCorrectAnswerIndex(step: any): number {
  const raw = step?.correct_answer?.correctIndex ?? step?.correctAnswer ?? step?.correct_answer
  const n = Number(raw)
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return 0

  // Variable MCQ options: allow up to 6 options (0-5). Prefer clamping to the
  // actual option array length when available.
  const opts = step?.options
  const hardMax = 5
  const maxIndex = Array.isArray(opts)
    ? Math.max(0, Math.min(hardMax, opts.length - 1))
    : hardMax

  return n <= maxIndex ? n : 0
}

function coercePrompt(step: any): string {
  const p = step?.prompt ?? step?.question ?? ''
  return typeof p === 'string' ? p : String(p ?? '')
}

function coerceOptions(step: any): string[] {
  const opts = step?.options
  if (!Array.isArray(opts)) return []
  return opts.map((o: any) => (o ?? '').toString())
}

function isBotId(id: string | null | undefined): boolean {
  return Boolean(id && id === BOT_PLAYER_ID)
}

function getBotPlayerId(matchRow: { player1_id?: string | null; player2_id?: string | null } | null | undefined): string | null {
  if (!matchRow) return null
  if (isBotId(matchRow.player1_id)) return matchRow.player1_id as string
  if (isBotId(matchRow.player2_id)) return matchRow.player2_id as string
  return null
}

function isIdleBotMatch(matchRow: { bot_behavior?: string | null } | null | undefined): boolean {
  return matchRow?.bot_behavior === 'idle'
}

// Each step lasts STEP_SECONDS: the step question shows alone for STEP_READING_SECONDS,
// then the options appear for the rest (15 s). The database functions use the same 20 s.
const STEP_SECONDS = 20
const STEP_READING_SECONDS = 5
// Clocks differ a little between players and the server: only answers that arrive more than
// this long before the options open are refused.
const READING_TIME_TOLERANCE_MS = 2000

// Fair play: what the player's browser reports about leaving the tab. Players may leave freely;
// this is only recorded (match_step_focus_v1) and scored in an admin-only report.
type FocusReport = { awayMs: number; leaves: number; firstLeaveMs: number | null; mainAwayMs: number }

function clampMs(value: unknown, max: number): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.min(Math.round(n), max)
}

function parseFocusReport(raw: any): FocusReport | null {
  if (!raw || typeof raw !== 'object') return null
  const first = raw.firstLeaveMs
  return {
    awayMs: clampMs(raw.awayMs, 600_000),
    leaves: clampMs(raw.leaves, 100),
    firstLeaveMs: first === null || first === undefined ? null : clampMs(first, 600_000),
    mainAwayMs: clampMs(raw.mainAwayMs, 3_600_000),
  }
}

// Best-effort: never blocks or fails the answer.
function recordStepFocus(
  supabase: ReturnType<typeof createClient>,
  row: {
    matchId: string; roundIndex: number; questionId: string | null; playerId: string
    stepIndex: number; segment: 'main' | 'sub'; subStepIndex: number; isCorrect: boolean
    segmentEndsAt: string | null; focus: FocusReport | null
  }
): void {
  if (isBotId(row.playerId)) return
  let answerMs: number | null = null
  if (row.segmentEndsAt) {
    const endsAt = new Date(row.segmentEndsAt).getTime()
    if (Number.isFinite(endsAt)) {
      const optionsOpenAt = endsAt - (STEP_SECONDS - STEP_READING_SECONDS) * 1000
      answerMs = Math.max(0, Date.now() - optionsOpenAt)
    }
  }
  const f = row.focus
  void (supabase
    .from('match_step_focus_v1')
    .upsert({
      match_id: row.matchId,
      round_index: row.roundIndex,
      question_id: row.questionId,
      player_id: row.playerId,
      step_index: row.stepIndex,
      segment: row.segment,
      sub_step_index: row.subStepIndex,
      is_correct: row.isCorrect,
      answer_ms: answerMs,
      away_ms: f?.awayMs ?? 0,
      leaves: f?.leaves ?? 0,
      first_leave_ms: f?.firstLeaveMs ?? null,
      main_away_ms: f?.mainAwayMs ?? 0,
    } as any, { onConflict: 'match_id,round_index,player_id,step_index,segment,sub_step_index', ignoreDuplicates: true }) as any)
    .then(({ error }: any) => {
      if (error) console.warn(`[${row.matchId}] fair-play focus insert failed:`, error.message ?? error)
    })
}

/** True when an answer arrives in the step's reading time, before its options are shown. */
function isInReadingTime(stepEndsAt: string | null | undefined): boolean {
  if (!stepEndsAt) return false
  const endsAt = new Date(stepEndsAt).getTime()
  if (!Number.isFinite(endsAt)) return false
  const optionsOpenAt = endsAt - (STEP_SECONDS - STEP_READING_SECONDS) * 1000
  return Date.now() < optionsOpenAt - READING_TIME_TOLERANCE_MS
}

function randomBotDelayMs(): number {
  const min = Math.max(0, BOT_ANSWER_MIN_DELAY_MS)
  const max = Math.max(min, BOT_ANSWER_MAX_DELAY_MS)
  return Math.floor(min + Math.random() * (max - min + 1))
}

function pickRandomAnswerIndex(options: any[]): number {
  if (!Array.isArray(options) || options.length === 0) return 0
  const maxIndex = Math.min(5, Math.max(0, options.length - 1))
  return Math.floor(Math.random() * (maxIndex + 1))
}

function getSegmentStep(
  questionDb: any,
  stepIndex: number,
  segment: 'main' | 'sub',
  subStepIndex: number
): any | null {
  const steps = normalizeSteps(questionDb?.steps)
  const mainStep = steps[stepIndex]
  if (!mainStep) return null
  if (segment === 'sub') {
    const subSteps = normalizeSubSteps(mainStep)
    return subSteps[subStepIndex] ?? null
  }
  return mainStep
}

function clearBotTimeout(map: Map<string, number>, key: string): void {
  const existing = map.get(key)
  if (existing) {
    clearTimeout(existing)
  }
  map.delete(key)
}

function scheduleBotResultsAck(
  matchId: string,
  botId: string,
  supabase: ReturnType<typeof createClient>
): void {
  clearBotTimeout(botResultsAckTimeouts, matchId)
  const timeoutId = setTimeout(() => {
    handleReadyForNextRound(matchId, botId, BOT_NOOP_SOCKET, supabase).catch((error) => {
      console.warn(`[${matchId}] ⚠️ Bot READY_FOR_NEXT_ROUND failed:`, error)
    })
  }, BOT_RESULTS_ACK_DELAY_MS) as unknown as number
  botResultsAckTimeouts.set(matchId, timeoutId)
}

async function maybeScheduleBotResultsAck(
  matchId: string,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  const { data: matchRow } = await (supabase
    .from('matches')
    .select('player1_id, player2_id, winner_id')
    .eq('id', matchId)
    .single() as any)
  const botId = getBotPlayerId(matchRow)
  if (!botId || matchRow?.winner_id) return
  scheduleBotResultsAck(matchId, botId, supabase)
}

async function submitBotSingleAnswer(
  matchId: string,
  botId: string,
  questionDb: any,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  const steps = normalizeSteps(questionDb?.steps)
  const mainStep = steps[0] ?? {}
  const options = coerceOptions(mainStep)
  const answerIndex = pickRandomAnswerIndex(options)

  const { data, error } = await (supabase.rpc('submit_round_answer_v2', {
    p_match_id: matchId,
    p_player_id: botId,
    p_answer: answerIndex
  } as any) as any)

  if (error) {
    console.error(`[${matchId}] ❌ Bot submit_round_answer_v2 failed:`, error)
    return
  }
  if (!data?.success) {
    console.error(`[${matchId}] ❌ Bot RPC returned error:`, data?.error || data?.reason)
    return
  }

  if (data.both_answered && data.results_payload) {
    const existingTimeout = matchTimeouts.get(matchId)
    if (existingTimeout) {
      clearTimeout(existingTimeout)
      matchTimeouts.delete(matchId)
      console.log(`[${matchId}] ✅ [BOT] Cleared timeout - both players answered early`)
    }

    await backfillResultsRoundId(matchId, supabase, {
      resultsRoundId: data.results_round_id,
      resultsPayload: data.results_payload
    })

    const resultsRoundId = data.results_round_id ?? data.results_payload?.round_id ?? null
    if (resultsRoundId) {
      const { error: ackResetError } = await (supabase
        .from('match_rounds')
        .update({
          p1_results_ack_at: null,
          p2_results_ack_at: null
        } as any)
        .eq('id', resultsRoundId)
        .eq('match_id', matchId) as any)
      if (ackResetError) {
        console.warn(`[${matchId}] ⚠️ Failed to reset results acks for round ${resultsRoundId}:`, ackResetError)
      }
    }

    const resultsEvent = {
      type: 'RESULTS_RECEIVED',
      results_payload: data.results_payload,
      results_version: data.results_version || 0,
      round_number: data.results_payload?.round_number || 0
    }
    broadcastToMatch(matchId, resultsEvent)

    const matchState = matchStates.get(matchId)
    if (matchState) {
      matchState.p1ResultsAcknowledged = false
      matchState.p2ResultsAcknowledged = false
      matchState.roundTransitionInProgress = false
    }

    scheduleBotResultsAck(matchId, botId, supabase)
  } else {
    const { data: matchData } = await (supabase
      .from('matches')
      .select('player1_id, player2_id')
      .eq('id', matchId)
      .single() as any)
    if (matchData?.player1_id && matchData?.player2_id) {
      const isP1 = matchData.player1_id === botId
      const answerReceivedEvent: AnswerReceivedEvent = {
        type: 'ANSWER_RECEIVED',
        player: isP1 ? 'player1' : 'player2',
        waiting_for_opponent: true
      }
      broadcastToMatch(matchId, answerReceivedEvent)
    }
  }
}

function scheduleBotSingleAnswer(
  matchId: string,
  matchRow: { player1_id?: string | null; player2_id?: string | null },
  questionDb: any,
  supabase: ReturnType<typeof createClient>
): void {
  const botId = getBotPlayerId(matchRow)
  if (!botId) return
  clearBotTimeout(botSingleAnswerTimeouts, matchId)
  const timeoutId = setTimeout(() => {
    submitBotSingleAnswer(matchId, botId, questionDb, supabase).catch((error) => {
      console.warn(`[${matchId}] ⚠️ Bot submit answer failed:`, error)
    })
  }, randomBotDelayMs()) as unknown as number
  botSingleAnswerTimeouts.set(matchId, timeoutId)
}

async function broadcastBotCompletionAndMaybeResults(
  matchId: string,
  matchRow: { player1_id?: string | null; player2_id?: string | null },
  roundId: string,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  const playerIds = [matchRow.player1_id, matchRow.player2_id].filter(Boolean) as string[]
  if (playerIds.length === 0) return

  const { data: rows } = await (supabase
    .from('match_round_player_progress_v1')
    .select('player_id, completed_at')
    .eq('match_id', matchId)
    .eq('round_id', roundId)
    .in('player_id', playerIds) as any)

  const byPlayer = new Map<string, any>()
  ;(rows || []).forEach((row: any) => byPlayer.set(row.player_id, row))

  const p1Complete = !!(matchRow.player1_id && byPlayer.get(matchRow.player1_id)?.completed_at)
  const p2Complete = !!(matchRow.player2_id && byPlayer.get(matchRow.player2_id)?.completed_at)

  const waitingEvent: AllStepsCompleteWaitingEvent = {
    type: 'ALL_STEPS_COMPLETE_WAITING',
    p1Complete,
    p2Complete
  }
  if (matchRow.player1_id) sendToPlayer(matchId, matchRow.player1_id, waitingEvent)
  if (matchRow.player2_id) sendToPlayer(matchId, matchRow.player2_id, waitingEvent)

  if (p1Complete && p2Complete) {
    await computeAndBroadcastMultiStepResultsV3(matchId, roundId, supabase)
  }
}

async function runBotStepOnce(
  matchId: string,
  questionDb: any,
  supabase: ReturnType<typeof createClient>,
  attempt: number = 0
): Promise<void> {
  const { data: matchRow } = await (supabase
    .from('matches')
    .select('id, status, winner_id, current_round_id, player1_id, player2_id')
    .eq('id', matchId)
    .single() as any)

  const botId = getBotPlayerId(matchRow)
  if (!botId) return
  if (!matchRow || matchRow.winner_id || matchRow.status !== 'in_progress') return
  const roundId = matchRow.current_round_id as string | null
  if (!roundId) return

  const { error: initError } = await (supabase.rpc('init_round_progress_v1', {
    p_match_id: matchId,
    p_round_id: roundId
  } as any) as any)
  if (initError) {
    console.warn(`[${matchId}] ⚠️ Bot init_round_progress_v1 failed:`, initError)
  }

  const { data: progress } = await (supabase
    .from('match_round_player_progress_v1')
    .select('*')
    .eq('match_id', matchId)
    .eq('round_id', roundId)
    .eq('player_id', botId)
    .maybeSingle() as any)

  if (!progress) {
    if (attempt < 3) {
      scheduleBotStepLoop(matchId, questionDb, supabase, attempt + 1)
    }
    return
  }

  if (progress.completed_at) {
    await broadcastBotCompletionAndMaybeResults(matchId, matchRow, roundId, supabase)
    return
  }

  const stepIndex = Number(progress.current_step_index ?? 0)
  const segment = progress.current_segment === 'sub' ? 'sub' : 'main'
  const subStepIndex = segment === 'sub' ? Number(progress.current_sub_step_index ?? 0) : 0
  const segmentStep = getSegmentStep(questionDb, stepIndex, segment, subStepIndex)
  const options = coerceOptions(segmentStep)
  const answerIndex = pickRandomAnswerIndex(options)
  const correctAnswer = coerceCorrectAnswerIndex(segmentStep)
  const isCorrect = answerIndex === correctAnswer

  const { data: submitResult, error: submitError } = await (supabase.rpc('submit_segment_v1', {
    p_match_id: matchId,
    p_round_id: roundId,
    p_player_id: botId,
    p_step_index: stepIndex,
    p_segment: segment,
    p_answer_index: answerIndex,
    p_is_correct: isCorrect
  } as any) as any)

  if (submitError || !submitResult?.success) {
    console.warn(`[${matchId}] ⚠️ Bot submit_segment_v1 failed:`, submitError || submitResult)
    if (attempt < 3) {
      scheduleBotStepLoop(matchId, questionDb, supabase, attempt + 1)
    }
    return
  }

  if (submitResult?.out_of_sync && submitResult?.canonical) {
    scheduleBotStepLoop(matchId, questionDb, supabase)
    return
  }

  const completed = submitResult?.completed === true || submitResult?.already_completed === true
  if (completed) {
    await broadcastBotCompletionAndMaybeResults(matchId, matchRow, roundId, supabase)
    return
  }

  scheduleBotStepLoop(matchId, questionDb, supabase)
}

function scheduleBotStepLoop(
  matchId: string,
  questionDb: any,
  supabase: ReturnType<typeof createClient>,
  attempt: number = 0
): void {
  clearBotTimeout(botStepAnswerTimeouts, matchId)
  const timeoutId = setTimeout(() => {
    runBotStepOnce(matchId, questionDb, supabase, attempt).catch((error) => {
      console.warn(`[${matchId}] ⚠️ Bot step loop failed:`, error)
    })
  }, STEP_READING_SECONDS * 1000 + randomBotDelayMs()) as unknown as number
  botStepAnswerTimeouts.set(matchId, timeoutId)
}

function startBotStepLoop(
  matchId: string,
  matchRow: { player1_id?: string | null; player2_id?: string | null; bot_behavior?: string | null },
  questionDb: any,
  supabase: ReturnType<typeof createClient>
): void {
  const botId = getBotPlayerId(matchRow)
  if (isIdleBotMatch(matchRow)) return
  if (!botId) return
  scheduleBotStepLoop(matchId, questionDb, supabase)
}

/**
 * Transition from main question phase to steps phase
 */
async function transitionToSteps(
  matchId: string,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  const state = gameStates.get(matchId)
  if (!state || state.currentPhase !== 'main_question') {
    console.warn(`[${matchId}] ⚠️ Cannot transition to steps - invalid state`)
    return
  }

  // Clear main question timer
  if (state.mainQuestionTimer) {
    clearTimeout(state.mainQuestionTimer)
    state.mainQuestionTimer = null
  }

  // Stop watching for early-answer consensus; we're leaving the main phase.
  if (state.earlyAnswerPoll) {
    clearInterval(state.earlyAnswerPoll)
    state.earlyAnswerPoll = null
  }

  state.currentPhase = 'steps'
  state.currentStepIndex = 0
  state.currentSegment = 'main'
  state.currentSubStepIndex = 0
  // Reset eliminated players for new round (should already be clear, but ensure it)
  state.eliminatedPlayers.clear()
  // Reset step completion flags
  state.p1AllStepsComplete = false
  state.p2AllStepsComplete = false

  const steps = Array.isArray(state.currentQuestion.steps) 
    ? state.currentQuestion.steps 
    : JSON.parse(state.currentQuestion.steps ?? '[]')
  
  if (steps.length === 0) {
    console.error(`[${matchId}] ❌ No steps found`)
    return
  }

  const currentStep = steps[0]
  const stepSeconds = STEP_SECONDS
  const stepEndsAt = new Date(Date.now() + stepSeconds * 1000).toISOString()
  state.stepEndsAt = stepEndsAt

  let matchRow: any | null = null

  // Prefer DB-driven per-player async step progression if available.
  // This is what enables "answer → advance immediately" without waiting for the opponent/timer.
  try {
    const { data: matchRowData, error: matchError } = await (supabase
      .from('matches')
      .select('current_round_id, player1_id, player2_id, bot_behavior')
      .eq('id', matchId)
      .single() as any)

    if (!matchError && matchRowData?.current_round_id) {
      matchRow = matchRowData
      const roundId = matchRowData.current_round_id as string

      const { error: initError } = await (supabase.rpc('init_round_progress_v1', {
        p_match_id: matchId,
        p_round_id: roundId
      } as any) as any)

      if (!initError) {
        // If init placed players in main-question sentinel (-1), advance them into step 0 now.
        const playerIds = [matchRowData.player1_id, matchRowData.player2_id].filter(Boolean) as string[]
        // Players who already answered early are past step 0 - only move the ones still on
        // the main question, and only send step 1 to them (never pull an early player back).
        let movedRows: any[] = []
        if (playerIds.length > 0) {
          const { data: movedData, error: progressUpdateError } = await (supabase
            .from('match_round_player_progress_v1')
            .update({
              current_step_index: 0,
              current_segment: 'main',
              segment_ends_at: stepEndsAt,
              updated_at: new Date().toISOString()
            } as any)
            .eq('match_id', matchId)
            .eq('round_id', roundId)
            .in('player_id', playerIds)
            .lt('current_step_index', 0)
            .select('*') as any)

          if (progressUpdateError) {
            console.warn(`[${matchId}] ⚠️ Failed to advance progress from main-question sentinel:`, progressUpdateError)
          } else if (Array.isArray(movedData)) {
            movedRows = movedData
          }
        }

        state.progressMode = 'async'
        ensureAsyncProgressSweep(matchId, supabase)

        const asyncPhaseChangeEvent: PhaseChangeEvent = {
          type: 'PHASE_CHANGE',
          matchId,
          phase: 'steps',
          stepIndex: 0,
          segment: 'main',
          subStepIndex: 0,
          totalSteps: steps.length,
          stepEndsAt,
          progressMode: 'async',
          currentStep: {
            id: currentStep.id || '',
            prompt: currentStep.prompt || currentStep.question || '',
            options: Array.isArray(currentStep.options) ? currentStep.options : [],
            marks: currentStep.marks || 0
          }
        }

        // Send step 1 only to players this call moved (players on another server instance
        // are picked up by that instance's sweep from the same DB rows).
        for (const row of movedRows) {
          const pid = row.player_id as string
          sendToPlayer(matchId, pid, asyncPhaseChangeEvent)
          setLastAsyncProgressKey(matchId, pid, progressKeyFromRow(row))
        }
        if (!lastAsyncProgressKeys.get(matchId)?.has('__completion__')) {
          setLastAsyncProgressKey(matchId, '__completion__', 'false|false')
        }

        // Kick off bot progression for step segments.
        startBotStepLoop(matchId, matchRowData, state.currentQuestion, supabase)
        return
      } else {
        console.warn(`[${matchId}] ⚠️ init_round_progress_v1 not available; falling back to legacy shared step progression`, initError)
      }
    } else if (matchError) {
      console.warn(`[${matchId}] ⚠️ Could not query matches.current_round_id for async progression`, matchError)
    }
  } catch (err) {
    console.warn(`[${matchId}] ⚠️ Async step init error; falling back to legacy`, err)
  }

  const phaseChangeEvent: PhaseChangeEvent = {
    type: 'PHASE_CHANGE',
    matchId,
    phase: 'steps',
    stepIndex: 0,
    segment: 'main',
    subStepIndex: 0,
    totalSteps: steps.length,
    stepEndsAt,
    currentStep: {
      id: currentStep.id || '',
      prompt: currentStep.prompt || currentStep.question || '',
      options: Array.isArray(currentStep.options) ? currentStep.options : [],
      marks: currentStep.marks || 0
    }
  }

  broadcastToMatch(matchId, phaseChangeEvent)

  if (!matchRow) {
    const { data: matchRowData } = await (supabase
      .from('matches')
      .select('player1_id, player2_id, bot_behavior')
      .eq('id', matchId)
      .single() as any)
    if (matchRowData) matchRow = matchRowData
  }

  if (matchRow) {
    startBotStepLoop(matchId, matchRow, state.currentQuestion, supabase)
  }

  // Start segment timer
  if (state.segmentTimer) {
    clearTimeout(state.segmentTimer)
  }
  const segmentTimerId = setTimeout(() => {
    checkStepTimeout(matchId, 0, 'main', 0, supabase)
  }, stepSeconds * 1000) as unknown as number
  state.segmentTimer = segmentTimerId
  console.log(`[${matchId}] ⏰ Started step 0 main timer (${stepSeconds}s)`)
}

/**
 * Check for segment timeout (main or sub) and advance the match state.
 * Timeout is treated as "no answer" (null) for that segment.
 */
async function checkStepTimeout(
  matchId: string,
  stepIndex: number,
  segment: 'main' | 'sub',
  subStepIndex: number,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  const state = gameStates.get(matchId)
  if (!state || state.currentPhase !== 'steps') {
    return
  }
  if (
    state.currentStepIndex !== stepIndex ||
    state.currentSegment !== segment ||
    state.currentSubStepIndex !== subStepIndex
  ) {
    // Stale timeout from an older segment
    return
  }

  const steps = normalizeSteps(state.currentQuestion.steps)
  const currentStep = steps[stepIndex]
  const subSteps = normalizeSubSteps(currentStep)

  const roundIndex = Math.max(0, (state.roundNumber || 1) - 1)

  const ensureMaps = (playerId: string) => {
    if (!state.playerStepAnswers.has(playerId)) state.playerStepAnswers.set(playerId, new Map())
    if (!state.playerSubStepAnswers.has(playerId)) state.playerSubStepAnswers.set(playerId, new Map())
  }

  const hasMain = (playerId: string) => (state.playerStepAnswers.get(playerId) || new Map()).has(stepIndex)
  const hasSub = (playerId: string) => {
    const perPlayer = state.playerSubStepAnswers.get(playerId)
    const perStep = perPlayer?.get(stepIndex)
    return !!perStep?.has(subStepIndex)
  }

  const players = [state.p1Id, state.p2Id].filter(Boolean) as string[]
  for (const pid of players) {
    ensureMaps(pid)

    const alreadyAnswered = segment === 'main' ? hasMain(pid) : hasSub(pid)
    if (alreadyAnswered) continue

    // Record timeout as null answer (incorrect)
    if (segment === 'main') {
      state.playerStepAnswers.get(pid)!.set(stepIndex, null)
    } else {
      const perPlayer = state.playerSubStepAnswers.get(pid)!
      if (!perPlayer.has(stepIndex)) perPlayer.set(stepIndex, new Map())
      perPlayer.get(stepIndex)!.set(subStepIndex, null)
    }

    // Persist (best-effort) for cross-instance visibility
    try {
      (supabase
        .from('match_step_answers_v2')
        .upsert({
          match_id: matchId,
          round_index: roundIndex,
          question_id: state.currentQuestion?.id ?? '',
          player_id: pid,
          step_index: stepIndex,
          segment: segment,
          sub_step_index: segment === 'sub' ? subStepIndex : 0,
          selected_option: null,
          is_correct: false,
          response_time_ms: 0
        } as any, {
          onConflict: 'match_id,round_index,player_id,question_id,step_index,segment,sub_step_index'
        }) as any)
        .then(({ error }: any) => {
          if (error) {
            console.error(`[${matchId}] ❌ [TIMEOUT] DB upsert error for step ${stepIndex} ${segment}${segment === 'sub' ? `#${subStepIndex}` : ''}:`, error)
          }
        })
        .catch(() => {})
    } catch {
      // ignore
    }
  }

  // Advance to next segment/step (or results)
  await moveToNextStep(matchId, supabase, null)
}

/**
 * Move to next step or calculate results
 * @param playerId - Optional player ID who triggered this (for completion tracking)
 */
async function moveToNextStep(
  matchId: string,
  supabase: ReturnType<typeof createClient>,
  playerId: string | null = null
): Promise<void> {
  const state = gameStates.get(matchId)
  if (!state || state.currentPhase !== 'steps') {
    console.warn(`[${matchId}] ⚠️ Cannot move to next step - invalid state`)
    return
  }

  // Clear current segment timer
  if (state.segmentTimer) {
    clearTimeout(state.segmentTimer)
    state.segmentTimer = null
  }

  const steps = normalizeSteps(state.currentQuestion.steps)
  if (steps.length === 0) {
    console.error(`[${matchId}] ❌ No steps found during moveToNextStep`)
    return
  }

  const currentMainStep = steps[state.currentStepIndex]
  const currentSubSteps = normalizeSubSteps(currentMainStep)

  let nextStepIndex = state.currentStepIndex
  let nextSegment: 'main' | 'sub' = 'main'
  let nextSubStepIndex = 0

  if (state.currentSegment === 'main') {
    if (currentSubSteps.length > 0) {
      nextSegment = 'sub'
      nextSubStepIndex = 0
    } else {
      nextStepIndex = state.currentStepIndex + 1
      nextSegment = 'main'
      nextSubStepIndex = 0
    }
  } else {
    // segment === 'sub'
    if (currentSubSteps.length > 0 && (state.currentSubStepIndex + 1) < currentSubSteps.length) {
      nextSegment = 'sub'
      nextSubStepIndex = state.currentSubStepIndex + 1
    } else {
      nextStepIndex = state.currentStepIndex + 1
      nextSegment = 'main'
      nextSubStepIndex = 0
    }
  }

  // Completed all steps/segments
  if (nextStepIndex >= steps.length) {
    console.log(`[${matchId}] ✅ All steps complete - calculating results`)
    await calculateStepResults(matchId, supabase)
    return
  }

  // Update state to new segment
  state.currentStepIndex = nextStepIndex
  state.currentSegment = nextSegment
  state.currentSubStepIndex = nextSubStepIndex

  const mainStep = steps[nextStepIndex]
  const subSteps = normalizeSubSteps(mainStep)
  const segmentStep = nextSegment === 'main' ? mainStep : subSteps[nextSubStepIndex]

  const seconds = STEP_SECONDS

  const stepEndsAt = new Date(Date.now() + seconds * 1000).toISOString()
  state.stepEndsAt = stepEndsAt

  const phaseChangeEvent: PhaseChangeEvent = {
    type: 'PHASE_CHANGE',
    matchId,
    phase: 'steps',
    stepIndex: nextStepIndex,
    segment: nextSegment,
    subStepIndex: nextSubStepIndex,
    totalSteps: steps.length,
    stepEndsAt,
    currentStep: {
      id: segmentStep?.id || '',
      prompt: coercePrompt(segmentStep),
      options: coerceOptions(segmentStep),
      // Show the main step marks (sub-steps don't award marks themselves)
      marks: mainStep?.marks || 0
    }
  }

  broadcastToMatch(matchId, phaseChangeEvent)

  // Start timer for next segment
  const timerId = setTimeout(() => {
    checkStepTimeout(matchId, nextStepIndex, nextSegment, nextSubStepIndex, supabase)
  }, seconds * 1000) as unknown as number

  state.segmentTimer = timerId
  console.log(`[${matchId}] ⏰ Started step ${nextStepIndex} ${nextSegment}${nextSegment === 'sub' ? `#${nextSubStepIndex}` : ''} timer (${seconds}s)`)
}

/**
 * Calculate results for all steps
 */
async function calculateStepResults(
  matchId: string,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  console.log(`[${matchId}] *** calculateStepResults CALLED ***`)
  const state = gameStates.get(matchId)
  if (!state) {
    console.error(`[${matchId}] *** ERROR: Cannot calculate results - no game state ***`)
    return
  }

  // Clear current segment timer
  if (state.segmentTimer) {
    clearTimeout(state.segmentTimer)
    state.segmentTimer = null
  }

  const steps = normalizeSteps(state.currentQuestion.steps)
  
  const p1Answers = state.playerStepAnswers.get(state.p1Id || '') || new Map()
  const p2Answers = state.playerStepAnswers.get(state.p2Id || '') || new Map()
  const p1SubAnswers = state.playerSubStepAnswers.get(state.p1Id || '') || new Map()
  const p2SubAnswers = state.playerSubStepAnswers.get(state.p2Id || '') || new Map()

  console.log(`[${matchId}] 🔍 calculateStepResults: p1Id=${state.p1Id}, p2Id=${state.p2Id}`)
  console.log(`[${matchId}] 🔍 calculateStepResults: p1Answers.size=${p1Answers.size}, p2Answers.size=${p2Answers.size}`)
  console.log(`[${matchId}] 🔍 calculateStepResults: p1Answers keys=[${Array.from(p1Answers.keys()).join(', ')}], p2Answers keys=[${Array.from(p2Answers.keys()).join(', ')}]`)
  console.log(`[${matchId}] 🔍 calculateStepResults: all stored player IDs=[${Array.from(state.playerStepAnswers.keys()).join(', ')}]`)

  // Format step results for RPC call
  const stepResultsArray: any[] = []

  steps.forEach((step: any, index: number) => {
    const mainCorrectAnswer = coerceCorrectAnswerIndex(step)
    const marks = Number(step?.marks ?? 0) || 0

    const p1MainAnswer = (p1Answers.get(index) ?? null) as number | null
    const p2MainAnswer = (p2Answers.get(index) ?? null) as number | null

    const p1MainCorrect = p1MainAnswer !== null && p1MainAnswer === mainCorrectAnswer
    const p2MainCorrect = p2MainAnswer !== null && p2MainAnswer === mainCorrectAnswer

    const subSteps = normalizeSubSteps(step)
    const hasSubSteps = subSteps.length > 0

    const subCorrectAnswers: number[] = []
    const p1SubAnswerIndices: Array<number | null> = []
    const p2SubAnswerIndices: Array<number | null> = []

    let p1AllSubCorrect = true
    let p2AllSubCorrect = true

    for (let j = 0; j < subSteps.length; j++) {
      const sub = subSteps[j]
      const subCorrect = coerceCorrectAnswerIndex(sub)
      subCorrectAnswers.push(subCorrect)

      const p1Sub = (p1SubAnswers.get(index)?.get(j) ?? null) as number | null
      const p2Sub = (p2SubAnswers.get(index)?.get(j) ?? null) as number | null

      p1SubAnswerIndices.push(p1Sub)
      p2SubAnswerIndices.push(p2Sub)

      if (p1Sub === null || p1Sub !== subCorrect) p1AllSubCorrect = false
      if (p2Sub === null || p2Sub !== subCorrect) p2AllSubCorrect = false
    }

    const p1PartCorrect = p1MainCorrect && (!hasSubSteps || p1AllSubCorrect)
    const p2PartCorrect = p2MainCorrect && (!hasSubSteps || p2AllSubCorrect)

    const p1StepMarks = p1PartCorrect ? marks : 0
    const p2StepMarks = p2PartCorrect ? marks : 0

    stepResultsArray.push({
      stepIndex: index,
      marks,
      hasSubSteps,
      totalSubSteps: subSteps.length,

      mainCorrectAnswer,
      subCorrectAnswers,

      p1MainAnswerIndex: p1MainAnswer,
      p2MainAnswerIndex: p2MainAnswer,
      p1SubAnswerIndices,
      p2SubAnswerIndices,

      p1PartCorrect,
      p2PartCorrect,
      p1StepAwarded: p1StepMarks,
      p2StepAwarded: p2StepMarks,

      // Legacy v2 fields (compute_multi_step_results_v2 sums these)
      correctAnswer: mainCorrectAnswer,
      p1AnswerIndex: p1MainAnswer,
      p2AnswerIndex: p2MainAnswer,
      p1Marks: p1StepMarks,
      p2Marks: p2StepMarks
    })
  })

  // Get current round_id from database
  const { data: matchData, error: matchError } = await (supabase
    .from('matches')
    .select('current_round_id')
    .eq('id', matchId)
    .single() as any)

  if (matchError || !matchData?.current_round_id) {
    console.error(`[${matchId}] ❌ Failed to get current_round_id:`, matchError)
    // DO NOT broadcast WS-only results - would break cross-instance sync
    // If we can't get round_id, we can't write to DB → no canonical state → let client timeout/recover
    return
  }

  // V3: DB-driven multi-step results (reads from match_step_answers_v2; supports async segments)
  await computeAndBroadcastMultiStepResultsV3(matchId, matchData.current_round_id, supabase)
  return

  // Call database RPC to compute results and write to database
  console.log(`[${matchId}] 📊 Calling compute_multi_step_results_v2 RPC with ${stepResultsArray.length} steps`)
  const { data: rpcResult, error: rpcError } = await (supabase.rpc('compute_multi_step_results_v2', {
    p_match_id: matchId,
    p_round_id: matchData.current_round_id,
    p_step_results: stepResultsArray as any
  } as any) as any)

  if (rpcError) {
    console.error(`[${matchId}] ❌ Error calling compute_multi_step_results_v2:`, rpcError)
    // DO NOT broadcast WS-only results here - would break cross-instance sync
    // If RPC fails, we don't write to DB → no canonical state → let client timeout/recover
    return
  }

  if (!rpcResult?.success) {
    console.error(`[${matchId}] ❌ RPC returned error:`, rpcResult?.error)
    console.error(`[${matchId}] 🔍 DEBUG: RPC FAILED - NO SUCCESS - error=${rpcResult?.error}`)
    return
  }

  // RPC has written results_payload to database
  // Realtime subscription will deliver to both players simultaneously
  // Update in-memory state from RPC result
  const payload = rpcResult.results_payload
  console.log(`[${matchId}] 🔍 DEBUG: RPC SUCCESS - PAYLOAD RECEIVED - hasPayload=${!!payload}, mode=${payload?.mode}, resultsVersion=${rpcResult.results_version}`)
  if (payload) {
    const roundWinner = payload.round_winner
    const matchOver = payload.match_over || false
    const matchWinnerId = payload.match_winner_id || null

    // Update round wins in memory state
    if (roundWinner) {
      const currentWins = state.playerRoundWins.get(roundWinner) || 0
      state.playerRoundWins.set(roundWinner, currentWins + 1)
      
      const matchState = matchStates.get(matchId)
      if (matchState) {
        matchState.playerRoundWins.set(roundWinner, currentWins + 1)
      }
      
      console.log(`[${matchId}] 🏆 Round ${state.roundNumber} won by ${roundWinner} (now has ${currentWins + 1} wins)`)
    }

    // Convert playerRoundWins from payload
    const playerRoundWinsObj: { [playerId: string]: number } = {}
    if (payload.p1?.total !== undefined && payload.p2?.total !== undefined) {
      playerRoundWinsObj[state.p1Id || ''] = payload.p1.total
      playerRoundWinsObj[state.p2Id || ''] = payload.p2.total
    }

    // RPC has written results_payload to database
    // CANONICAL: Realtime UPDATE delivers to all clients on all instances
    // FAST-PATH: Also broadcast via WebSocket for same-instance optimization
    console.log(`[${matchId}] ✅ Results written to DB (results_version=${rpcResult.results_version}) - Realtime delivers to all, WS fast-path for same-instance`)

    // FAST-PATH: Broadcast via WebSocket (only reaches same-instance sockets)
    // If both players are on this instance, they get instant results
    // If players are on different instances, Realtime will deliver shortly after
    const resultsEvent = {
      type: 'RESULTS_RECEIVED',
      results_payload: payload,
      results_version: rpcResult.results_version,
      round_number: payload.round_number || state.roundNumber,
      round_id: payload.round_id || matchData.current_round_id
    }
    console.log(`[${matchId}] ⚡ WS fast-path: Broadcasting to local sockets`)
    broadcastToMatch(matchId, resultsEvent)

    // Initialize readiness tracking for results acknowledgment
    const matchState = matchStates.get(matchId)
    if (matchState) {
      matchState.p1ResultsAcknowledged = false
      matchState.p2ResultsAcknowledged = false
      matchState.roundTransitionInProgress = false
    }

    if (matchOver) {
      // Match finished - cleanup and don't start next round
      console.log(`[${matchId}] 🏁 Match finished - Winner: ${matchWinnerId}`)
      clearAutoNextRoundTimeout(matchId)
      matchStates.delete(matchId)
      setTimeout(() => {
        cleanupGameState(matchId)
      }, 5000) // Give time for UI to show final results
    } else {
      // Don't auto-transition - wait for both players to acknowledge results
      console.log(`[${matchId}] ⏳ Waiting for both players to acknowledge results before starting next round`)
      scheduleAutoNextRound(matchId, supabase, 'multi-step-results-legacy', payload.round_id || matchData.current_round_id)
    }
  } else {
    console.error(`[${matchId}] ❌ RPC did not return results_payload`)
  }
}

/**
 * Handle EARLY_ANSWER message (skip main question phase).
 * One player must not be able to cut short the opponent's reading time, so the
 * transition only happens once every (human) participant has requested it.
 * Bots count as having agreed automatically.
 *
 * The two players' WebSockets may be served by DIFFERENT edge function
 * instances, each with its own in-memory state. Requests are therefore
 * persisted on match_rounds (request_early_answer_v1) and each instance
 * polls the row while its player waits, so both instances converge.
 */
async function handleEarlyAnswer(
  matchId: string,
  playerId: string,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  const state = gameStates.get(matchId)
  if (!state || state.currentPhase !== 'main_question') {
    console.warn(`[${matchId}] ⚠️ Cannot handle early answer - invalid state`)
    return
  }

  if (playerId !== state.p1Id && playerId !== state.p2Id) {
    console.warn(`[${matchId}] ⚠️ EARLY_ANSWER from non-participant ${playerId} - ignored`)
    return
  }

  state.earlyAnswerRequests.add(playerId)

  const participants = [state.p1Id, state.p2Id].filter(Boolean) as string[]
  const humanParticipants = participants.filter((pid) => pid !== BOT_PLAYER_ID)

  // Individual early answer: move ONLY this player from the main question into step 1.
  // Steps already run per player (match_round_player_progress_v1), so the opponent keeps
  // their main question until they press early too or their main timer runs out.
  if (await advancePlayerIntoStepsEarly(matchId, playerId, humanParticipants, supabase)) {
    return
  }
  console.warn(`[${matchId}] ⚠️ Individual early answer unavailable; falling back to mutual early answer`)

  // In-memory view (works when both sockets share this instance, and as a
  // fallback if the RPC/migration is unavailable).
  let requestedBy = [...state.earlyAnswerRequests]
  let everyoneReady = humanParticipants.every((pid) => state.earlyAnswerRequests.has(pid))

  // Persist the request so the opponent's instance (and their client via the
  // match_rounds realtime subscription) can see it.
  try {
    const { data: matchRow } = await (supabase
      .from('matches')
      .select('current_round_id')
      .eq('id', matchId)
      .single() as any)

    const roundId = matchRow?.current_round_id as string | undefined
    if (roundId) {
      const { data: rpcData, error: rpcError } = await (supabase.rpc('request_early_answer_v1', {
        p_match_id: matchId,
        p_round_id: roundId,
        p_player_id: playerId
      } as any) as any)

      if (!rpcError && rpcData?.success) {
        const dbRequested = Array.isArray(rpcData.requested_by) ? rpcData.requested_by as string[] : []
        dbRequested.forEach((pid) => state.earlyAnswerRequests.add(pid))
        requestedBy = [...state.earlyAnswerRequests]
        everyoneReady = Boolean(rpcData.all_ready)
      } else if (rpcError) {
        console.warn(`[${matchId}] ⚠️ request_early_answer_v1 failed (using in-memory fallback):`, rpcError)
      }

      // The opponent may press on another instance; watch the DB row so this
      // instance transitions its player too.
      if (!everyoneReady) {
        startEarlyAnswerPoll(matchId, roundId, humanParticipants, supabase)
      }
    }
  } catch (err) {
    console.warn(`[${matchId}] ⚠️ Early answer persistence error (using in-memory fallback):`, err)
  }

  // Let local clients know who has requested the skip so the UI can show
  // "waiting for opponent" instead of appearing to do nothing.
  broadcastToMatch(matchId, {
    type: 'EARLY_ANSWER_STATUS',
    requestedBy,
    required: humanParticipants.length
  })

  if (!everyoneReady) {
    console.log(`[${matchId}] ⚡ Early answer from ${playerId} recorded - waiting for opponent`)
    return
  }

  console.log(`[${matchId}] ⚡ All players ready - transitioning to steps early`)
  stopEarlyAnswerPoll(matchId)
  await transitionToSteps(matchId, supabase)
}

/**
 * Move one player from the main question (progress sentinel -1) into step 0 right now,
 * send them their first step, and start the per-player progress sweep. If every human is
 * now past the main question, finish the shared main phase (moves the bot, starts its loop).
 * Returns false if the per-player progress system is unavailable (caller falls back).
 */
async function advancePlayerIntoStepsEarly(
  matchId: string,
  playerId: string,
  humanParticipants: string[],
  supabase: ReturnType<typeof createClient>
): Promise<boolean> {
  const state = gameStates.get(matchId)
  if (!state) return false

  const { data: matchRow, error: matchError } = await (supabase
    .from('matches')
    .select('current_round_id')
    .eq('id', matchId)
    .single() as any)
  const roundId = matchRow?.current_round_id as string | undefined
  if (matchError || !roundId) return false

  const { error: initError } = await (supabase.rpc('init_round_progress_v1', {
    p_match_id: matchId,
    p_round_id: roundId
  } as any) as any)
  if (initError) {
    console.warn(`[${matchId}] ⚠️ init_round_progress_v1 failed for early answer:`, initError)
    return false
  }

  const steps = normalizeSteps(state.currentQuestion?.steps)
  if (steps.length === 0) return false

  const stepEndsAt = new Date(Date.now() + STEP_SECONDS * 1000).toISOString()
  const { data: movedRows, error: moveError } = await (supabase
    .from('match_round_player_progress_v1')
    .update({
      current_step_index: 0,
      current_segment: 'main',
      current_sub_step_index: 0,
      segment_ends_at: stepEndsAt,
      updated_at: new Date().toISOString()
    } as any)
    .eq('match_id', matchId)
    .eq('round_id', roundId)
    .eq('player_id', playerId)
    .lt('current_step_index', 0)
    .select('*') as any)
  if (moveError) {
    console.warn(`[${matchId}] ⚠️ Failed to move ${playerId} into steps early:`, moveError)
    return false
  }

  state.progressMode = 'async'

  const moved = Array.isArray(movedRows) && movedRows.length > 0 ? movedRows[0] : null
  if (moved) {
    const firstStep = steps[0]
    sendToPlayer(matchId, playerId, {
      type: 'PHASE_CHANGE',
      matchId,
      phase: 'steps',
      stepIndex: 0,
      segment: 'main',
      subStepIndex: 0,
      totalSteps: steps.length,
      stepEndsAt,
      progressMode: 'async',
      currentStep: {
        id: firstStep?.id || '',
        prompt: coercePrompt(firstStep),
        options: coerceOptions(firstStep),
        marks: firstStep?.marks || 0
      }
    } as PhaseChangeEvent)
    // So the sweep doesn't send the same step again.
    setLastAsyncProgressKey(matchId, playerId, progressKeyFromRow(moved))
    console.log(`[${matchId}] ⚡ ${playerId} answered early - moved into steps alone`)
  }

  ensureAsyncProgressSweep(matchId, supabase)

  // Everyone (human) past the main question? Then end the shared main phase now.
  const { data: rows } = await (supabase
    .from('match_round_player_progress_v1')
    .select('player_id, current_step_index')
    .eq('match_id', matchId)
    .eq('round_id', roundId) as any)
  const stillOnMain = new Set(
    (rows || []).filter((r: any) => Number(r.current_step_index) < 0).map((r: any) => r.player_id as string)
  )
  if (humanParticipants.every((pid) => !stillOnMain.has(pid))) {
    console.log(`[${matchId}] ⚡ All players are past the main question - ending main phase`)
    await transitionToSteps(matchId, supabase)
  }
  return true
}

function stopEarlyAnswerPoll(matchId: string): void {
  const state = gameStates.get(matchId)
  if (state?.earlyAnswerPoll) {
    clearInterval(state.earlyAnswerPoll)
    state.earlyAnswerPoll = null
  }
}

function startEarlyAnswerPoll(
  matchId: string,
  roundId: string,
  humanParticipants: string[],
  supabase: ReturnType<typeof createClient>
): void {
  const state = gameStates.get(matchId)
  if (!state || state.earlyAnswerPoll) return

  state.earlyAnswerPoll = setInterval(async () => {
    const s = gameStates.get(matchId)
    if (!s || s.currentPhase !== 'main_question') {
      stopEarlyAnswerPoll(matchId)
      return
    }

    try {
      const { data: round } = await (supabase
        .from('match_rounds')
        .select('early_answer_player_ids, status')
        .eq('id', roundId)
        .single() as any)

      const ids: string[] = Array.isArray(round?.early_answer_player_ids)
        ? round.early_answer_player_ids
        : []
      ids.forEach((pid) => s.earlyAnswerRequests.add(pid))

      const ready = humanParticipants.length > 0
        && humanParticipants.every((pid) => s.earlyAnswerRequests.has(pid))

      if (ready) {
        console.log(`[${matchId}] ⚡ Early answer consensus reached (via DB) - transitioning to steps`)
        stopEarlyAnswerPoll(matchId)
        broadcastToMatch(matchId, {
          type: 'EARLY_ANSWER_STATUS',
          requestedBy: [...s.earlyAnswerRequests],
          required: humanParticipants.length
        })
        await transitionToSteps(matchId, supabase)
      }
    } catch (err) {
      console.warn(`[${matchId}] ⚠️ Early answer poll error:`, err)
    }
  }, 2000) as unknown as number
}

/**
 * Handle SUBMIT_STEP_ANSWER message
 */
async function handleStepAnswer(
  matchId: string,
  playerId: string,
  stepIndex: number,
  segment: 'main' | 'sub',
  subStepIndex: number,
  answerIndex: number,
  socket: WebSocket,
  supabase: ReturnType<typeof createClient>,
  focus: FocusReport | null = null
): Promise<void> {
  const state = gameStates.get(matchId)
  // An early player answers steps while the round (and opponent) is still on the main question;
  // in async mode the per-player progress row is the source of truth, checked below.
  const earlyStepsAllowed = state?.progressMode === 'async' && state.currentPhase === 'main_question'
  if (!state || (state.currentPhase !== 'steps' && !earlyStepsAllowed)) {
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'Invalid step answer submission'
    } as GameErrorEvent))
    return
  }

  // DB-driven async progression: advance THIS player immediately after answering.
  // This avoids "wait for opponent/timer" between parts.
  if (state.progressMode === 'async') {
    // Resolve current round id + players
    const { data: matchRow, error: matchError } = await (supabase
      .from('matches')
      .select('current_round_id, player1_id, player2_id')
      .eq('id', matchId)
      .single() as any)

    if (matchError || !matchRow?.current_round_id) {
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Match round not available' } as GameErrorEvent))
      return
    }

    const roundId = matchRow.current_round_id as string

    // Ensure progress rows exist (idempotent)
    const { error: initError } = await (supabase.rpc('init_round_progress_v1', {
      p_match_id: matchId,
      p_round_id: roundId
    } as any) as any)
    if (initError) {
      console.error(`[${matchId}] ❌ init_round_progress_v1 failed:`, initError)
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Progress system unavailable' } as GameErrorEvent))
      return
    }

    // Load canonical progress for this player
    const { data: progress, error: progressError } = await (supabase
      .from('match_round_player_progress_v1')
      .select('*')
      .eq('match_id', matchId)
      .eq('round_id', roundId)
      .eq('player_id', playerId)
      .maybeSingle() as any)

    if (progressError || !progress) {
      console.error(`[${matchId}] ❌ Failed to load player progress:`, progressError)
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Failed to load progress' } as GameErrorEvent))
      return
    }

    // If player already finished, just re-emit waiting state (with correct p1/p2 flags)
    if (progress.completed_at) {
      const playerIds = [matchRow.player1_id, matchRow.player2_id].filter(Boolean) as string[]
      const { data: rows } = await (supabase
        .from('match_round_player_progress_v1')
        .select('player_id, completed_at')
        .eq('match_id', matchId)
        .eq('round_id', roundId)
        .in('player_id', playerIds) as any)

      const byPlayer = new Map<string, any>()
      ;(rows || []).forEach((row: any) => byPlayer.set(row.player_id, row))

      const p1Complete = !!(matchRow.player1_id && byPlayer.get(matchRow.player1_id)?.completed_at)
      const p2Complete = !!(matchRow.player2_id && byPlayer.get(matchRow.player2_id)?.completed_at)

      const waitingEvent: AllStepsCompleteWaitingEvent = {
        type: 'ALL_STEPS_COMPLETE_WAITING',
        p1Complete,
        p2Complete
      }
      sendToPlayer(matchId, playerId, waitingEvent, socket)
      return
    }

    const canonicalStepIndex = Number(progress.current_step_index ?? 0)
    const canonicalSegment = (progress.current_segment === 'sub' ? 'sub' : 'main') as 'main' | 'sub'
    const canonicalSubStepIndex = canonicalSegment === 'sub'
      ? Number((progress as any).current_sub_step_index ?? 0)
      : 0

    // If still in main-question sentinel (-1), reject and let the client resync
    if (!Number.isFinite(canonicalStepIndex) || canonicalStepIndex < 0) {
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Not yet in steps - please wait' } as GameErrorEvent))
      return
    }

    // Ensure we have the question payload to compute correctness + build next segment UI
    const steps = normalizeSteps(state.currentQuestion?.steps)
    if (steps.length === 0) {
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Question steps not loaded' } as GameErrorEvent))
      return
    }

    // Out-of-sync protection: return canonical state to the client (do not record an answer)
    if (
      canonicalStepIndex !== stepIndex ||
      canonicalSegment !== segment ||
      canonicalSubStepIndex !== subStepIndex
    ) {
      const mainStep = steps[canonicalStepIndex]
      const subSteps = normalizeSubSteps(mainStep)
      const segmentStep = canonicalSegment === 'main' ? mainStep : subSteps[canonicalSubStepIndex]
      const stepEndsAt = progress.segment_ends_at ? String(progress.segment_ends_at) : new Date().toISOString()

      if (segmentStep) {
        const resyncEvent: PhaseChangeEvent = {
          type: 'PHASE_CHANGE',
          matchId,
          phase: 'steps',
          stepIndex: canonicalStepIndex,
          segment: canonicalSegment,
          subStepIndex: canonicalSubStepIndex,
          totalSteps: steps.length,
          stepEndsAt,
          progressMode: 'async',
          currentStep: {
            id: segmentStep?.id || '',
            prompt: coercePrompt(segmentStep),
            options: coerceOptions(segmentStep),
            marks: mainStep?.marks || 0
          }
        }
        sendToPlayer(matchId, playerId, resyncEvent, socket)
      }
      return
    }

    // Options are hidden for the first STEP_READING_SECONDS of a step: refuse answers sent then.
    if (isInReadingTime(progress.segment_ends_at ? String(progress.segment_ends_at) : null)) {
      socket.send(JSON.stringify({ type: 'STEP_ANSWER_REJECTED', reason: 'reading_time' }))
      return
    }

    // Determine correct answer for this segment
    const mainStep = steps[canonicalStepIndex]
    const subSteps = normalizeSubSteps(mainStep)
    const segmentStep = canonicalSegment === 'main' ? mainStep : subSteps[canonicalSubStepIndex]
    if (!segmentStep) {
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Invalid segment' } as GameErrorEvent))
      return
    }

    const correctAnswer = coerceCorrectAnswerIndex(segmentStep)
    const isCorrect = answerIndex === correctAnswer

    // Atomic: record answer + advance THIS player's progress
    const { data: submitResult, error: submitError } = await (supabase.rpc('submit_segment_v1', {
      p_match_id: matchId,
      p_round_id: roundId,
      p_player_id: playerId,
      p_step_index: canonicalStepIndex,
      p_segment: canonicalSegment,
      p_answer_index: answerIndex,
      p_is_correct: isCorrect
    } as any) as any)

    if (submitError) {
      console.error(`[${matchId}] ❌ submit_segment_v1 failed:`, submitError)
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Failed to submit answer' } as GameErrorEvent))
      return
    }

    const r: any = submitResult

    // Out-of-sync response from RPC (canonical is returned)
    if (r?.out_of_sync && r?.canonical) {
      const c = r.canonical
      const cStepIndex = Number(c.stepIndex ?? c.current_step_index ?? canonicalStepIndex)
      const cSegment = (c.segment === 'sub' ? 'sub' : 'main') as 'main' | 'sub'
      const cSubIdx = cSegment === 'sub' ? Number(c.subStepIndex ?? c.current_sub_step_index ?? 0) : 0
      const cEndsAt = c.segmentEndsAt ?? c.segment_ends_at ?? progress.segment_ends_at ?? new Date().toISOString()

      const cMainStep = steps[cStepIndex]
      const cSubSteps = normalizeSubSteps(cMainStep)
      const cSegStep = cSegment === 'main' ? cMainStep : cSubSteps[cSubIdx]

      if (cSegStep) {
        const resyncEvent: PhaseChangeEvent = {
          type: 'PHASE_CHANGE',
          matchId,
          phase: 'steps',
          stepIndex: cStepIndex,
          segment: cSegment,
          subStepIndex: cSubIdx,
          totalSteps: steps.length,
          stepEndsAt: String(cEndsAt),
          progressMode: 'async',
          currentStep: {
            id: cSegStep?.id || '',
            prompt: coercePrompt(cSegStep),
            options: coerceOptions(cSegStep),
            marks: cMainStep?.marks || 0
          }
        }
        sendToPlayer(matchId, playerId, resyncEvent, socket)
      }
      return
    }

    // Fair play record for this answer (skip answers the database treated as timed out).
    if (!r?.already_completed) {
      const endsAtStr = progress.segment_ends_at ? String(progress.segment_ends_at) : null
      const timedOut = endsAtStr ? Date.now() > new Date(endsAtStr).getTime() : false
      if (!timedOut) {
        recordStepFocus(supabase, {
          matchId,
          roundIndex: Number((progress as any).round_index ?? Math.max(0, (state.roundNumber || 1) - 1)),
          questionId: ((progress as any).question_id ?? state.currentQuestion?.id ?? null) as string | null,
          playerId,
          stepIndex: canonicalStepIndex,
          segment: canonicalSegment,
          subStepIndex: canonicalSubStepIndex,
          isCorrect,
          segmentEndsAt: endsAtStr,
          focus,
        })
      }
    }

    // Completed all parts for this player
    if (r?.completed === true || r?.already_completed === true) {
      // Determine completion status for both players (for end-of-steps waiting UI)
      const playerIds = [matchRow.player1_id, matchRow.player2_id].filter(Boolean) as string[]
      const { data: rows } = await (supabase
        .from('match_round_player_progress_v1')
        .select('player_id, completed_at')
        .eq('match_id', matchId)
        .eq('round_id', roundId)
        .in('player_id', playerIds) as any)

      const byPlayer = new Map<string, any>()
      ;(rows || []).forEach((row: any) => byPlayer.set(row.player_id, row))

      const p1Complete = !!(matchRow.player1_id && byPlayer.get(matchRow.player1_id)?.completed_at)
      const p2Complete = !!(matchRow.player2_id && byPlayer.get(matchRow.player2_id)?.completed_at)

      const waitingEvent: AllStepsCompleteWaitingEvent = {
        type: 'ALL_STEPS_COMPLETE_WAITING',
        p1Complete,
        p2Complete
      }
      // Send to both players so each can render correct waiting state.
      if (matchRow.player1_id) sendToPlayer(matchId, matchRow.player1_id, waitingEvent)
      if (matchRow.player2_id) sendToPlayer(matchId, matchRow.player2_id, waitingEvent)

      // If both finished, compute results immediately (idempotent).
      if (p1Complete && p2Complete) {
        await computeAndBroadcastMultiStepResultsV3(matchId, roundId, supabase)
      }
      return
    }

    // Extract next canonical state from RPC (supports multiple return shapes)
    const nextObj = r?.next ?? r
    const nextStepIndex = Number(nextObj.stepIndex ?? nextObj.current_step_index)
    const nextSegment = (nextObj.segment === 'sub' ? 'sub' : 'main') as 'main' | 'sub'
    const nextSubIdx = nextSegment === 'sub'
      ? Number(nextObj.subStepIndex ?? nextObj.current_sub_step_index ?? 0)
      : 0
    const nextEndsAt = nextObj.segmentEndsAt ?? nextObj.segment_ends_at ?? nextObj.stepEndsAt ?? new Date().toISOString()

    if (!Number.isFinite(nextStepIndex) || nextStepIndex < 0) {
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Invalid next progress state' } as GameErrorEvent))
      return
    }

    const nextMainStep = steps[nextStepIndex]
    const nextSubSteps = normalizeSubSteps(nextMainStep)
    const nextSegStep = nextSegment === 'main' ? nextMainStep : nextSubSteps[nextSubIdx]

    if (!nextSegStep) {
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Invalid next segment' } as GameErrorEvent))
      return
    }

    const phaseChangeEvent: PhaseChangeEvent = {
      type: 'PHASE_CHANGE',
      matchId,
      phase: 'steps',
      stepIndex: nextStepIndex,
      segment: nextSegment,
      subStepIndex: nextSubIdx,
      totalSteps: steps.length,
      stepEndsAt: String(nextEndsAt),
      progressMode: 'async',
      currentStep: {
        id: nextSegStep?.id || '',
        prompt: coercePrompt(nextSegStep),
        options: coerceOptions(nextSegStep),
        // Sub-steps don't award marks; show the parent step marks for UI consistency.
        marks: nextMainStep?.marks || 0
      }
    }

    // Prime sweep dedupe with the new canonical state for this player
    try {
      const iso = new Date(String(nextEndsAt)).toISOString()
      setLastAsyncProgressKey(matchId, playerId, `${nextStepIndex}|${nextSegment}|${nextSubIdx}|${iso}|`)
    } catch {
      setLastAsyncProgressKey(matchId, playerId, `${nextStepIndex}|${nextSegment}|${nextSubIdx}|${String(nextEndsAt)}|`)
    }

    sendToPlayer(matchId, playerId, phaseChangeEvent, socket)
    return
  }

  // Ensure this submission matches the current canonical segment
  if (
    state.currentStepIndex !== stepIndex ||
    state.currentSegment !== segment ||
    state.currentSubStepIndex !== subStepIndex
  ) {
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'Out of sync - please wait for the next segment'
    } as GameErrorEvent))
    return
  }

  // Options are hidden for the first STEP_READING_SECONDS of a step: refuse answers sent then.
  if (isInReadingTime(state.stepEndsAt)) {
    socket.send(JSON.stringify({ type: 'STEP_ANSWER_REJECTED', reason: 'reading_time' }))
    return
  }

  // Determine correct answer for this segment (main step or specific sub-step)
  const steps = normalizeSteps(state.currentQuestion.steps)
  const mainStep = steps[stepIndex]
  const subSteps = normalizeSubSteps(mainStep)
  const segmentStep = segment === 'main' ? mainStep : subSteps[subStepIndex]

  if (!segmentStep) {
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'Invalid segment'
    } as GameErrorEvent))
    return
  }

  const correctAnswer = coerceCorrectAnswerIndex(segmentStep)
  const roundIndex = Math.max(0, (state.roundNumber || 1) - 1)
  const isCorrect = answerIndex === correctAnswer

  // Store answer in memory (single source of truth for progression on this instance)
  if (!state.playerStepAnswers.has(playerId)) state.playerStepAnswers.set(playerId, new Map())
  if (!state.playerSubStepAnswers.has(playerId)) state.playerSubStepAnswers.set(playerId, new Map())

  if (segment === 'main') {
    const perPlayer = state.playerStepAnswers.get(playerId)!
    if (perPlayer.has(stepIndex)) {
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Already answered' } as GameErrorEvent))
      return
    }
    perPlayer.set(stepIndex, answerIndex)
  } else {
    const perPlayer = state.playerSubStepAnswers.get(playerId)!
    if (!perPlayer.has(stepIndex)) perPlayer.set(stepIndex, new Map())
    const perStep = perPlayer.get(stepIndex)!
    if (perStep.has(subStepIndex)) {
      socket.send(JSON.stringify({ type: 'GAME_ERROR', message: 'Already answered' } as GameErrorEvent))
      return
    }
    perStep.set(subStepIndex, answerIndex)
  }

  // Persist (best-effort) for cross-instance visibility
  try {
    (supabase
      .from('match_step_answers_v2')
      .upsert({
        match_id: matchId,
        round_index: roundIndex,
        question_id: state.currentQuestion?.id ?? '',
        player_id: playerId,
        step_index: stepIndex,
        segment: segment,
        sub_step_index: segment === 'sub' ? subStepIndex : 0,
        selected_option: answerIndex,
        is_correct: isCorrect,
        response_time_ms: 0
      } as any, {
        onConflict: 'match_id,round_index,player_id,question_id,step_index,segment,sub_step_index'
      }) as any)
      .then(({ error }: any) => {
        if (error) {
          console.error(`[${matchId}] ❌ [STEP] DB upsert error for step ${stepIndex} ${segment}${segment === 'sub' ? `#${subStepIndex}` : ''}:`, error)
        }
      })
      .catch(() => {})
  } catch {
    // ignore
  }

  const hasSegmentAnswer = (pid: string) => {
    if (segment === 'main') {
      return (state.playerStepAnswers.get(pid) || new Map()).has(stepIndex)
    }
    const perPlayer = state.playerSubStepAnswers.get(pid)
    const perStep = perPlayer?.get(stepIndex)
    return !!perStep?.has(subStepIndex)
  }

  const p1Done = state.p1Id ? hasSegmentAnswer(state.p1Id) : true
  const p2Done = state.p2Id ? hasSegmentAnswer(state.p2Id) : true
  const bothDone = p1Done && p2Done

  const stepAnswerEvent: StepAnswerReceivedEvent = {
    type: 'STEP_ANSWER_RECEIVED',
    stepIndex,
    segment,
    subStepIndex,
    playerId,
    waitingForOpponent: !bothDone
  }

  socket.send(JSON.stringify(stepAnswerEvent))

  if (bothDone) {
    // Clear timer BEFORE advancing to prevent race with timeout
    if (state.segmentTimer) {
      clearTimeout(state.segmentTimer)
      state.segmentTimer = null
    }
    await moveToNextStep(matchId, supabase)
  }
}

/**
 * Handle SUBMIT_ANSWER message
 * - Validates answer
 * - Calls atomic RPC
 * - Broadcasts results when both answered
 * - Clears timeout on early completion
 */
async function handleSubmitAnswer(
  matchId: string,
  playerId: string,
  answer: number,
  socket: WebSocket,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  console.log(`[${matchId}] SUBMIT_ANSWER from player ${playerId}, answer: ${answer}`)

  // Validate answer index (MCQ can be 2–6 options, so allow 0-5; DB will validate against actual option count)
  if (typeof answer !== 'number' || !Number.isFinite(answer) || !Number.isInteger(answer) || answer < 0 || answer > 5) {
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'Invalid answer: must be an integer 0-5'
    } as GameErrorEvent))
    return
  }

  // Get match to determine player role
  const { data: match, error: matchError } = await (supabase
    .from('matches')
    .select('player1_id, player2_id')
    .eq('id', matchId)
    .single() as any)

  if (matchError || !match) {
    console.error(`[${matchId}] ❌ Match not found:`, matchError)
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'Match not found'
    } as GameErrorEvent))
    return
  }

  const isP1 = match.player1_id === playerId

  // Call atomic RPC
  const { data: result, error } = await (supabase.rpc('submit_answer_stage2', {
    p_match_id: matchId,
    p_player_id: playerId,
    p_answer: answer
  } as any) as any)

  if (error) {
    // Check if RPC function doesn't exist (migration not applied)
    if (error.code === '42883' || error.message?.includes('does not exist') || error.message?.includes('function')) {
      console.error(`[${matchId}] ❌ RPC function submit_answer_stage2 not found - migrations may not be applied`)
      socket.send(JSON.stringify({
        type: 'GAME_ERROR',
        message: 'Answer submission not available - database migrations required'
      } as GameErrorEvent))
      return
    }
    console.error(`[${matchId}] ❌ Error submitting answer:`, error)
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: error.message || 'Failed to submit answer'
    } as GameErrorEvent))
    return
  }

  if (!result?.success) {
    console.error(`[${matchId}] ❌ RPC returned error:`, result?.error)
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: result?.error || 'Failed to submit answer'
    } as GameErrorEvent))
    return
  }

  // Send confirmation to submitter
  socket.send(JSON.stringify({
    type: 'ANSWER_SUBMITTED',
    both_answered: result.both_answered
  }))

  // If both answered, fetch and broadcast results
  if (result.both_answered) {
    // Clear timeout since both answered early
    const existingTimeout = matchTimeouts.get(matchId)
    if (existingTimeout) {
      clearTimeout(existingTimeout)
      matchTimeouts.delete(matchId)
      console.log(`[${matchId}] ✅ Cleared timeout - both players answered early`)
    }

    const { data: matchResults } = await (supabase
      .from('matches')
      .select('player1_answer, player2_answer, correct_answer, player1_correct, player2_correct, round_winner')
      .eq('id', matchId)
      .single() as any)

    if (matchResults) {
      // Get match state (should already be initialized in selectAndBroadcastQuestion)
      const matchState = matchStates.get(matchId)
      if (!matchState) {
        console.error(`[${matchId}] ⚠️ Match state not found for single-step question`)
        // Fallback - create it now
        const { data: matchData } = await (supabase
          .from('matches')
          .select('player1_id, player2_id')
          .eq('id', matchId)
          .single() as any)
        const fallbackState: MatchState = {
          roundNumber: 1,
          targetRoundsToWin: matchData?.target_rounds_to_win || 3,
          playerRoundWins: new Map(),
          p1Id: matchData?.player1_id || null,
          p2Id: matchData?.player2_id || null,
          p1ResultsAcknowledged: false,
          p2ResultsAcknowledged: false,
          roundTransitionInProgress: false
        }
        matchStates.set(matchId, fallbackState)
        await handleRoundTransition(matchId, supabase)
        return
      }

      // Update round wins
      const winnerId = matchResults.round_winner
      if (winnerId) {
        const currentWins = matchState.playerRoundWins.get(winnerId) || 0
        matchState.playerRoundWins.set(winnerId, currentWins + 1)
        console.log(`[${matchId}] 🏆 Round ${matchState.roundNumber} won by ${winnerId} (now has ${currentWins + 1} wins)`)
      }
      
      // Increment round number for next round (if match continues)
      const currentRoundNum = matchState.roundNumber

      // Check if match is over
      const p1Wins = matchState.playerRoundWins.get(matchState.p1Id || '') || 0
      const p2Wins = matchState.playerRoundWins.get(matchState.p2Id || '') || 0
      const targetWins = matchState.targetRoundsToWin || 3
      const matchOver = p1Wins >= targetWins || p2Wins >= targetWins
      const matchWinnerId = matchOver ? (p1Wins >= targetWins ? matchState.p1Id : matchState.p2Id) : null

      // Convert playerRoundWins Map to object for JSON serialization
      const playerRoundWinsObj: { [playerId: string]: number } = {}
      matchState.playerRoundWins.forEach((wins, playerId) => {
        playerRoundWinsObj[playerId] = wins
      })

      const resultsEvent: ResultsReceivedEvent = {
        type: 'RESULTS_RECEIVED',
        player1_answer: matchResults.player1_answer,
        player2_answer: matchResults.player2_answer,
        correct_answer: matchResults.correct_answer!,
        player1_correct: matchResults.player1_correct!,
        player2_correct: matchResults.player2_correct!,
        round_winner: matchResults.round_winner,
        roundNumber: currentRoundNum,
        targetRoundsToWin: targetWins,
        playerRoundWins: playerRoundWinsObj,
        matchOver,
        matchWinnerId
      }

      broadcastToMatch(matchId, resultsEvent)
      
      // Initialize readiness tracking for results acknowledgment
      matchState.p1ResultsAcknowledged = false
      matchState.p2ResultsAcknowledged = false
      matchState.roundTransitionInProgress = false

      if (matchOver) {
        // Match finished - cleanup and don't start next round
        console.log(`[${matchId}] 🏁 Match finished - Winner: ${matchWinnerId}`)
        matchStates.delete(matchId)
      } else {
        // Increment round number for next round
        matchState.roundNumber = currentRoundNum + 1
        // Don't auto-transition - wait for both players to acknowledge results
        console.log(`[${matchId}] ⏳ Waiting for both players to acknowledge results before starting next round`)
      }
    }
  } else {
    // Only one answered - broadcast "waiting" to both
    const answerReceivedEvent: AnswerReceivedEvent = {
      type: 'ANSWER_RECEIVED',
      player: isP1 ? 'player1' : 'player2',
      waiting_for_opponent: true
    }

    broadcastToMatch(matchId, answerReceivedEvent)
  }
}

/**
 * Handle SUBMIT_ANSWER message (V2 - DB-driven)
 * - Validates answer
 * - Calls submit_round_answer_v2 RPC (single source of truth)
 * - Broadcasts RESULTS_RECEIVED when both answered
 * - Starts next round if match continues
 * 
 * Key difference: No in-memory state. Everything comes from RPC return value.
 */
async function handleSubmitAnswerV2(
  matchId: string,
  playerId: string,
  answer: number,
  socket: WebSocket,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  console.log(`[${matchId}] [V2] SUBMIT_ANSWER from player ${playerId}, answer: ${answer}`)

  // Validate answer index (MCQ can be 2–6 options, so allow 0-5; DB will validate against actual option count)
  if (typeof answer !== 'number' || !Number.isFinite(answer) || !Number.isInteger(answer) || answer < 0 || answer > 5) {
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'Invalid answer: must be an integer 0-5'
    } as GameErrorEvent))
    return
  }

  // Call v2 RPC (single source of truth)
  const { data, error } = await (supabase.rpc('submit_round_answer_v2', {
    p_match_id: matchId,
    p_player_id: playerId,
    p_answer: answer
  } as any) as any)

  if (error) {
    console.error(`[${matchId}] ❌ [V2] Error submitting answer:`, error)
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: error.message || 'Failed to submit answer'
    } as GameErrorEvent))
    return
  }

  if (!data?.success) {
    console.error(`[${matchId}] ❌ [V2] RPC returned error:`, data?.error || data?.reason)
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: data?.error || data?.reason || 'Failed to submit answer'
    } as GameErrorEvent))
    return
  }

  // Send confirmation to submitter
  socket.send(JSON.stringify({
    type: 'ANSWER_SUBMITTED',
    both_answered: data.both_answered
  }))

  // Realtime will deliver results to all clients (primary mechanism)
  // WebSocket broadcast as fallback in case Realtime is delayed/fails
  if (data.both_answered && data.results_payload) {
    // Clear timeout since both answered early
    const existingTimeout = matchTimeouts.get(matchId)
    if (existingTimeout) {
      clearTimeout(existingTimeout)
      matchTimeouts.delete(matchId)
      console.log(`[${matchId}] ✅ [V2] Cleared timeout - both players answered early`)
    }

    await backfillResultsRoundId(matchId, supabase, {
      resultsRoundId: data.results_round_id,
      resultsPayload: data.results_payload
    })

    // PRIMARY: Realtime will deliver results (works across Edge instances)
    // FALLBACK: Also send WebSocket message in case Realtime is delayed/fails
    console.log(`[${matchId}] ✅ [V2] Results computed - sending via WebSocket (Realtime fallback)`)

    const resultsRoundId = data.results_round_id ?? data.results_payload?.round_id ?? null
    if (resultsRoundId) {
      const { error: ackResetError } = await (supabase
        .from('match_rounds')
        .update({
          p1_results_ack_at: null,
          p2_results_ack_at: null
        } as any)
        .eq('id', resultsRoundId)
        .eq('match_id', matchId) as any)
      if (ackResetError) {
        console.warn(`[${matchId}] ⚠️ Failed to reset results acks for round ${resultsRoundId}:`, ackResetError)
      }
    }
    
    const resultsEvent = {
      type: 'RESULTS_RECEIVED',
      results_payload: data.results_payload,
      results_version: data.results_version || 0,
      round_number: data.results_payload?.round_number || 0
    }
    broadcastToMatch(matchId, resultsEvent)

    // Initialize readiness tracking for results acknowledgment
    const matchState = matchStates.get(matchId)
    if (matchState) {
      matchState.p1ResultsAcknowledged = false
      matchState.p2ResultsAcknowledged = false
      matchState.roundTransitionInProgress = false
    }

    await maybeScheduleBotResultsAck(matchId, supabase)

    // Don't auto-transition - wait for both players to acknowledge results
    console.log(`[${matchId}] ⏳ [V2] Waiting for both players to acknowledge results before starting next round`)
  } else {
    // Only one answered - get match to determine player role for broadcast
    const { data: matchData } = await (supabase
      .from('matches')
      .select('player1_id, player2_id')
      .eq('id', matchId)
      .single() as any)
    
    if (matchData) {
      const answerReceivedEvent: AnswerReceivedEvent = {
        type: 'ANSWER_RECEIVED',
        player: matchData.player1_id === playerId ? 'player1' : 'player2',
        waiting_for_opponent: true
      }
      broadcastToMatch(matchId, answerReceivedEvent)
    }
  }
}

/**
 * Handle round transition after both players acknowledge results
 * - Checks if both players are ready
 * - Fetches fresh match state from database
 * - If match finished, broadcasts MATCH_FINISHED
 * - If match continues, starts next round
 * - Includes idempotency checks to prevent double-firing
 */
async function handleRoundTransition(
  matchId: string,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  console.log(`[${matchId}] 🔄 Checking match state for round transition...`)
  
  const matchState = matchStates.get(matchId)
  if (!matchState) {
    console.error(`[${matchId}] ❌ No match state found for round transition`)
    return
  }

  // Idempotency check: prevent double-firing
  if (matchState.roundTransitionInProgress) {
    console.log(`[${matchId}] ⚠️ Round transition already in progress - skipping`)
    return
  }

  // Check if both players have acknowledged results
  if (!matchState.p1ResultsAcknowledged || !matchState.p2ResultsAcknowledged) {
    console.log(`[${matchId}] ⏳ Not all players ready - P1: ${matchState.p1ResultsAcknowledged}, P2: ${matchState.p2ResultsAcknowledged}`)
    return
  }

  // Mark transition as in progress
  matchState.roundTransitionInProgress = true
  
  // Fetch fresh match state from database (don't use cached state)
  const { data: dbMatchState, error: stateError } = await (supabase
    .from('matches')
    .select('winner_id, status')
    .eq('id', matchId)
    .single() as any)
  
  if (stateError || !dbMatchState) {
    console.error(`[${matchId}] ❌ Failed to fetch match state:`, stateError)
    matchState.roundTransitionInProgress = false
    return
  }
  
  // If match finished, broadcast MATCH_FINISHED
  if (dbMatchState.winner_id !== null) {
    console.log(`[${matchId}] 🏆 Match finished - winner: ${dbMatchState.winner_id}`)
    clearAutoNextRoundTimeout(matchId)
    
    const totalRounds = matchState.roundNumber || 0
    
    const matchFinishedEvent: MatchFinishedEvent = {
      type: 'MATCH_FINISHED',
      winner_id: dbMatchState.winner_id,
      total_rounds: totalRounds
    }
    
    broadcastToMatch(matchId, matchFinishedEvent)
    matchStates.delete(matchId)
    return
  }
  
  // Match continues - start next round
  console.log(`[${matchId}] ➡️ Match continues - starting next round...`)
  
  // Clear timeout (if any)
  const existingTimeout = matchTimeouts.get(matchId)
  if (existingTimeout) {
    clearTimeout(existingTimeout)
    matchTimeouts.delete(matchId)
  }
  
  // Call start_next_round_stage3 to clear answer fields
  const { data: resetResult, error: resetError } = await (supabase.rpc('start_next_round_stage3', {
    p_match_id: matchId
  } as any) as any)
  
  if (resetError) {
    // Check if RPC function doesn't exist (migration not applied)
    if (resetError.code === '42883' || resetError.message?.includes('does not exist') || resetError.message?.includes('function')) {
      console.warn(`[${matchId}] ⚠️ RPC function start_next_round_stage3 not found - Stage 3 migrations may not be applied`)
      matchState.roundTransitionInProgress = false
      return
    }
    console.error(`[${matchId}] ❌ Error starting next round:`, resetError)
    matchState.roundTransitionInProgress = false
    return
  }
  
  if (!resetResult?.success) {
    console.error(`[${matchId}] ❌ Failed to start next round:`, resetResult?.error)
    matchState.roundTransitionInProgress = false
    return
  }
  
  console.log(`[${matchId}] ✅ Round reset successful - selecting next question...`)
  
  // Reset readiness flags for next round
  matchState.p1ResultsAcknowledged = false
  matchState.p2ResultsAcknowledged = false
  matchState.roundTransitionInProgress = false
  
  // Select and broadcast next question
  await selectAndBroadcastQuestion(matchId, supabase)
  
  // Optionally broadcast ROUND_STARTED event (using in-memory state instead of DB columns)
  if (matchState) {
    const roundStartedEvent: RoundStartedEvent = {
      type: 'ROUND_STARTED',
      round_number: matchState.roundNumber || 0,
      last_round_winner: null, // Not tracked in new system
      consecutive_wins_count: 0 // Not tracked in new system
    }
    
    broadcastToMatch(matchId, roundStartedEvent)
  }
}

/**
 * Handle READY_FOR_NEXT_ROUND message
 * - Marks player as ready for next round
 * - Checks if both players are ready
 * - Starts next round if both are ready
 */
async function handleReadyForNextRound(
  matchId: string,
  playerId: string,
  socket: WebSocket,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  console.log(`[${matchId}] ✅ READY_FOR_NEXT_ROUND request from player ${playerId}`)

  // DB-driven: do not rely on in-memory ack state (Edge instances are not shared).
  // Treat this as a "request to advance / ensure current round question is broadcast to this instance".
  const { data: matchRow, error: matchError } = await (supabase
    .from('matches')
    .select('id, player1_id, player2_id, status, winner_id, results_computed_at, current_round_id, current_round_number, question_id')
    .eq('id', matchId)
    .single() as any)

  if (matchError || !matchRow) {
    console.error(`[${matchId}] ❌ READY_FOR_NEXT_ROUND: match not found`, matchError)
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'Match not found'
    } as GameErrorEvent))
    return
  }

  if (matchRow.player1_id !== playerId && matchRow.player2_id !== playerId) {
    console.error(`[${matchId}] ❌ READY_FOR_NEXT_ROUND: player ${playerId} not in match`)
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'You are not part of this match'
    } as GameErrorEvent))
    return
  }

  // If match is finished, notify and stop.
  if (matchRow.winner_id) {
    const matchFinishedEvent: MatchFinishedEvent = {
      type: 'MATCH_FINISHED',
      winner_id: matchRow.winner_id,
      total_rounds: matchRow.current_round_number || 0
    }
    socket.send(JSON.stringify(matchFinishedEvent))
    return
  }

  if (matchRow.status !== 'in_progress') {
    console.warn(`[${matchId}] ⚠️ READY_FOR_NEXT_ROUND: match not in_progress (status=${matchRow.status})`)
    return
  }

  if (!matchRow.current_round_id) {
    console.warn(`[${matchId}] ⚠️ READY_FOR_NEXT_ROUND: missing current_round_id`)
    return
  }

  const ackField = matchRow.player1_id === playerId ? 'p1_results_ack_at' : 'p2_results_ack_at'
  const ackPayload: Record<string, string> = { [ackField]: new Date().toISOString() }
  const { error: ackError } = await (supabase
    .from('match_rounds')
    .update(ackPayload as any)
    .eq('id', matchRow.current_round_id)
    .eq('match_id', matchId) as any)
  if (ackError) {
    console.warn(`[${matchId}] ⚠️ READY_FOR_NEXT_ROUND: failed to set ack`, ackError)
    return
  }

  const { data: ackRow, error: ackRowError } = await (supabase
    .from('match_rounds')
    .select('p1_results_ack_at, p2_results_ack_at')
    .eq('id', matchRow.current_round_id)
    .single() as any)
  if (ackRowError || !ackRow) {
    console.warn(`[${matchId}] ⚠️ READY_FOR_NEXT_ROUND: failed to read ack state`, ackRowError)
    return
  }

  if (!ackRow.p1_results_ack_at || !ackRow.p2_results_ack_at) {
    broadcastToMatch(matchId, {
      type: 'READY_FOR_NEXT_ROUND',
      playerId,
      waitingForOpponent: true
    })
    return
  }

  // If results are currently computed, clear round fields to allow selecting the next round question.
  // If another instance already transitioned, results_computed_at may already be NULL; that's fine.
  if (matchRow.results_computed_at) {
    const { data: resetResult, error: resetError } = await (supabase.rpc('start_next_round_stage3', {
      p_match_id: matchId
    } as any) as any)

    if (resetError) {
      // If RPC is missing (migration not applied), fall back to a direct update (server has service role).
      if (
        resetError.code === '42883' ||
        resetError.message?.includes('does not exist') ||
        resetError.message?.includes('function')
      ) {
        console.warn(`[${matchId}] ⚠️ start_next_round_stage3 not available; using direct DB fallback`, resetError)
        await (supabase
          .from('matches')
          .update({
            question_id: null,
            question_sent_at: null
          } as any)
          .eq('id', matchId)
          .eq('status', 'in_progress')
          .is('winner_id', null) as any)
      } else {
        console.warn(`[${matchId}] ⚠️ start_next_round_stage3 failed; continuing with idempotent selection`, resetError)
      }
    } else if (resetResult && resetResult.success === false) {
      console.warn(`[${matchId}] ⚠️ start_next_round_stage3 returned not-ready; continuing with idempotent selection`, resetResult)
    }
  }

  // Idempotent, cross-instance-safe: will reuse an existing active round if another instance already created it.
  await selectAndBroadcastQuestion(matchId, supabase)

  // Acknowledge request (client may ignore; kept for backwards compatibility)
  broadcastToMatch(matchId, {
    type: 'READY_FOR_NEXT_ROUND',
    playerId,
    waitingForOpponent: false
  })
}

/**
 * Handle JOIN_MATCH message
 * - Validates match and player
 * - Tracks connection
 * - Sends connection confirmation
 * - Broadcasts when both players connected
 */
async function handleJoinMatch(
  matchId: string,
  playerId: string,
  socket: WebSocket,
  supabase: ReturnType<typeof createClient>
): Promise<void> {
  console.log(`[${matchId}] JOIN_MATCH from player ${playerId}`)

  // 1. Validate match exists and player is part of it
  const { data: match, error: matchError } = await (supabase
    .from('matches')
    .select('*')
    .eq('id', matchId)
    .single() as any)

  if (matchError || !match) {
    console.error(`[${matchId}] ❌ Match not found:`, matchError)
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'Match not found'
    } as GameErrorEvent))
    return
  }

  if (match.player1_id !== playerId && match.player2_id !== playerId) {
    console.error(`[${matchId}] ❌ Player ${playerId} not in match`)
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'You are not part of this match'
    } as GameErrorEvent))
    return
  }

  // 2. Determine if player is player1 or player2
  const isPlayer1 = match.player1_id === playerId
  const playerRole = isPlayer1 ? 'player1' : 'player2'
  const connectionColumn = isPlayer1 ? 'player1_connected_at' : 'player2_connected_at'

  // 3. Update database to mark this player as connected (works across instances!)
  const { error: updateError } = await (supabase
    .from('matches')
    .update({
      [connectionColumn]: new Date().toISOString()
    } as any)
    .eq('id', matchId) as any)

  if (updateError) {
    console.error(`[${matchId}] ❌ Failed to update connection status:`, updateError)
    socket.send(JSON.stringify({
      type: 'GAME_ERROR',
      message: 'Failed to register connection'
    } as GameErrorEvent))
    return
  }

  console.log(`[${matchId}] ✅ Player ${playerRole} (${playerId}) connection recorded in database`)

  // 4. Send connection confirmation
  socket.send(JSON.stringify({
    type: 'CONNECTED',
    player: playerRole,
    matchId: matchId
  } as ConnectedEvent))

  // Attach metadata to the socket for per-player messaging (multi-tab safe)
  ;(socket as any)._matchId = matchId
  ;(socket as any)._playerId = playerId
  ;(socket as any)._playerRole = playerRole

  console.log(`[${matchId}] ✅ Player ${playerRole} (${playerId}) connected and confirmed`)

  // 5. Check if both players are connected (query database) and broadcast if so
  // Add a small delay to ensure database update is committed
  await new Promise(resolve => setTimeout(resolve, 200))
  
  // Track if we've already sent BOTH_CONNECTED
  let bothConnectedSent = false
  let checkInterval: number | null = null
  
  const checkConnection = async (): Promise<boolean> => {
    if (bothConnectedSent) return true // Already sent
    
    // Query database for current connection status (with freshness)
    const connectionStatus = await fetchConnectionStatus(matchId, supabase)
    if (!connectionStatus) return false

    const botId = getBotPlayerId(match)
    const botRole =
      botId && match.player1_id === botId ? 'player1'
      : botId && match.player2_id === botId ? 'player2'
      : null
    const p1Fresh = botRole === 'player1' ? true : connectionStatus.player1Fresh
    const p2Fresh = botRole === 'player2' ? true : connectionStatus.player2Fresh

    if (p1Fresh && p2Fresh) {
      // Both connected! Attempt to broadcast
      console.log(`[${matchId}] ✅ [WS] Both players connected detected in checkConnection`)
      // NOTE: checkAndBroadcastBothConnected will re-check the database
      // right before broadcasting to catch any disconnects
      const broadcastSuccess = await checkAndBroadcastBothConnected(matchId, match, supabase)
      console.log(`[${matchId}] 📊 [WS] checkAndBroadcastBothConnected returned:`, broadcastSuccess)
      
      // Only mark as sent and clear interval if broadcast was successful
      if (broadcastSuccess) {
        bothConnectedSent = true
        
        // Clear the interval since we've successfully broadcasted
        if (checkInterval !== null) {
          clearInterval(checkInterval)
          checkInterval = null
          console.log(`[${matchId}] Stopped periodic connection check - BOTH_CONNECTED successfully sent`)
        }
        
        // Start the game round after both players are connected
        // First, ensure match status is 'in_progress' (it may still be 'pending')
        console.log(`[${matchId}] 🎮 [WS] BOTH_CONNECTED handler - updating match status to in_progress...`)
        const { error: statusUpdateError } = await (supabase
          .from('matches')
          .update({ status: 'in_progress' } as any)
          .eq('id', matchId)
          .neq('status', 'in_progress') as any)
        
        if (statusUpdateError) {
          console.error(`[${matchId}] ❌ [WS] Failed to update match status:`, statusUpdateError)
        } else {
          console.log(`[${matchId}] ✅ [WS] Match status updated to in_progress`)
        }
        
        // selectAndBroadcastQuestion is idempotent - it handles existing questions internally
        console.log(`[${matchId}] 🎮 [WS] BOTH_CONNECTED handler - calling selectAndBroadcastQuestion...`)
        try {
          await selectAndBroadcastQuestion(matchId, supabase)
          console.log(`[${matchId}] ✅ [WS] selectAndBroadcastQuestion completed successfully`)
        } catch (error) {
          console.error(`[${matchId}] ❌ [WS] Error in selectAndBroadcastQuestion:`, error)
          console.error(`[${matchId}] ❌ [WS] Error stack:`, error instanceof Error ? error.stack : 'No stack trace')
          // Don't throw - let the game continue, question might already be sent
        }
        
        return true
      } else {
        // Broadcast failed - keep flag false so we can retry
        console.log(`[${matchId}] Broadcast failed, will retry on next check`)
        return false
      }
    }
    
    return false
  }
  
  // Initial check
  const alreadyBothConnected = await checkConnection()
  
  // Set up periodic check only if not already both connected
  // This handles the case where the other player connects to a different instance
  if (!alreadyBothConnected) {
    let checkCount = 0
    const maxChecks = 20 // 20 checks × 500ms = 10 seconds max
    
    checkInterval = setInterval(async () => {
      checkCount++
      
      // Stop if socket closed
      if (socket.readyState !== WebSocket.OPEN) {
        if (checkInterval !== null) {
          clearInterval(checkInterval)
          checkInterval = null
        }
        return
      }
      
      // Stop after max checks
      if (checkCount >= maxChecks) {
        if (checkInterval !== null) {
          clearInterval(checkInterval)
          checkInterval = null
        }
        console.log(`[${matchId}] Stopped periodic connection check after ${maxChecks} attempts`)
        return
      }
      
      // Check connection - will stop interval if both connected
      const connected = await checkConnection()
      if (connected && checkInterval !== null) {
        clearInterval(checkInterval)
        checkInterval = null
      }
    }, 500) as unknown as number // Deno uses number for intervals

    // Store interval ID on socket for cleanup
    ;(socket as any)._checkInterval = checkInterval
  }
}

Deno.serve(async (req) => {
  try {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders })
    }

    const url = new URL(req.url)
    // Browsers can't set headers on a WebSocket, so the client sends its access token as a
    // subprotocol: ["bn-v1", "bn-auth.<jwt>"]. This keeps the token out of the URL (and so
    // out of request logs). The ?token= query param is still accepted from older clients.
    const offeredProtocols = (req.headers.get('sec-websocket-protocol') ?? '')
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
    const protocolToken = offeredProtocols.find((p) => p.startsWith('bn-auth.'))?.slice('bn-auth.'.length) ?? null
    const token = protocolToken ?? url.searchParams.get('token')
    const matchId = url.searchParams.get('match_id')

    if (!token || !matchId) {
      return new Response('Missing token or match_id', { 
        status: 400,
        headers: corsHeaders 
      })
    }

    // Verify JWT and get user
    const supabaseUser = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      getPublishableKey(),
      { global: { headers: { Authorization: `Bearer ${token}` } } }
    )

    const { data: { user }, error: userError } = await supabaseUser.auth.getUser()
    if (userError || !user) {
      console.error(`[${matchId || 'unknown'}] Auth error:`, userError)
      return new Response('Unauthorized', { 
        status: 401,
        headers: corsHeaders 
      })
    }

    console.log(`[${matchId}] WebSocket connection request from user ${user.id}`)

    // Upgrade to WebSocket
    const upgrade = req.headers.get('upgrade') || ''
    if (upgrade.toLowerCase() !== 'websocket') {
      return new Response('Expected websocket', { 
        status: 426,
        headers: corsHeaders 
      })
    }

    let socket: WebSocket
    let response: Response
    try {
      // A client that offered subprotocols must get one back, or the browser drops the
      // connection. Echo only "bn-v1" — never the token.
      const upgradeResult = protocolToken
        ? Deno.upgradeWebSocket(req, { protocol: 'bn-v1' })
        : Deno.upgradeWebSocket(req)
      socket = upgradeResult.socket
      response = upgradeResult.response
    } catch (upgradeError) {
      console.error(`[${matchId}] Failed to upgrade WebSocket:`, upgradeError)
      return new Response('WebSocket upgrade failed', { 
        status: 500,
        headers: corsHeaders 
      })
    }

  // Track socket
  if (!sockets.has(matchId)) {
    sockets.set(matchId, new Set())
  }
  sockets.get(matchId)!.add(socket)

  // Use elevated key (new secret key, legacy service_role fallback) for database operations
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    getSecretKey()
  )

  socket.onopen = async () => {
    console.log(`[${matchId}] WebSocket opened for user ${user.id}`)
    // Send initial connection confirmation (client will send JOIN_MATCH after this)
    socket.send(JSON.stringify({
      type: 'connected',
      message: 'WebSocket connection established'
    }))
    
    // Connection tracking is now done via database, no need to check local state here
  }

  socket.onmessage = async (event) => {
    try {
      console.log(`[${matchId}] 📨 Raw message received:`, event.data)
      const message = JSON.parse(event.data)
      console.log(`[${matchId}] 📨 Parsed message:`, message)

      if (message.type === 'PING') {
        // Lightweight heartbeat - refresh connection and respond with PONG
        await refreshConnectionHeartbeat(matchId, socket, supabase)
        try {
          socket.send(JSON.stringify({ type: 'PONG' }))
        } catch (_err) {
          // Ignore send errors for heartbeat
        }
      } else if (message.type === 'JOIN_MATCH') {
        console.log(`[${matchId}] Processing JOIN_MATCH from user ${user.id}`)
        await handleJoinMatch(matchId, user.id, socket, supabase)
      } else if (message.type === 'EARLY_ANSWER') {
        console.log(`[${matchId}] Processing EARLY_ANSWER from user ${user.id}`)
        await handleEarlyAnswer(matchId, user.id, supabase)
      } else if (message.type === 'SUBMIT_STEP_ANSWER') {
        console.log(`[${matchId}] Processing SUBMIT_STEP_ANSWER from user ${user.id}`)
        const seg = (message.segment === 'sub' ? 'sub' : 'main') as 'main' | 'sub'
        const subIdx = (typeof message.subStepIndex === 'number' && Number.isFinite(message.subStepIndex))
          ? message.subStepIndex
          : 0
        await handleStepAnswer(matchId, user.id, message.stepIndex, seg, subIdx, message.answerIndex, socket, supabase, parseFocusReport(message.focus))
      } else if (message.type === 'SUBMIT_SEGMENT_ANSWER') {
        console.log(`[${matchId}] Processing SUBMIT_SEGMENT_ANSWER from user ${user.id}`)
        const seg = (message.segment === 'sub' ? 'sub' : 'main') as 'main' | 'sub'
        const stepIdx = (typeof message.stepIndex === 'number' && Number.isFinite(message.stepIndex))
          ? message.stepIndex
          : 0
        const subIdx = (typeof message.subStepIndex === 'number' && Number.isFinite(message.subStepIndex))
          ? message.subStepIndex
          : 0
        const ansIdx = (typeof message.answerIndex === 'number' && Number.isFinite(message.answerIndex))
          ? message.answerIndex
          : (typeof message.answer === 'number' ? message.answer : 0)
        await handleStepAnswer(matchId, user.id, stepIdx, seg, subIdx, ansIdx, socket, supabase, parseFocusReport(message.focus))
      } else if (message.type === 'SUBMIT_ANSWER') {
        console.log(`[${matchId}] Processing SUBMIT_ANSWER from user ${user.id}`)
        // Check if we're in step phase - if so, route to step handler
        const state = gameStates.get(matchId)
        if (state && state.currentPhase === 'steps') {
          if (state.progressMode === 'async') {
            // In async mode, derive canonical step/segment from DB progress to avoid out-of-sync.
            try {
              const { data: matchRow } = await supabase
                .from('matches')
                .select('current_round_id')
                .eq('id', matchId)
                .single()

              const roundId = matchRow?.current_round_id as string | undefined
              if (roundId) {
                const { data: progress } = await supabase
                  .from('match_round_player_progress_v1')
                  .select('*')
                  .eq('match_id', matchId)
                  .eq('round_id', roundId)
                  .eq('player_id', user.id)
                  .maybeSingle()

                const pStep = Number(progress?.current_step_index ?? 0)
                const pSeg = ((progress?.current_segment === 'sub') ? 'sub' : 'main') as 'main' | 'sub'
                const pSub = pSeg === 'sub' ? Number((progress as any)?.current_sub_step_index ?? 0) : 0

                await handleStepAnswer(matchId, user.id, pStep, pSeg, pSub, message.answer, socket, supabase)
              } else {
                await handleStepAnswer(matchId, user.id, state.currentStepIndex, state.currentSegment, state.currentSubStepIndex, message.answer, socket, supabase)
              }
            } catch {
              await handleStepAnswer(matchId, user.id, state.currentStepIndex, state.currentSegment, state.currentSubStepIndex, message.answer, socket, supabase)
            }
          } else {
            await handleStepAnswer(
              matchId,
              user.id,
              state.currentStepIndex,
              state.currentSegment,
              state.currentSubStepIndex,
              message.answer,
              socket,
              supabase
            )
          }
        } else {
          // V2: Always use handleSubmitAnswerV2 (migrations must be deployed first)
          await handleSubmitAnswerV2(matchId, user.id, message.answer, socket, supabase)
        }
      } else if (message.type === 'READY_FOR_NEXT_ROUND') {
        console.log(`[${matchId}] Processing READY_FOR_NEXT_ROUND from user ${user.id}`)
        await handleReadyForNextRound(matchId, user.id, socket, supabase)
      } else {
        console.warn(`[${matchId}] Unknown message type: ${message.type}`)
        socket.send(JSON.stringify({
          type: 'GAME_ERROR',
          message: `Unknown message type: ${message.type}`
        } as GameErrorEvent))
      }
    } catch (error) {
      console.error(`[${matchId}] Error handling message:`, error, event.data)
      socket.send(JSON.stringify({
        type: 'GAME_ERROR',
        message: 'Error processing message'
      } as GameErrorEvent))
    }
  }

  socket.onclose = async () => {
    console.log(`[${matchId}] WebSocket closed for user ${user.id}`)
    
    // Clear periodic check interval
    if ((socket as any)._checkInterval) {
      clearInterval((socket as any)._checkInterval)
      delete (socket as any)._checkInterval
    }
    
    // Get match to determine which player disconnected
    const { data: match } = await supabase
      .from('matches')
      .select('player1_id, player2_id')
      .eq('id', matchId)
      .single()

    if (match) {
      const isPlayer1 = match.player1_id === user.id
      const connectionColumn = isPlayer1 ? 'player1_connected_at' : 'player2_connected_at'
      
      // Clear connection status in database
      await supabase
        .from('matches')
        .update({
          [connectionColumn]: null
        })
        .eq('id', matchId)
      
      console.log(`[${matchId}] ✅ Cleared ${isPlayer1 ? 'player1' : 'player2'} connection status in database`)
    }
    
    // Remove from local sockets
    const matchSockets = sockets.get(matchId)
    if (matchSockets) {
      matchSockets.delete(socket)
      if (matchSockets.size === 0) {
        sockets.delete(matchId)
        // Cleanup game state when all sockets disconnected
        cleanupGameState(matchId)
      }
    }
  }

  socket.onerror = (error) => {
    console.error(`[${matchId}] WebSocket error:`, error)
    console.error(`[${matchId}] WebSocket error details:`, {
      type: error?.type,
      target: error?.target,
      error: String(error)
    })
  }

  return response
  } catch (error) {
    console.error('Edge Function error:', error)
    return new Response(`Internal server error: ${error instanceof Error ? error.message : String(error)}`, {
      status: 500,
      headers: corsHeaders
    })
  }
})

