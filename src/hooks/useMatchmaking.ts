import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type { MatchRow } from '@/types/schema';
import { useElevatorShutter } from '@/components/transitions/ElevatorShutterTransition';
import type { MatchDoorPlayers } from '@/components/transitions/ElevatorShutterTransition';

interface MatchmakingState {
  status: 'idle' | 'searching' | 'matched';
  match: MatchRow | null;
  error: string | null;
}

export function useMatchmaking(): {
  status: 'idle' | 'searching' | 'matched';
  match: MatchRow | null;
  error: string | null;
  startMatchmaking: (subject?: string, level?: string) => Promise<void>;
  startBotMatch: (subject?: string, level?: string) => Promise<void>;
  leaveQueue: () => Promise<void>;
  queueStartTime: number | null;
} {
  const navigate = useNavigate();
  const { startMatch, setMatchPlayers } = useElevatorShutter();
  const [state, setState] = useState<MatchmakingState>({
    status: 'idle',
    match: null,
    error: null,
  });

  const isSearchingRef = useRef(false);
  const isStartingBotRef = useRef(false);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const queueStartTimeRef = useRef<number | null>(null);
  const [queueStartTime, setQueueStartTime] = useState<number | null>(null);
  const requestIdRef = useRef(0);
  const botRequestIdRef = useRef(0);
  const currentUserIdRef = useRef<string | null>(null);
  const matchmakingParamsRef = useRef<{ subject: string; level: string } | null>(null);
  const pollCountRef = useRef(0);
  // When the server put us in the queue, in SERVER time (ms). Used to tell a new match from
  // an old one without comparing against this device's clock, which can be off by seconds.
  const serverQueuedAtRef = useRef<number | null>(null);
  const rememberQueuedAt = (data: any) => {
    const parsed = data?.queued_at ? Date.parse(data.queued_at) : NaN;
    if (Number.isFinite(parsed)) serverQueuedAtRef.current = parsed;
  };

  const buildPlaceholderPlayers = useCallback((): MatchDoorPlayers => {
    return {
      left: {
        displayName: 'YOU',
        rankPoints: null,
        level: 1,
        initial: 'Y',
        isPlaceholder: true,
      },
      right: {
        displayName: 'OPPONENT',
        rankPoints: null,
        level: 1,
        initial: 'O',
        isPlaceholder: true,
      },
    };
  }, []);

  const hydrateMatchPlayers = useCallback(
    async (match: MatchRow) => {
      try {
        if (!currentUserIdRef.current) {
          const { data: { user } } = await supabase.auth.getUser();
          currentUserIdRef.current = user?.id ?? null;
        }

        const currentUserId = currentUserIdRef.current;
        if (!currentUserId) return;

        const isPlayer1 = match.player1_id === currentUserId;
        const opponentId = isPlayer1 ? match.player2_id : match.player1_id;

        // Players who have never finished a match (e.g. guests) have no `players` row yet,
        // so the name lookup below would come back empty. Create any missing rows first.
        await (supabase as any).rpc('ensure_players_for_match_v1', { p_match_id: match.id });

        const { data, error } = await (supabase as any).rpc('get_players_rank_public_v1', {
          p_ids: [currentUserId, opponentId],
        });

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

        const myRow = map[currentUserId];
        const oppRow = map[opponentId];

        const leftDisplay = myRow?.display_name ?? 'YOU';
        const rightDisplay = oppRow?.display_name ?? 'OPPONENT';

        setMatchPlayers({
          left: {
            displayName: leftDisplay,
            rankPoints: myRow?.rank_points ?? null,
            level: 1,
            initial: (leftDisplay?.[0] || 'Y').toUpperCase(),
            isPlaceholder: !myRow,
          },
          right: {
            displayName: rightDisplay,
            rankPoints: oppRow?.rank_points ?? null,
            level: 1,
            initial: (rightDisplay?.[0] || 'O').toUpperCase(),
            isPlaceholder: !oppRow,
          },
        });
      } catch (error) {
        console.error('[MATCHMAKING] Failed to hydrate match players:', error);
      }
    },
    [setMatchPlayers]
  );

  const runMatchFoundTransition = useCallback(
    (match: MatchRow) => {
      const placeholderPlayers = buildPlaceholderPlayers();
      // Purple elevator shutter: close doors, navigate behind, then open once BattleConnected signals question is rendered.
      void startMatch({
        message: 'MATCH FOUND',
        // Timeout fallback so we never hang forever if the battle page fails to signal readiness.
        // Kept short: if the opponent is slow to join, the battle page shows that instead.
        loadingMs: 6000,
        waitForReady: true,
        players: placeholderPlayers,
        onClosed: () => {
          navigate(`/online-battle-new/${match.id}`, {
            state: { match },
          });
        },
      });
      void hydrateMatchPlayers(match);
    },
    [navigate, startMatch, buildPlaceholderPlayers, hydrateMatchPlayers]
  );

  // Poll for matches when in searching state
  useEffect(() => {
    if (state.status !== 'searching') {
      // Clear any existing polling
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      return;
    }

    const handleMatchFound = (match: MatchRow) => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      setState({ status: 'matched', match, error: null });
      setQueueStartTime(null);
      queueStartTimeRef.current = null;
      toast.success('Match found! Starting battle...');
      runMatchFoundTransition(match);
    };

    const checkForMatch = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          console.log('[MATCHMAKING] Poll: No user, skipping check');
          return;
        }

        pollCountRef.current += 1;

        // Presence heartbeat: the server only pairs players whose queue row was refreshed in
        // the last 12 s, so a tab that stopped searching drops out of the queue on its own.
        // false = our row is gone (e.g. this tab was throttled in the background); re-queue now.
        let mustRequeue = false;
        if (matchmakingParamsRef.current && pollCountRef.current % 3 !== 0) {
          const { data: stillQueued, error: hbError } = await (supabase as any).rpc('queue_heartbeat_v1');
          if (!hbError && stillQueued === false) mustRequeue = true;
        }

        // Re-invoke the matchmaker RPC every 3rd tick (~9s) so the
        // server-side bot fallback (>= 60s wait) can trigger. The RPC is
        // idempotent: it checks for a human opponent first, preserves
        // queue position, and reuses any existing match.
        if (matchmakingParamsRef.current && (mustRequeue || pollCountRef.current % 3 === 0)) {
          const { subject, level } = matchmakingParamsRef.current;
          console.log('[MATCHMAKING] Poll: Re-invoking matchmake-simple (tick', pollCountRef.current, ')');
          try {
            const { data: rpcData, error: rpcError } = await supabase.functions.invoke('matchmake-simple', {
              body: { subject, level },
            });
            if (!rpcError && rpcData?.matched && rpcData?.match) {
              const match = rpcData.match as MatchRow;
              console.log('[MATCHMAKING] ✅ Re-invoke returned match:', match.id);
              handleMatchFound(match);
              return;
            }
            if (!rpcError) rememberQueuedAt(rpcData);
          } catch (err) {
            console.warn('[MATCHMAKING] Poll: Re-invoke matchmake-simple failed (non-fatal):', err);
          }
        }

        // Normal poll: check the matches table. Include 'in_progress': if the opponent's
        // socket connects first the match can leave 'pending' before our next poll.
        const { data: matches, error } = await supabase
          .from('matches')
          .select('*')
          .or(`player1_id.eq.${user.id},player2_id.eq.${user.id}`)
          .in('status', ['pending', 'in_progress'])
          .order('created_at', { ascending: false })
          .limit(1);

        if (error) {
          console.error('[MATCHMAKING] Poll: Error checking for match:', error);
          return;
        }

        if (matches && matches.length > 0) {
          const match = matches[0] as MatchRow;

          // Only take a match created after the server queued us. Both timestamps are
          // server time, so a wrong device clock can't make a new match look old.
          // (Old matches are ended by the server's reaper, so this is only a safety net.)
          const queuedAt = serverQueuedAtRef.current;
          if (queuedAt !== null && Date.parse(match.created_at) < queuedAt - 5000) {
            console.log('[MATCHMAKING] Poll: Found old match, ignoring...', {
              matchId: match.id,
              matchCreatedAt: match.created_at,
              serverQueuedAt: new Date(queuedAt).toISOString(),
            });
            return;
          }
          
          console.log(`[MATCHMAKING] ✅ Poll detected fresh match, navigating...`, match.id);
          handleMatchFound(match);
        } else {
          console.log('[MATCHMAKING] Poll: No match found yet, continuing to wait...');
        }
      } catch (error) {
        console.error('[MATCHMAKING] Poll: Error in polling:', error);
      }
    };

    // Poll every 3 seconds (reduced from 2s to reduce backend load)
    pollIntervalRef.current = setInterval(checkForMatch, 3000);

    // Cleanup on unmount
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [state.status, runMatchFoundTransition]);

  // Leave the queue when this page goes away while still searching (navigating elsewhere in
  // the app, closing the tab, reloading). Otherwise the queue row lingers and someone else
  // gets paired with a player who isn't there.
  const accessTokenRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.status !== 'searching') return;
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) accessTokenRef.current = data.session?.access_token ?? null;
    });

    const leaveWithKeepalive = () => {
      const token = accessTokenRef.current;
      if (!token) return;
      // keepalive lets the request finish after the page is gone.
      void fetch(`${SUPABASE_URL}/rest/v1/rpc/leave_queue_v1`, {
        method: 'POST',
        keepalive: true,
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      }).catch(() => {});
    };

    window.addEventListener('pagehide', leaveWithKeepalive);
    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', leaveWithKeepalive);
    };
  }, [state.status]);

  const statusRef = useRef(state.status);
  statusRef.current = state.status;
  useEffect(() => {
    return () => {
      // Unmounted while searching (left the lobby without pressing cancel).
      if (statusRef.current === 'searching') {
        requestIdRef.current += 1;
        void (supabase as any).rpc('leave_queue_v1');
      }
    };
  }, []);

  const startMatchmaking = useCallback(async (subject: string, level: string) => {
    if (isSearchingRef.current) {
      console.log('[MATCHMAKING] Already searching, ignoring duplicate call');
      return;
    }

    if (state.status === 'searching') {
      console.log('[MATCHMAKING] Already in queue, ignoring duplicate call');
      return;
    }

    isSearchingRef.current = true;
    const requestId = ++requestIdRef.current;

    // Optimistic UI: enter searching immediately for instant button feedback
    const startedAt = Date.now();
    queueStartTimeRef.current = startedAt;
    setQueueStartTime(startedAt);
    setState(prev => ({ ...prev, status: 'searching', error: null }));

    try {
      // Get current user
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        throw new Error('No authenticated user');
      }

      currentUserIdRef.current = user.id;
      matchmakingParamsRef.current = { subject, level };
      pollCountRef.current = 0;
      serverQueuedAtRef.current = null;
      console.log(`[MATCHMAKING] Starting matchmaking for user ${user.id} (subject: ${subject}, level: ${level})`);

      // Call matchmaker edge function with subject and level
      const { data, error } = await supabase.functions.invoke('matchmake-simple', {
        body: { subject, level },
      });

      // If the user cancelled while this request was in-flight, ignore late results.
      if (requestId !== requestIdRef.current) {
        console.log('[MATCHMAKING] Stale matchmaking response ignored (cancelled or superseded).');
        return;
      }

      if (error) {
        // If error is an object with message/details, extract them
        const errorMessage = error.message || error.details || JSON.stringify(error);
        const errorObj = new Error(errorMessage);
        (errorObj as any).details = error.details;
        (errorObj as any).hint = error.hint;
        throw errorObj;
      }
      
      // Check if data contains an error field (edge function returned error in 200 response)
      if (data && typeof data === 'object' && 'error' in data) {
        const errorMessage = data.error || 'Failed to start matchmaking';
        const errorObj = new Error(errorMessage);
        (errorObj as any).details = data.details;
        (errorObj as any).hint = data.hint;
        throw errorObj;
      }

      console.log('[MATCHMAKING] Response:', data);

      // If matched immediately, navigate right away
      if (data?.matched && data?.match) {
        const match = data.match as MatchRow;
        console.log(`[MATCHMAKING] ✅ Instant match! Match ID: ${match.id}`);
        
        // Clear polling if it exists
        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }

        setState({
          status: 'matched',
          match: match,
          error: null,
        });
        setQueueStartTime(null);
        queueStartTimeRef.current = null;

        toast.success('Match found! Starting battle...');
        runMatchFoundTransition(match);
      } else if (data?.matched === false && data?.queued === true) {
        // Queued - stay in searching state and let polling handle match detection
        rememberQueuedAt(data);
        console.log('[MATCHMAKING] Queued, will poll for match...');
        toast.info('Searching for opponent...');
        // Polling effect will handle match detection
      } else {
        // Unexpected response - treat as queued
        console.warn('[MATCHMAKING] Unexpected response format, treating as queued:', data);
        // Already in searching state; keep it.
        toast.info('Searching for opponent...');
      }

    } catch (error: any) {
      // If the user cancelled while this request was in-flight, ignore errors too.
      if (requestId !== requestIdRef.current) {
        console.log('[MATCHMAKING] Stale matchmaking error ignored (cancelled or superseded).');
        return;
      }
      console.error('[MATCHMAKING] Failed:', error);
      const errorMessage = error?.message || error?.details || 'Failed to start matchmaking';
      const errorHint = error?.hint || '';
      console.error('[MATCHMAKING] Error details:', { message: errorMessage, hint: errorHint, fullError: error });
      setState(prev => ({
        ...prev,
        status: 'idle',
        error: errorMessage,
      }));
      toast.error(`Failed to start matchmaking. ${errorHint ? errorHint : 'Please try again.'}`);
      setQueueStartTime(null);
      queueStartTimeRef.current = null;
      
      // Clear polling on error
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    } finally {
      isSearchingRef.current = false;
    }
  }, [state.status, runMatchFoundTransition]);

  const startBotMatch = useCallback(async (subject: string, level: string) => {
    if (isStartingBotRef.current) {
      console.log('[MATCHMAKING] Bot match already starting, ignoring duplicate call');
      return;
    }

    if (state.status === 'searching') {
      console.log('[MATCHMAKING] Already in queue, cannot start bot match');
      return;
    }

    isStartingBotRef.current = true;
    const requestId = ++botRequestIdRef.current;

    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        throw new Error('No authenticated user');
      }

      currentUserIdRef.current = user.id;
      console.log(`[MATCHMAKING] Starting bot match for user ${user.id} (subject: ${subject}, level: ${level})`);

      const { data, error } = await supabase.functions.invoke('matchmake-simple', {
        body: { subject, level, bot_only: true },
      });

      if (requestId !== botRequestIdRef.current) {
        console.log('[MATCHMAKING] Stale bot matchmaking response ignored.');
        return;
      }

      if (error) {
        const errorMessage = error.message || error.details || JSON.stringify(error);
        const errorObj = new Error(errorMessage);
        (errorObj as any).details = error.details;
        (errorObj as any).hint = error.hint;
        throw errorObj;
      }

      if (data && typeof data === 'object' && 'error' in data) {
        const errorMessage = (data as any).error || 'Failed to start bot match';
        const errorObj = new Error(errorMessage);
        (errorObj as any).details = (data as any).details;
        (errorObj as any).hint = (data as any).hint;
        throw errorObj;
      }

      if (data?.matched && data?.match) {
        const match = data.match as MatchRow;

        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }

        setState({
          status: 'matched',
          match,
          error: null,
        });
        setQueueStartTime(null);
        queueStartTimeRef.current = null;

        toast.success('Bot match found! Starting battle...');
        runMatchFoundTransition(match);
        return;
      }

      throw new Error('Failed to start bot match');
    } catch (error: any) {
      if (requestId !== botRequestIdRef.current) {
        console.log('[MATCHMAKING] Stale bot matchmaking error ignored.');
        return;
      }
      console.error('[MATCHMAKING] Bot match failed:', error);
      const errorMessage = error?.message || error?.details || 'Failed to start bot match';
      const errorHint = error?.hint || '';
      toast.error(`Failed to start bot match. ${errorHint ? errorHint : 'Please try again.'}`);
      setState(prev => ({
        ...prev,
        error: errorMessage,
      }));
    } finally {
      isStartingBotRef.current = false;
    }
  }, [state.status, runMatchFoundTransition]);

  const leaveQueue = useCallback(async () => {
    console.log('[MATCHMAKING] Leaving queue');
    // Invalidate any in-flight start request so late responses are ignored.
    requestIdRef.current += 1;

    // Clear polling
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }

    try {
      // Leaves the queue AND ends a match that was created for us at this exact moment but
      // that we never joined, so the opponent is released instead of waiting alone.
      const { error: leaveError } = await (supabase as any).rpc('leave_queue_v1');
      if (leaveError) {
        console.warn('[MATCHMAKING] leave_queue_v1 failed, falling back to queue delete:', leaveError);
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          await supabase.from('matchmaking_queue').delete().eq('player_id', user.id);
        }
      }
      toast.info('Left queue');
    } catch (error) {
      console.error('[MATCHMAKING] Error leaving queue:', error);
    }

    setState({
      status: 'idle',
      match: null,
      error: null,
    });
    isSearchingRef.current = false;
    setQueueStartTime(null);
    queueStartTimeRef.current = null;
    matchmakingParamsRef.current = null;
    pollCountRef.current = 0;
    serverQueuedAtRef.current = null;
  }, []);

  return {
    status: state.status,
    match: state.match,
    error: state.error,
    startMatchmaking,
    startBotMatch,
    leaveQueue,
    queueStartTime,
  };
}
