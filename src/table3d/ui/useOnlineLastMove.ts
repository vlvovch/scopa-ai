import { useEffect, useMemo, useState } from 'react';
import type { MultiplayerPlayerId, PlayerVisibleGameState } from '../../games/scopa/multiplayer/types';
import type { MovingCard } from '../adapters/scopa';
import {
  finishedState, lastMoveOf, nextStep, replayAction, type LastMove, type LastMoveStep, type OnlineRoundEnd,
} from '../adapters/scopaLastMove';
import { useLatest } from './useLatest';
import type { TurnStep } from './useTable3D';

interface Input<End extends OnlineRoundEnd> {
  /** The 3D table is in view; otherwise nothing is played and the state passes through. */
  active: boolean;
  state: PlayerVisibleGameState | null;
  playerId: MultiplayerPlayerId | null;
  roundEnd: End | null;
  /** The move before it is still under way, or the table is still being laid. */
  busy: boolean;
  turnMs: (step: TurnStep) => number | null;
  /** The card has reached the table; the sounds belong here. */
  onLanded: (move: LastMove) => void;
}

/**
 * Plays the last move of an online round at the 3D table (see scopaLastMove.ts).
 * `state`, `moving` and `roundEnd` replace the ones of the game; while it is
 * `pending`, the leftovers and the summary wait.
 */
export function useOnlineLastMove<End extends OnlineRoundEnd>(input: Input<End>) {
  const { active, state, playerId, busy, turnMs, onLanded } = input;
  const [step, setStep] = useState<LastMoveStep | null>(null);

  // The game forgets the round's end with its summary, before the state moves
  // on: behind the final screen the table still has to show it
  const [ended, setEnded] = useState<{ state: PlayerVisibleGameState; roundEnd: End } | null>(null);
  useEffect(() => {
    if (state && input.roundEnd) setEnded({ state, roundEnd: input.roundEnd });
  }, [state, input.roundEnd]);
  const roundEnd = input.roundEnd ?? (ended?.state === state ? ended?.roundEnd ?? null : null);

  const move = useMemo(() => (state && roundEnd ? lastMoveOf(state, roundEnd) : null), [state, roundEnd]);
  const finished = useMemo(
    () => (state && playerId && roundEnd ? finishedState(state, playerId, roundEnd) : null),
    [state, playerId, roundEnd],
  );

  const over = finished !== null;
  const running = active && over;
  const landed = useLatest(onLanded);
  useEffect(() => {
    const action = replayAction({ ended: over, active, busy, step });
    if (action === 'forget') setStep(null);
    if (action === 'forget' || action === 'stay') return;
    const advance = () => {
      const next = nextStep(step, move);
      if (move && (next === 'capturing' || next === 'done') && step !== 'capturing') landed.current(move);
      setStep(next);
    };
    if (action === 'begin') {
      advance();
      return;
    }
    const ms = step === 'capturing' ? turnMs('capture')
      : step === 'reveal' ? turnMs('reveal')
      : turnMs(move?.player === 'human' ? 'playerMove' : 'move');
    const timer = setTimeout(advance, ms ?? 0);
    return () => clearTimeout(timer);
  }, [over, active, busy, step, move, turnMs, landed]);

  const applied = running && (step === 'capturing' || step === 'done');
  const moving = useMemo<MovingCard | null>(
    () => (running && move && step && step !== 'done' ? { ...move, phase: step } : null),
    [running, move, step],
  );
  return { state: applied ? finished : state, moving, roundEnd, pending: running && step !== 'done' };
}
