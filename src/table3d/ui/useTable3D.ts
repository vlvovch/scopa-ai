import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SPEED_MULTIPLIER, type AnimationSpeed, type TableView } from '../../hooks/useSettings';
import { moveMs, TURN_MS_3D } from '../timing';
import { markTable3DKnown } from './announced';
import { useLatest } from './useLatest';

/** Why the 3D table is not on screen although it was chosen; also the name of its text (t.table3d). */
export type Table3DFailure = 'unavailable' | 'notLoaded' | 'stopped';
export type TurnStep = keyof typeof TURN_MS_3D;

export interface Table3DControl {
  /** The game is shown in 3D: chosen, and possible here. */
  active: boolean;
  /** Still laying the table: the game holds its turns, so that nothing is missed. */
  waiting: boolean;
  /**
   * For a move that arrives while the table is still being laid (a language
   * model's answer): resolves when `waiting` ends, also by a way back to 2D.
   * Null when there is nothing to wait for. The function never changes.
   */
  whenLaid: () => Promise<void> | null;
  failure: Table3DFailure | null;
  dismissFailure: () => void;
  /** Switch views; choosing 3D again after a failure tries again (after a failed download the page may need a reload first). */
  choose: (view: TableView) => void;
  /**
   * How long a step of a turn takes in the 3D view, at the chosen animation
   * speed; null in 2D, where the games keep their own timing. The function
   * never changes, so a switch in the middle of a turn restarts nothing.
   */
  turnMs: (step: TurnStep) => number | null;
  /** From the view: the first picture is up (false: the view is gone). */
  setReady: (ready: boolean) => void;
  fail: (reason: Table3DFailure) => void;
}

/**
 * The games' side of the 3D table: which view is on, and what the turn timers
 * have to know. `playing`: a match is on the table.
 */
export function useTable3D(
  view: TableView,
  speed: AnimationSpeed,
  playing: boolean,
  onChooseView: (view: TableView) => void,
): Table3DControl {
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<Table3DFailure | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const active = view === '3d' && failure === null;
  const waiting = active && !ready;
  const latest = useLatest({ active, waiting, speed, onChooseView });

  // Asking for 3D again (in Settings, say) deserves another try, and so does
  // the next match: its opponent may be one whose files are there
  useEffect(() => {
    if (view === '3d' && playing) return;
    setFailure(null);
    setDismissed(false);
  }, [view, playing]);

  // By whatever way it was chosen: whoever knows it need not be told of it (Table3DAnnouncement.tsx)
  useEffect(() => {
    if (view === '3d') markTable3DKnown();
  }, [view]);

  const choose = useCallback((next: TableView) => {
    setFailure(null);
    setDismissed(false);
    latest.current.onChooseView(next);
  }, [latest]);

  const turnMs = useCallback((step: TurnStep) => {
    if (!latest.current.active) return null;
    const ms = step === 'move' ? moveMs() : TURN_MS_3D[step];
    return Math.max(10, ms * SPEED_MULTIPLIER[latest.current.speed]);
  }, [latest]);

  const held = useRef<Array<() => void>>([]);
  const whenLaid = useCallback(
    () => (latest.current.waiting ? new Promise<void>((resolve) => held.current.push(resolve)) : null),
    [latest],
  );
  useEffect(() => {
    if (!waiting) held.current.splice(0).forEach((resolve) => resolve());
  }, [waiting]);

  const dismissFailure = useCallback(() => setDismissed(true), []);

  return useMemo(() => ({
    active,
    waiting,
    whenLaid,
    failure: view === '3d' && !dismissed ? failure : null,
    dismissFailure,
    choose,
    turnMs,
    setReady,
    fail: setFailure,
  }), [active, waiting, whenLaid, failure, dismissed, view, dismissFailure, choose, turnMs]);
}
