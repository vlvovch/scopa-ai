import { useEffect } from 'react';
import type { DealStage } from '../adapters/scopa';
import type { Table3DControl } from './useTable3D';
import { useLatest } from './useLatest';

const STEP = { table: 'dealTable', pause: 'dealPause', hands: 'dealHands' } as const;

/**
 * Runs the dealing steps of a game shown in 3D. Stands in for the 2D
 * DealingAnimation, whose timer moves the game from one step to the next;
 * the 3D view does the drawing itself.
 */
export function DealingTimer({ stage, held, turnMs, onComplete }: {
  /** The step in progress, null when nothing is dealt. */
  stage: DealStage | null;
  /** The table is not ready for it yet (still loading, or busy with a capture). */
  held: boolean;
  turnMs: Table3DControl['turnMs'];
  onComplete: () => void;
}) {
  const latest = useLatest(onComplete);
  useEffect(() => {
    if (!stage || held) return;
    const timer = setTimeout(() => latest.current(), turnMs(STEP[stage]) ?? 0);
    return () => clearTimeout(timer);
  }, [stage, held, turnMs, latest]);
  return null;
}
