import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Loader2, ArrowLeft, Check, X, Trophy, Clock, Zap } from 'lucide-react';
import { useGame } from '@/hooks/useGame';
import { useElevatorShutter } from '@/components/transitions/ElevatorShutterTransition';
import type { MatchRow } from '@/types/schema';
import { motion, AnimatePresence } from 'framer-motion';
import { MatchPatternBackground } from '@/components/battle/MatchPatternBackground';
import { QuestionGraph } from '@/components/math/QuestionGraph';
import { QuestionImage } from '@/components/battle/QuestionImage';
import RankBadge from '@/components/RankBadge';
import RankUpTransition from '@/components/RankUpTransition';
import { RANKS, RankName, getRankByPoints } from '@/types/ranking';
import { ScienceText } from '@/components/chem/ScienceText';
import { normalizeInlineMathOption } from '@/lib/optionMath';
import type { GraphConfig } from '@/types/question-contract';

// The battle screen is laid out for a window at least this big (CSS px). On a shorter or
// narrower window - or with browser zoom turned up, which shrinks the CSS viewport - the whole
// screen is scaled down to fit, so every player sees the question, options and buttons
// without scrolling. Phones (< 768px wide) keep their own responsive layout.
const BATTLE_DESIGN_HEIGHT = 880;
const BATTLE_DESIGN_WIDTH = 1180;
const BATTLE_MIN_ZOOM = 0.6;
// Steps: 5 s to read the step question, then 15 s with the options (20 s on the server).
const STEP_ANSWER_SECONDS = 15;

function computeBattleZoom(): number {
  if (typeof window === 'undefined') return 1;
  const { innerWidth: w, innerHeight: h } = window;
  if (w < 768) return 1;
  const fit = Math.min(1, h / BATTLE_DESIGN_HEIGHT, w / BATTLE_DESIGN_WIDTH);
  return Math.max(BATTLE_MIN_ZOOM, Math.round(fit * 100) / 100);
}

function useBattleZoom(): number {
  const [zoom, setZoom] = useState(computeBattleZoom);
  useEffect(() => {
    const update = () => setZoom(computeBattleZoom());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return zoom;
}

export default function BattleConnected() {
  const battleZoom = useBattleZoom();
  const { matchId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const hasNavigatedToResults = useRef(false);
  const [match, setMatch] = useState<MatchRow | null>(null);
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [showRoundIntro, setShowRoundIntro] = useState(false);
  const [shouldAnimateMyWins, setShouldAnimateMyWins] = useState<boolean>(false);
  const [shouldAnimateOppWins, setShouldAnimateOppWins] = useState<boolean>(false);
  const prevMyWinsRef = useRef<number>(0);
  const prevOppWinsRef = useRef<number>(0);
  const [playerRanks, setPlayerRanks] = useState<Record<string, { display_name: string; rank_points: number }>>({});
  const initialRankPointsRef = useRef<number | null>(null);
  const hasRankUpRef = useRef(false);
  const [rankUpState, setRankUpState] = useState<{ from: RankName; to: RankName } | null>(null);

  // --- Data Fetching (Keep existing logic) ---
  useEffect(() => {
    const stateMatch = location.state?.match as MatchRow | undefined;
    if (stateMatch && stateMatch.id === matchId) {
      setMatch(stateMatch);
      return;
    }
  }, [location.state, matchId]);

  useEffect(() => {
    if (match) return;
    if (!matchId) {
      toast.error('No match ID provided');
      navigate('/matchmaking-new');
      return;
    }
    const fetchMatch = async () => {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        navigate('/matchmaking-new');
        return;
      }
      setCurrentUser(user.id);
      const { data, error } = await supabase
        .from('matches')
        .select('*')
        .eq('id', matchId)
        .maybeSingle();
      if (error || !data) {
        toast.error('Match not found');
        navigate('/matchmaking-new');
        return;
      }
      if (data.player1_id !== user.id && data.player2_id !== user.id) {
        toast.error('You are not part of this match');
        navigate('/matchmaking-new');
        return;
      }
      setMatch(data as MatchRow);
    };
    fetchMatch();
  }, [matchId, navigate, match]);

  useEffect(() => {
    if (!currentUser) {
      const getUser = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) setCurrentUser(user.id);
      };
      getUser();
    }
  }, [currentUser]);

  useEffect(() => {
    if (!match?.player1_id || !match?.player2_id) return;

    let cancelled = false;
    (async () => {
      // Make sure both players have a `players` row (guests don't until their first finished match).
      if (match.id) {
        await (supabase as any).rpc('ensure_players_for_match_v1', { p_match_id: match.id });
      }

      const { data, error } = await (supabase as any).rpc('get_players_rank_public_v1', {
        p_ids: [match.player1_id, match.player2_id],
      });

      if (cancelled) return;
      if (error || !Array.isArray(data)) return;

      const map: Record<string, { display_name: string; rank_points: number }> = {};
      for (const row of data as any[]) {
        if (row?.id) {
          map[String(row.id)] = {
            display_name: String(row.display_name ?? 'Player'),
            rank_points: Number(row.rank_points ?? 0),
          };
        }
      }
      setPlayerRanks(map);
    })();

    return () => {
      cancelled = true;
    };
  }, [match?.player1_id, match?.player2_id]);

  useEffect(() => {
    initialRankPointsRef.current = null;
    hasRankUpRef.current = false;
    setRankUpState(null);
  }, [match?.id]);

  const rankUpStorageKey = matchId && currentUser ? `rankUp:${matchId}:${currentUser}` : null;

  const readRankUpTransition = () => {
    if (!rankUpStorageKey) return null;
    try {
      const raw = sessionStorage.getItem(rankUpStorageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { from: RankName; to: RankName; ts: number };
      if (!parsed?.from || !parsed?.to || !parsed?.ts) return null;
      const ttlMs = 15 * 60 * 1000;
      if (Date.now() - parsed.ts > ttlMs) {
        sessionStorage.removeItem(rankUpStorageKey);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  };

  const writeRankUpTransition = (from: RankName, to: RankName) => {
    if (!rankUpStorageKey) return;
    try {
      sessionStorage.setItem(rankUpStorageKey, JSON.stringify({ from, to, ts: Date.now() }));
    } catch {
      // Ignore storage failures (private mode / storage full)
    }
  };

  useEffect(() => {
    if (!currentUser) return;
    const points = playerRanks[currentUser]?.rank_points;
    if (points == null || Number.isNaN(points)) return;
    if (initialRankPointsRef.current == null) {
      initialRankPointsRef.current = points;
    }
  }, [playerRanks, currentUser]);

  useEffect(() => {
    if (!rankUpStorageKey || hasRankUpRef.current) return;
    const stored = readRankUpTransition();
    if (!stored) return;
    hasRankUpRef.current = true;
    setRankUpState({ from: stored.from, to: stored.to });
  }, [rankUpStorageKey]);

  const { 
    status, playerRole, errorMessage, question, answerSubmitted, 
    results, roundNumber, lastRoundWinner, consecutiveWinsCount, 
    matchFinished, matchWinner, timerEndAt, timeRemaining, nextRoundTimeLeft, submitAnswer,
    phase, currentStepIndex, totalSteps, mainQuestionEndsAt, stepEndsAt,
    mainQuestionTimeLeft, stepTimeLeft, subStepTimeLeft, currentStep, currentSegment, currentSubStepIndex,
    submitEarlyAnswer, submitStepAnswer,
    hasRequestedEarlyAnswer, opponentRequestedEarlyAnswer,
    currentRoundNumber, targetRoundsToWin, playerRoundWins, matchOver, matchWinnerId,
    isWebSocketConnected, waitingForOpponent, waitingForOpponentToAcknowledge,
    allStepsComplete, waitingForOpponentToCompleteSteps, manualRetry, endedEarly
  } = useGame(match);

  // Open the match-found doors as soon as there is something to show: the first question, or
  // the "match cancelled" screen. (Without this they always stayed shut for the full fallback.)
  const { signalReady } = useElevatorShutter();
  useEffect(() => {
    if (status === 'playing' || endedEarly) signalReady();
  }, [status, endedEarly, signalReady]);

  // Opponent never connected: end the match after ~15 s so we aren't left waiting.
  // The server only cancels it if the opponent really never joined; once the match has
  // started (or ended) it answers with the current status and we stop asking.
  useEffect(() => {
    if (!matchId || status === 'playing' || endedEarly) return;
    let stopped = false;
    const tryCancel = async () => {
      const { data, error } = await (supabase as any).rpc('cancel_unjoined_match_v1', { p_match_id: matchId });
      if (error || !data?.success) return;
      if (data.status && data.status !== 'pending') stopped = true;
    };
    // Calls before the 15 s mark are no-ops on the server.
    const interval = window.setInterval(() => {
      if (!stopped) void tryCancel();
    }, 5000);
    return () => window.clearInterval(interval);
  }, [matchId, status, endedEarly]);

  // Opponent left mid-match and the server awarded it to us: show the normal results screen.
  useEffect(() => {
    if (endedEarly !== 'forfeit' || !matchId || hasNavigatedToResults.current) return;
    hasNavigatedToResults.current = true;
    toast.info('Your opponent left the match.');
    navigate(`/match-results/${matchId}`);
  }, [endedEarly, matchId, navigate]);

  useEffect(() => {
    if (!matchOver || !match?.player1_id || !match?.player2_id || !currentUser) return;
    if (hasRankUpRef.current) return;
    let cancelled = false;

    const getRankIndex = (rank: RankName) =>
      RANKS.findIndex(r => r.tier === rank.tier && r.subRank === rank.subRank);

    (async () => {
      const { data, error } = await (supabase as any).rpc('get_players_rank_public_v1', {
        p_ids: [match.player1_id, match.player2_id],
      });

      if (cancelled || error || !Array.isArray(data)) return;

      const map: Record<string, { display_name: string; rank_points: number }> = {};
      for (const row of data as any[]) {
        if (row?.id) {
          map[String(row.id)] = {
            display_name: String(row.display_name ?? 'Player'),
            rank_points: Number(row.rank_points ?? 0),
          };
        }
      }

      setPlayerRanks(map);

      const initialPoints = initialRankPointsRef.current;
      const currentPoints = map[currentUser]?.rank_points;
      if (initialPoints == null || currentPoints == null) return;

      const fromRank = getRankByPoints(initialPoints);
      const toRank = getRankByPoints(currentPoints);
      const fromIndex = getRankIndex(fromRank);
      const toIndex = getRankIndex(toRank);

      if (toIndex > fromIndex) {
        writeRankUpTransition(
          { tier: fromRank.tier, subRank: fromRank.subRank },
          { tier: toRank.tier, subRank: toRank.subRank }
        );
        hasRankUpRef.current = true;
        setRankUpState({
          from: { tier: fromRank.tier, subRank: fromRank.subRank },
          to: { tier: toRank.tier, subRank: toRank.subRank },
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [matchOver, match?.player1_id, match?.player2_id, currentUser]);

  // Track round wins for animation
  useEffect(() => {
    const isPlayer1 = match?.player1_id === currentUser;
    const opponentId = isPlayer1 ? match?.player2_id : match?.player1_id;
    const myWins = playerRoundWins?.[currentUser || ''] || 0;
    const oppWins = playerRoundWins?.[opponentId || ''] || 0;
    
    // Check if my wins increased
    if (myWins > prevMyWinsRef.current) {
      setShouldAnimateMyWins(true);
      setTimeout(() => setShouldAnimateMyWins(false), 600);
    }
    prevMyWinsRef.current = myWins;
    
    // Check if opponent wins increased
    if (oppWins > prevOppWinsRef.current) {
      setShouldAnimateOppWins(true);
      setTimeout(() => setShouldAnimateOppWins(false), 600);
    }
    prevOppWinsRef.current = oppWins;
  }, [playerRoundWins, currentUser, match]);

  useEffect(() => {
    if (!matchId || !matchOver || hasNavigatedToResults.current) return;
    hasNavigatedToResults.current = true;
    navigate(`/match-results/${matchId}`);
  }, [matchId, matchOver, navigate]);

  // Round Intro Effect
  useEffect(() => {
    if (roundNumber && roundNumber > 0 && status === 'playing') {
      setShowRoundIntro(true);
      const timer = setTimeout(() => setShowRoundIntro(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [roundNumber, status]);


  // Polling fallback - removed as it uses columns that don't exist in schema
  // Results are handled via WebSocket messages from useGame hook

  // --- Rendering Helpers ---

  const isPlayer1 = match?.player1_id === currentUser;
  const opponentId = isPlayer1 ? match?.player2_id : match?.player1_id;
  const myMeta = currentUser ? playerRanks[currentUser] : undefined;
  const oppMeta = opponentId ? playerRanks[opponentId] : undefined;
  const myName = myMeta?.display_name || 'YOU';
  const oppName = oppMeta?.display_name || 'OPPONENT';
  const myInitial = (myName?.[0] || 'Y').toUpperCase();
  const oppInitial = (oppName?.[0] || 'O').toUpperCase();
  const myRank = getRankByPoints(myMeta?.rank_points ?? 0);
  const oppRank = getRankByPoints(oppMeta?.rank_points ?? 0);
  const questionKeyBase = question?.id ? String(question.id) : 'question';
  const multiStepQuestionKey = `multi-step-${questionKeyBase}`;
  // Each step lasts 20 s on the server: the step question shows alone for the first
  // STEP_READING_SECONDS, then the options appear for the last STEP_ANSWER_SECONDS.
  const stepReadingLeft =
    phase === 'steps' && stepTimeLeft !== null ? Math.max(0, stepTimeLeft - STEP_ANSWER_SECONDS) : 0;
  const stepOptionsVisible = stepReadingLeft <= 0;
  const stepAnswerTimeLeft = stepTimeLeft === null ? null : Math.min(stepTimeLeft, STEP_ANSWER_SECONDS);
  const stepsBodyKey = `steps-body-${questionKeyBase}-${currentStepIndex}-${currentSubStepIndex}-${currentSegment}`;
  const singleQuestionKey = `playing-${questionKeyBase}`;
  const paperGraph: GraphConfig | null | undefined = (question as any)?.graph
    ? ({ ...(question as any).graph, color: 'black' } as GraphConfig)
    : undefined;
  const questionImageUrl: string | null =
    (question as { imageUrl?: string | null; image_url?: string | null } | null | undefined)?.imageUrl ||
    (question as { imageUrl?: string | null; image_url?: string | null } | null | undefined)?.image_url ||
    null;
  const questionMotionInitial = { opacity: 0, y: 16, scale: 0.98 };
  const questionMotionAnimate = { opacity: 1, y: 0, scale: 1 };
  const questionMotionExit = {
    opacity: 0,
    y: -12,
    scale: 0.98,
    transition: { duration: 0.2, ease: 'easeIn' },
  };
  const questionMotionTransition = { duration: 0.4, ease: 'easeOut', delay: 1 };

  if (!match || !currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center relative overflow-hidden">
        <MatchPatternBackground />
        <div className="flex flex-col items-center gap-4 relative z-10">
          <div className="relative">
            <div className="w-16 h-16 border-4 border-t-blue-500 border-r-transparent border-b-blue-500 border-l-transparent rounded-full animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-8 h-8 bg-blue-500/20 rounded-full animate-pulse" />
            </div>
          </div>
          <p className="text-blue-500 font-mono tracking-widest text-sm">INITIALIZING BATTLEGROUND</p>
        </div>
      </div>
    );
  }

  if (endedEarly === 'abandoned') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
        <MatchPatternBackground />
        <div className="max-w-md w-full bg-slate-950/40 border border-white/10 p-8 rounded-2xl text-center relative z-10 backdrop-blur-sm">
          <h2 className="text-xl font-bold text-white mb-2">MATCH CANCELLED</h2>
          <p className="text-white/60 mb-6 text-sm">
            Your opponent didn't join in time. No rank points were changed.
          </p>
          <button
            onClick={() => navigate('/matchmaking-new')}
            className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition-colors"
          >
            FIND ANOTHER MATCH
          </button>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
        <MatchPatternBackground />
        <div className="max-w-md w-full bg-red-950/10 border border-red-500/20 p-8 rounded-2xl text-center relative z-10 backdrop-blur-sm">
          <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
            <X className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">CONNECTION LOST</h2>
          <p className="text-red-200/60 mb-6 text-sm">{errorMessage || 'The neural link was severed.'}</p>
          <div className="flex flex-col gap-3">
            {manualRetry && (
              <button
                onClick={manualRetry}
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition-colors"
              >
                RETRY CONNECTION
              </button>
            )}
            <button 
              onClick={() => navigate('/matchmaking-new')}
              className="w-full py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl font-medium transition-colors"
            >
              RETURN TO LOBBY
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="text-white font-sans selection:bg-blue-500/30 overflow-hidden relative flex flex-col"
      // zoom scales everything inside, so the height is divided by it to still fill the window.
      style={{ zoom: battleZoom, height: `calc(100dvh / ${battleZoom})` }}
    >
      <MatchPatternBackground />
      
      {/* Background Elements */}
      <div className="absolute top-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-blue-500/50 to-transparent pointer-events-none" />
      
      {/* Round Intro Overlay */}
      <AnimatePresence>
        {showRoundIntro && (
          <motion.div
            initial={{ opacity: 0, scale: 1.2 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8, filter: 'blur(20px)' }}
            transition={{ duration: 0.5 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm pointer-events-none"
          >
            <div className="text-center">
              <motion.div 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="text-blue-500 font-mono tracking-[0.5em] text-sm mb-4 uppercase"
              >
                Subject: {match.subject}
              </motion.div>
              <h1 className="text-7xl md:text-9xl font-black text-white tracking-tighter italic">
                ROUND {roundNumber}
              </h1>
              <motion.div 
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ delay: 0.4, duration: 0.5 }}
                className="h-2 w-32 bg-blue-500 mx-auto mt-6 rounded-full"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-4 py-2 md:px-6 md:py-3 flex justify-between items-center shrink-0">
        <button 
          onClick={() => navigate('/matchmaking-new')}
          className="flex items-center gap-2 text-white/40 hover:text-white transition-colors group"
        >
          <div className="p-2 rounded-lg bg-white/5 group-hover:bg-white/10 transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </div>
          <span className="text-sm font-medium tracking-wide">EXIT</span>
        </button>

        <div className="flex items-center gap-2 px-4 py-1.5 bg-blue-500/10 border border-blue-500/20 rounded-full backdrop-blur-md">
          <div className={`w-2 h-2 rounded-full ${status.includes('connected') || status === 'playing' ? 'bg-green-500 animate-pulse' : 'bg-yellow-500'}`} />
          <span className="text-xs font-mono text-blue-200 uppercase tracking-wider">
            {status.replace('_', ' ')}
          </span>
        </div>
      </header>

      {/* Main Arena */}
      <main className="relative z-10 w-full max-w-5xl mx-auto px-4 md:px-6 flex flex-col flex-1 min-h-0">

        {/* Score/Status Bar */}
        <div className="grid grid-cols-3 gap-4 mb-4 items-end shrink-0">
          {/* Player Stats */}
          <div className="flex flex-col items-start">
            {/* Round Win Counter - Large and Prominent */}
            <div className="mb-1">
              <motion.div
                key={`my-wins-${playerRoundWins?.[currentUser || ''] || 0}`}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ 
                  scale: shouldAnimateMyWins ? [1, 1.4, 1] : 1,
                  opacity: 1,
                }}
                transition={{ 
                  duration: 0.6,
                  ease: "easeOut",
                  scale: shouldAnimateMyWins ? {
                    times: [0, 0.3, 1],
                    duration: 0.6
                  } : { duration: 0.3 }
                }}
                className="text-5xl md:text-6xl font-black text-blue-400 drop-shadow-[0_0_20px_rgba(96,165,250,0.6)]"
              >
                {playerRoundWins?.[currentUser || ''] || 0}
              </motion.div>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center shadow-lg shadow-blue-500/20 ring-1 ring-blue-400/30">
                <span className="font-bold text-lg">{myInitial}</span>
              </div>
              <div>
                <div className="text-xs text-blue-200/50 font-mono mb-0.5">OPERATOR</div>
                <div className="font-bold text-shadow-glow text-lg">{myName}</div>
                <RankBadge rank={{ tier: myRank.tier, subRank: myRank.subRank }} size="md" className="mt-2" />
              </div>
            </div>
          </div>

          {/* Timer / Round Indicator */}
          <div className="flex flex-col items-center pb-2">
            <div className="text-xs text-white/30 font-mono mb-2 uppercase tracking-widest">
              ROUND {currentRoundNumber || roundNumber || 0}
              {phase === 'steps' && totalSteps > 0 && ` • STEP ${currentStepIndex + 1}/${totalSteps}${currentSegment === 'sub' ? ` • SUB ${currentSubStepIndex + 1}` : ''}`}
            </div>
            <div className={`text-5xl font-black font-mono tracking-tighter tabular-nums transition-colors duration-300 ${
              ((phase === 'main_question' && (mainQuestionTimeLeft ?? 60) <= 10) ||
               (phase === 'steps' && stepOptionsVisible && (stepAnswerTimeLeft ?? 15) <= (currentSegment === 'sub' ? 2 : 5)) ||
               (phase === 'question' && (timeRemaining ?? 60) <= 10))
                ? 'text-red-500 drop-shadow-[0_0_15px_rgba(239,68,68,0.5)]' 
                : 'text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.2)]'
            }`}>
              {phase === 'main_question' && mainQuestionTimeLeft !== null
                ? `${Math.floor(mainQuestionTimeLeft / 60)}:${String(mainQuestionTimeLeft % 60).padStart(2, '0')}`
                : phase === 'steps' && stepAnswerTimeLeft !== null
                ? `${stepAnswerTimeLeft}s`
                : `${Math.floor((timeRemaining ?? 0) / 60)}:${String((timeRemaining ?? 0) % 60).padStart(2, '0')}`
              }
            </div>
          </div>

          {/* Opponent Stats */}
          <div className="flex flex-col items-end">
            {/* Round Win Counter - Large and Prominent */}
            <div className="mb-1">
              <motion.div
                key={`opp-wins-${playerRoundWins?.[opponentId || ''] || 0}`}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ 
                  scale: shouldAnimateOppWins ? [1, 1.4, 1] : 1,
                  opacity: 1,
                }}
                transition={{ 
                  duration: 0.6,
                  ease: "easeOut",
                  scale: shouldAnimateOppWins ? {
                    times: [0, 0.3, 1],
                    duration: 0.6
                  } : { duration: 0.3 }
                }}
                className="text-5xl md:text-6xl font-black text-red-400 drop-shadow-[0_0_20px_rgba(248,113,113,0.6)]"
              >
                {playerRoundWins?.[opponentId || ''] || 0}
              </motion.div>
            </div>
            <div className="flex items-center gap-3 flex-row-reverse text-right">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-lg transition-colors ring-1 ${
                status === 'playing' || status === 'results' 
                  ? 'bg-gradient-to-br from-red-600 to-red-800 shadow-red-500/20 ring-red-400/30' 
                  : 'bg-white/5 ring-white/10'
              }`}>
                <span className="font-bold text-lg">{status.includes('connect') ? '?' : oppInitial}</span>
              </div>
              <div>
                <div className="text-xs text-red-200/50 font-mono mb-0.5">TARGET</div>
                <div className="font-bold text-shadow-glow text-lg">{oppName}</div>
                <RankBadge rank={{ tier: oppRank.tier, subRank: oppRank.subRank }} size="md" className="mt-2" />
              </div>
            </div>
          </div>
        </div>

        {/* Game Content */}
        <div className="flex-1 min-h-0 relative overflow-y-auto flex items-start justify-center pb-4">
          <AnimatePresence mode="wait">
            {/* CONNECTING STATE */}
            {(status === 'connecting' || status === 'connected' || status === 'both_connected') && (
              <motion.div
                key="connecting"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1, filter: "blur(10px)" }}
                className="text-center self-center"
              >
                <div className="relative w-32 h-32 mx-auto mb-8">
                  <div className="absolute inset-0 border-2 border-blue-500/20 rounded-full" />
                  <div className="absolute inset-0 border-2 border-t-blue-500 rounded-full animate-spin" />
                  {status === 'both_connected' && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <Check className="w-12 h-12 text-blue-500" />
                    </div>
                  )}
                </div>
                <h2 className="text-3xl font-bold mb-3 tracking-tight">
                  {status === 'both_connected' ? 'OPPONENT LOCKED' : 'WAITING FOR OPPONENT TO JOIN'}
                </h2>
                <p className="text-white/40 font-mono text-sm">
                  {status === 'both_connected'
                    ? 'INITIATING COMBAT SEQUENCE...'
                    : "THE MATCH IS CANCELLED IF THEY DON'T JOIN WITHIN 15 SECONDS"}
                </p>
              </motion.div>
            )}

            {/* MULTI-STEP: Persistent main question + phase body */}
            {status === 'playing'
              && question
              && !showRoundIntro
              && (phase === 'main_question' || (phase === 'steps' && currentStep))
              && !(phase === 'steps' && allStepsComplete && waitingForOpponentToCompleteSteps)
              && (
                <motion.div
                  key={multiStepQuestionKey}
                  initial={questionMotionInitial}
                  animate={questionMotionAnimate}
                  exit={questionMotionExit}
                  transition={questionMotionTransition}
                  className="match-paper w-full max-w-[96rem] mx-auto px-4 md:px-8 lg:px-12"
                >
                  <div className="paper-card mb-4">
                    <div className="paper-meta mb-4">
                      Main Question
                    </div>
                    {paperGraph && (
                      <div className="mb-6">
                        <QuestionGraph graph={paperGraph} />
                      </div>
                    )}
                    <h3 className="paper-title">
                      <ScienceText text={question.stem || (question as any).questionText || question.title || ''} />
                    </h3>
                    {questionImageUrl && <QuestionImage src={questionImageUrl} />}
                    <div className="mt-4 paper-meta">
                      {totalSteps} step{totalSteps !== 1 ? 's' : ''} will follow
                    </div>
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    {phase === 'main_question' ? (
                      <motion.div
                        key={`main-phase-${questionKeyBase}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="w-full"
                      >
                        {/* Pinned to the bottom of the scroll area so it is always on screen,
                            however long the question is. */}
                        <div className="w-full sticky bottom-0 z-10 pt-3 pb-1 bg-gradient-to-t from-black/80 via-black/60 to-transparent">
                          <button
                            onClick={() => {
                              if (!isWebSocketConnected) {
                                toast.error('Connection lost. Please wait for reconnection...');
                                return;
                              }
                              if (hasRequestedEarlyAnswer) return;
                              submitEarlyAnswer();
                            }}
                            disabled={!isWebSocketConnected || hasRequestedEarlyAnswer}
                            className={`w-full py-4 px-8 rounded-md text-xl transition-colors border ${
                              !isWebSocketConnected
                                ? 'bg-white text-black/50 border-slate-300 cursor-not-allowed opacity-70'
                                : hasRequestedEarlyAnswer
                                  ? 'bg-slate-100 text-black/60 border-slate-300 cursor-wait'
                                  : 'bg-white hover:bg-slate-50 text-black border-slate-300 cursor-pointer'
                            }`}
                          >
                            {!isWebSocketConnected
                              ? 'Connecting...'
                              : hasRequestedEarlyAnswer
                                ? 'Starting the steps...'
                                : 'Submit Answer Early'}
                          </button>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key={stepsBodyKey}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="w-full"
                      >
                        <div className="paper-card mb-8">
                          <div className="space-y-4 mb-6">
                            <div className="paper-meta">
                              {currentSegment === 'sub'
                                ? `Step ${currentStepIndex + 1} • Sub-step ${currentSubStepIndex + 1}`
                                : `Step ${currentStepIndex + 1} of ${totalSteps}`}
                            </div>
                            <h3 className="paper-title">
                              <ScienceText text={String(currentStep?.prompt || (currentStep as any)?.question || '')} />
                            </h3>
                            {currentSegment === 'sub' && (
                              <p className="text-sm text-black mt-3">
                                Quick check — must be correct to earn this step&apos;s marks
                              </p>
                            )}
                          </div>

                          {!stepOptionsVisible && (
                            <div className="mt-6 rounded-md border border-dashed border-slate-400 py-8 text-center text-black/70">
                              <div className="text-sm uppercase tracking-widest">Read the question</div>
                              <div className="mt-1 text-lg font-semibold tabular-nums">Options in {stepReadingLeft}s</div>
                            </div>
                          )}

                          {stepOptionsVisible && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                            {currentStep?.options?.filter((o: string) => String(o).trim()).map((option: string, idx: number) => (
                              <button
                                key={idx}
                                onClick={() => !answerSubmitted && submitStepAnswer(currentStepIndex, idx)}
                                disabled={answerSubmitted || (stepTimeLeft !== null && stepTimeLeft <= 0)}
                                className="paper-option"
                              >
                                <div className="flex items-center gap-4">
                                  <div className="paper-option-letter">
                                    {String.fromCharCode(65 + idx)}
                                  </div>
                                  <ScienceText
                                    text={normalizeInlineMathOption(String(option))}
                                    className="paper-option-text"
                                    smilesSize="sm"
                                  />
                                </div>
                              </button>
                            ))}
                          </div>
                          )}

                          {answerSubmitted && (
                            <motion.div
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              className="mt-6 text-left"
                            >
                              <div className="inline-flex items-center gap-2 px-4 py-2 bg-white text-black rounded-md text-sm border border-slate-300">
                                <Check className="w-4 h-4" />
                                Answer submitted
                              </div>
                            </motion.div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}

            {/* WAITING FOR OPPONENT TO COMPLETE ALL STEPS */}
            {status === 'playing' && phase === 'steps' && allStepsComplete && waitingForOpponentToCompleteSteps && (
              <motion.div
                key="waiting-steps"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.05 }}
                className="w-full max-w-2xl self-center bg-white/5 backdrop-blur-2xl border border-white/10 rounded-3xl p-8 md:p-12 text-center shadow-[0_0_50px_rgba(0,0,0,0.5)]"
              >
                <div className="mb-6">
                  <Loader2 className="w-16 h-16 animate-spin text-blue-400 mx-auto mb-4" />
                  <h2 className="text-3xl font-bold mb-2 tracking-tight">
                    ALL PARTS COMPLETE
                  </h2>
                  <p className="text-white/60 font-mono text-sm mb-4">
                    You have finished all {totalSteps} part{totalSteps !== 1 ? 's' : ''}
                  </p>
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-500/10 text-blue-400 rounded-full text-sm font-medium border border-blue-500/20 backdrop-blur-sm">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    WAITING FOR OPPONENT TO FINISH ALL PARTS...
                  </div>
                </div>
              </motion.div>
            )}

            {/* PLAYING STATE (Single-step) */}
            {status === 'playing' && question && phase === 'question' && !showRoundIntro && (
              <motion.div
                key={singleQuestionKey}
                initial={questionMotionInitial}
                animate={questionMotionAnimate}
                exit={questionMotionExit}
                transition={questionMotionTransition}
                className="match-paper w-full max-w-[96rem] mx-auto px-4 md:px-8 lg:px-12"
              >
                {/* Question Card */}
                <div className="paper-card mb-8">
                  <div className="paper-meta mb-4">
                    This is main question
                  </div>
                  <h3 className="paper-title">
                    <ScienceText text={question.stem || question.questionText} />
                  </h3>
                  {questionImageUrl && <QuestionImage src={questionImageUrl} />}
                </div>

                {/* Answers Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {question.steps?.[0]?.options?.filter(o => String(o).trim()).map((option, idx) => (
                    <button
                      key={idx}
                      onClick={() => !answerSubmitted && submitAnswer(idx)}
                      disabled={answerSubmitted}
                      className="paper-option"
                    >
                      <div className="flex items-center gap-4">
                        <div className="paper-option-letter">
                          {String.fromCharCode(65 + idx)}
                        </div>
                        <ScienceText
                          text={normalizeInlineMathOption(String(option))}
                          className="paper-option-text"
                          smilesSize="sm"
                        />
                      </div>
                    </button>
                  ))}
                </div>

                {answerSubmitted && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }} 
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-6 text-left"
                  >
                    <div className="inline-flex items-center gap-2 px-4 py-2 bg-white text-black rounded-md text-sm border border-slate-300">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Awaiting result confirmation
                    </div>
                  </motion.div>
                )}
              </motion.div>
            )}

            {/* RESULTS STATE */}
            {(() => {
              const shouldShowResults = status === 'results' && results
              console.log('[BattleConnected] Results render check:', {
                status,
                hasResults: !!results,
                shouldShowResults,
                resultsPlayer1Answer: results?.player1_answer,
                resultsPlayer2Answer: results?.player2_answer,
                resultsRoundWinner: results?.round_winner
              })
              return null
            })()}
            {status === 'results' && results && (
              <motion.div
                key="results"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.05, filter: "blur(10px)" }}
                className="w-full max-w-2xl self-center bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 md:p-12 text-center shadow-[0_0_50px_rgba(0,0,0,0.5)] relative overflow-hidden"
              >
                {rankUpState && (
                  <RankUpTransition fromRank={rankUpState.from} toRank={rankUpState.to} active />
                )}
                <div className="relative z-10">
                  <div className="mb-8">
                  {results.round_winner === currentUser ? (
                    <motion.div 
                      initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring" }}
                      className="inline-block p-4 rounded-full bg-yellow-500/20 mb-4 ring-4 ring-yellow-500/10"
                    >
                      <Trophy className="w-12 h-12 text-yellow-500" />
                    </motion.div>
                  ) : results.round_winner === null ? (
                    <div className="inline-block p-4 rounded-full bg-white/10 mb-4 ring-4 ring-white/5">
                      <Clock className="w-12 h-12 text-white/60" />
                    </div>
                  ) : (
                    <div className="inline-block p-4 rounded-full bg-red-500/20 mb-4 ring-4 ring-red-500/10">
                      <X className="w-12 h-12 text-red-500" />
                    </div>
                  )}
                  
                  {matchOver && matchWinnerId ? (
                      <>
                        <h2 className="text-4xl font-bold mb-2 tracking-tight">
                          {matchWinnerId === currentUser ? 'MATCH WON' : 'MATCH LOST'}
                        </h2>
                        <div className="text-lg font-bold mb-2">
                          Final Score: {isPlayer1 ? (playerRoundWins?.[currentUser || ''] || 0) : (playerRoundWins?.[opponentId || ''] || 0)} - {isPlayer1 ? (playerRoundWins?.[opponentId || ''] || 0) : (playerRoundWins?.[currentUser || ''] || 0)}
                        </div>
                        <p className="text-white/40 font-mono text-sm">
                          {matchWinnerId === currentUser ? 'VICTORY ACHIEVED!' : 'BETTER LUCK NEXT TIME.'}
                        </p>
                      </>
                  ) : (
                      <>
                        <h2 className="text-4xl font-bold mb-2 tracking-tight">
                          {results.round_winner === currentUser ? 'ROUND SECURED' : results.round_winner === null ? 'STALEMATE' : 'ROUND LOST'}
                        </h2>
                        <div className="text-sm text-white/60 font-mono mb-2">
                          Round {currentRoundNumber || 1} of {targetRoundsToWin || 4} needed
                        </div>
                        {results.p1Score !== undefined && results.p2Score !== undefined && (
                          <div className="text-lg font-bold mb-2">
                            Round Score: {isPlayer1 ? results.p1Score : results.p2Score} - {isPlayer1 ? results.p2Score : results.p1Score}
                          </div>
                        )}
                        <div className="text-sm font-bold mb-2">
                          Match Score: {isPlayer1 ? (playerRoundWins?.[currentUser || ''] || 0) : (playerRoundWins?.[opponentId || ''] || 0)} - {isPlayer1 ? (playerRoundWins?.[opponentId || ''] || 0) : (playerRoundWins?.[currentUser || ''] || 0)}
                        </div>
                        <p className="text-white/40 font-mono text-sm">
                          {results.round_winner === currentUser ? 'EXCELLENT WORK, OPERATOR.' : 'ADJUST STRATEGY.'}
                        </p>
                      </>
                  )}
                  </div>

                  {/* Step-by-step results with "X out of 4" format */}
                  {results.stepResults && results.stepResults.length > 0 && (
                    <div className="mb-8">
                      {(() => {
                        const getPartCorrect = (stepResult: any, forPlayer1: boolean) => {
                          const partCorrect = forPlayer1 ? stepResult.p1PartCorrect : stepResult.p2PartCorrect;
                          if (typeof partCorrect === 'boolean') return partCorrect;
                          const answer = forPlayer1 ? stepResult.p1AnswerIndex : stepResult.p2AnswerIndex;
                          const correctAnswer = stepResult.correctAnswer;
                          if (answer === undefined || answer === null || correctAnswer === undefined || correctAnswer === null) {
                            return false;
                          }
                          return answer === correctAnswer;
                        };
                        const fallbackMyPartsCorrect = results.stepResults.filter((stepResult) => getPartCorrect(stepResult, isPlayer1)).length;
                        const fallbackOppPartsCorrect = results.stepResults.filter((stepResult) => getPartCorrect(stepResult, !isPlayer1)).length;
                        const totalParts =
                          typeof results.totalParts === 'number' && results.totalParts > 0
                            ? results.totalParts
                            : results.stepResults.length;

                        const myPartsCorrect =
                          typeof (isPlayer1 ? results.p1PartsCorrect : results.p2PartsCorrect) === 'number'
                            ? (isPlayer1 ? results.p1PartsCorrect : results.p2PartsCorrect)
                            : fallbackMyPartsCorrect;
                        const oppPartsCorrect =
                          typeof (isPlayer1 ? results.p2PartsCorrect : results.p1PartsCorrect) === 'number'
                            ? (isPlayer1 ? results.p2PartsCorrect : results.p1PartsCorrect)
                            : fallbackOppPartsCorrect;

                        const iWon = myPartsCorrect > oppPartsCorrect;
                        const isTie = myPartsCorrect === oppPartsCorrect;

                        return (
                          <>
                                <div className="grid grid-cols-2 gap-6 mb-6">
                                  <motion.div
                                    initial={{ x: -20, opacity: 0 }}
                                    animate={{ x: 0, opacity: 1 }}
                                    transition={{ delay: 0.1 }}
                                    className={`p-6 rounded-2xl border-2 ${
                                      iWon 
                                        ? 'bg-green-500/20 border-green-500/40' 
                                        : isTie
                                        ? 'bg-blue-500/20 border-blue-500/40'
                                        : 'bg-red-500/20 border-red-500/40'
                                    }`}
                                  >
                                    <div className="text-xs font-mono text-white/60 mb-2 uppercase tracking-wider">YOU</div>
                                    <div className={`text-5xl md:text-6xl font-black mb-2 ${
                                      iWon ? 'text-green-400' : isTie ? 'text-blue-400' : 'text-red-400'
                                    }`}>
                                      {myPartsCorrect} out of {totalParts}
                                    </div>
                                    <div className="text-sm text-white/60 font-mono">
                                      {myPartsCorrect === totalParts ? 'Perfect!' : `${totalParts - myPartsCorrect} incorrect`}
                                    </div>
                                  </motion.div>
                                  
                                  <motion.div
                                    initial={{ x: 20, opacity: 0 }}
                                    animate={{ x: 0, opacity: 1 }}
                                    transition={{ delay: 0.2 }}
                                    className={`p-6 rounded-2xl border-2 ${
                                      !iWon && !isTie
                                        ? 'bg-green-500/20 border-green-500/40' 
                                        : isTie
                                        ? 'bg-blue-500/20 border-blue-500/40'
                                        : 'bg-red-500/20 border-red-500/40'
                                    }`}
                                  >
                                    <div className="text-xs font-mono text-white/60 mb-2 uppercase tracking-wider">OPPONENT</div>
                                    <div className={`text-5xl md:text-6xl font-black mb-2 ${
                                      !iWon && !isTie ? 'text-green-400' : isTie ? 'text-blue-400' : 'text-red-400'
                                    }`}>
                                      {oppPartsCorrect} out of {totalParts}
                                    </div>
                                    <div className="text-sm text-white/60 font-mono">
                                      {oppPartsCorrect === totalParts ? 'Perfect!' : `${totalParts - oppPartsCorrect} incorrect`}
                                    </div>
                                  </motion.div>
                                </div>
                          
                          {/* Divider */}
                          <div className="h-px w-full bg-gradient-to-r from-transparent via-white/20 to-transparent mb-6" />
                          
                          {/* Winner Announcement */}
                            <motion.div
                              initial={{ scale: 0.9, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ delay: 0.3 }}
                              className="text-center mb-6"
                            >
                              {isTie ? (
                                <div className="text-2xl font-bold text-blue-400">STALEMATE</div>
                              ) : iWon ? (
                                <div className="text-2xl font-bold text-green-400">YOU WON THIS ROUND</div>
                              ) : (
                                <div className="text-2xl font-bold text-red-400">OPPONENT WON THIS ROUND</div>
                              )}
                            </motion.div>
                          
                          {/* Step-by-step breakdown */}
                          <details className="mt-4">
                            <summary className="text-sm font-mono text-white/60 mb-3 uppercase tracking-wider cursor-pointer hover:text-white/80 transition-colors">
                              Step Breakdown
                            </summary>
                            <div className="space-y-2 mt-3">
                              {results.stepResults.map((stepResult, idx) => {
                                const myCorrect = (() => {
                                  const partCorrect = isPlayer1 ? stepResult.p1PartCorrect : stepResult.p2PartCorrect
                                  if (typeof partCorrect === 'boolean') return partCorrect
                                  const myAnswer = isPlayer1 ? stepResult.p1AnswerIndex : stepResult.p2AnswerIndex
                                  const correctAnswer = stepResult.correctAnswer
                                  if (myAnswer === undefined || myAnswer === null || correctAnswer === undefined || correctAnswer === null) {
                                    return false
                                  }
                                  return myAnswer === correctAnswer
                                })()
                                const myMarks = isPlayer1
                                  ? (stepResult.p1StepAwarded ?? stepResult.p1Marks ?? stepResult.marks ?? 0)
                                  : (stepResult.p2StepAwarded ?? stepResult.p2Marks ?? stepResult.marks ?? 0)
                                return (
                                  <div
                                    key={idx}
                                    className={`p-2 rounded-lg border text-left text-xs ${
                                      myCorrect ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold">Step {stepResult.stepIndex + 1}</span>
                                      <span className="font-mono">
                                        {myCorrect ? '✓' : '✗'} {myMarks} pts
                                      </span>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </details>
                        </>
                      );
                    })()}
                    </div>
                  )}
                </div>

                {/* Single-step results */}
                {(!results.stepResults || results.stepResults.length === 0) && results.player1_answer !== undefined && results.player2_answer !== undefined && (
                  <>
                      <div className="grid grid-cols-2 gap-4 mb-8">
                        <motion.div 
                          initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.1 }}
                          className={`p-4 rounded-2xl border ${
                          (playerRole === 'player1' && results.player1_correct) || (playerRole === 'player2' && results.player2_correct)
                            ? 'bg-green-500/10 border-green-500/20' 
                            : 'bg-red-500/10 border-red-500/20'
                        }`}>
                          <div className="text-xs font-mono opacity-50 mb-1">YOU CHOSE</div>
                          <div className="text-xl font-bold flex items-center justify-center gap-2">
                            {(() => {
                              const myAnswer = playerRole === 'player1' ? results.player1_answer : results.player2_answer
                              const myCorrect = (playerRole === 'player1' && results.player1_correct) || (playerRole === 'player2' && results.player2_correct)
                              const answerDisplay = myAnswer !== null && myAnswer !== undefined 
                                ? (myAnswer === 0 ? 'A' : myAnswer === 1 ? 'B' : myAnswer === 2 ? 'C' : myAnswer === 3 ? 'D' : String(myAnswer))
                                : 'N/A'
                              return (
                                <>
                                  {answerDisplay}
                                  {myCorrect ? <Check className="w-5 h-5 text-green-500" /> : <X className="w-5 h-5 text-red-500" />}
                                </>
                              )
                            })()}
                          </div>
                        </motion.div>

                        <motion.div 
                          initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2 }}
                          className={`p-4 rounded-2xl border ${
                          (playerRole === 'player1' && results.player2_correct) || (playerRole === 'player2' && results.player1_correct)
                            ? 'bg-green-500/10 border-green-500/20' 
                            : 'bg-red-500/10 border-red-500/20'
                        }`}>
                          <div className="text-xs font-mono opacity-50 mb-1">OPPONENT CHOSE</div>
                          <div className="text-xl font-bold flex items-center justify-center gap-2">
                            {(() => {
                              const oppAnswer = playerRole === 'player1' ? results.player2_answer : results.player1_answer
                              const oppCorrect = (playerRole === 'player1' && results.player2_correct) || (playerRole === 'player2' && results.player1_correct)
                              const answerDisplay = oppAnswer !== null && oppAnswer !== undefined 
                                ? (oppAnswer === 0 ? 'A' : oppAnswer === 1 ? 'B' : oppAnswer === 2 ? 'C' : oppAnswer === 3 ? 'D' : String(oppAnswer))
                                : 'N/A'
                              return (
                                <>
                                  {answerDisplay}
                                  {oppCorrect ? <Check className="w-5 h-5 text-green-500" /> : <X className="w-5 h-5 text-red-500" />}
                                </>
                              )
                            })()}
                          </div>
                        </motion.div>
                      </div>
                  </>
                )}
                
                {/* Fallback: Show basic results if structure is different */}
                {(!results.stepResults || results.stepResults.length === 0) && (results.player1_answer === undefined || results.player2_answer === undefined) && (
                  <div className="mb-8 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
                    <div className="text-sm font-mono text-yellow-400 mb-2">⚠️ Results data structure mismatch</div>
                    <div className="text-xs text-white/60 font-mono">
                      player1_answer: {results.player1_answer ?? 'null'} | 
                      player2_answer: {results.player2_answer ?? 'null'} | 
                      round_winner: {results.round_winner ?? 'null'}
                    </div>
                  </div>
                )}

                {!matchOver && (
                  <div className="mt-6">
                    {nextRoundTimeLeft !== null && nextRoundTimeLeft > 0 ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className="text-sm font-mono text-white/60">NEXT ROUND STARTS IN</div>
                        <div className="text-3xl font-bold">{nextRoundTimeLeft}s</div>
                      </div>
                    ) : waitingForOpponentToAcknowledge ? (
                      <div className="flex flex-col items-center gap-3">
                        <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
                        <div className="text-sm font-mono text-white/60">
                          WAITING FOR OPPONENT TO FINISH VIEWING RESULTS...
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm font-mono text-white/60 text-center">
                        STARTING NEXT ROUND...
                      </div>
                    )}
                  </div>
                )}
                {matchOver && (
                  <div className="mt-4">
                    <button
                      onClick={() => navigate('/matchmaking-new')}
                      className="px-6 py-3 bg-white text-black font-bold rounded-full hover:scale-105 transition-transform hover:shadow-[0_0_30px_rgba(255,255,255,0.3)]"
                    >
                      RETURN TO LOBBY
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {/* MATCH FINISHED */}
            {status === 'match_finished' && (
              <motion.div
                key="finished"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center relative z-50"
              >
                <div className="mb-8">
                  <Trophy className={`w-32 h-32 mx-auto mb-6 ${matchWinner === currentUser ? 'text-yellow-400 drop-shadow-[0_0_30px_rgba(250,204,21,0.5)]' : 'text-gray-500'}`} />
                  <h1 className="text-6xl md:text-8xl font-black mb-6 tracking-tighter bg-clip-text text-transparent bg-gradient-to-b from-white to-white/50">
                    {matchWinner === currentUser ? 'VICTORY' : matchWinner === opponentId ? 'DEFEAT' : 'DRAW'}
                  </h1>
                </div>
                <button 
                  onClick={() => navigate('/matchmaking-new')}
                  className="px-8 py-4 bg-white text-black font-bold rounded-full hover:scale-105 transition-transform hover:shadow-[0_0_30px_rgba(255,255,255,0.3)]"
                >
                  RETURN TO BASE
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}