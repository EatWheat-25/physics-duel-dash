import { useCallback, useEffect, useRef } from 'react';
import { playStepReadySound } from '@/utils/matchSounds';

// Fair play: players may leave the match tab freely (like chess.com). This only measures it,
// so the server can record it next to each answer. Nothing here blocks or punishes anyone.

export type FocusReport = {
  awayMs: number;
  leaves: number;
  firstLeaveMs: number | null;
  mainAwayMs: number;
};

type Phase = 'question' | 'main_question' | 'steps' | 'result';

function isAway(): boolean {
  if (typeof document === 'undefined') return false;
  return document.hidden || !document.hasFocus();
}

export function useFocusTracker(phase: Phase, roundKey: string | null, stepKey: string | null) {
  const step = useRef({ key: null as string | null, startedAt: 0, awayMs: 0, leaves: 0, firstLeaveMs: null as number | null });
  const main = useRef({ key: null as string | null, awayMs: 0 });
  const awaySince = useRef<number | null>(null);
  const phaseRef = useRef<Phase>(phase);

  // Close the current away stretch (if any) into the running totals.
  const settle = useCallback((now: number) => {
    if (awaySince.current === null) return;
    const ms = now - awaySince.current;
    if (phaseRef.current === 'steps') step.current.awayMs += ms;
    else if (phaseRef.current === 'main_question') main.current.awayMs += ms;
    awaySince.current = now;
  }, []);

  // Phase changes: settle time to the phase it was spent in, then switch.
  useEffect(() => {
    const now = Date.now();
    settle(now);
    phaseRef.current = phase;
  }, [phase, settle]);

  // New round: reset main-question time away.
  useEffect(() => {
    if (roundKey && main.current.key !== roundKey) {
      settle(Date.now());
      main.current = { key: roundKey, awayMs: 0 };
    }
  }, [roundKey, settle]);

  // New step: reset step counters, and chime if the player is in another tab or app.
  useEffect(() => {
    if (phase !== 'steps' || !stepKey || step.current.key === stepKey) return;
    const now = Date.now();
    settle(now);
    step.current = { key: stepKey, startedAt: now, awayMs: 0, leaves: 0, firstLeaveMs: null };
    if (isAway()) playStepReadySound();
  }, [phase, stepKey, settle]);

  useEffect(() => {
    const onChange = () => {
      const now = Date.now();
      if (isAway()) {
        if (awaySince.current !== null) return;
        awaySince.current = now;
        if (phaseRef.current === 'steps' && step.current.key) {
          step.current.leaves += 1;
          if (step.current.firstLeaveMs === null) step.current.firstLeaveMs = now - step.current.startedAt;
        }
      } else {
        settle(now);
        awaySince.current = null;
      }
    };
    document.addEventListener('visibilitychange', onChange);
    window.addEventListener('blur', onChange);
    window.addEventListener('focus', onChange);
    return () => {
      document.removeEventListener('visibilitychange', onChange);
      window.removeEventListener('blur', onChange);
      window.removeEventListener('focus', onChange);
    };
  }, [settle]);

  // Report for the step being answered now (includes an away stretch still in progress).
  return useCallback((): FocusReport => {
    settle(Date.now());
    return {
      awayMs: Math.round(step.current.awayMs),
      leaves: step.current.leaves,
      firstLeaveMs: step.current.firstLeaveMs,
      mainAwayMs: Math.round(main.current.awayMs),
    };
  }, [settle]);
}
