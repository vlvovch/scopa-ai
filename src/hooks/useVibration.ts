// What of a game is felt in the hand (src/platform/vibration.ts: the packaged
// apps only). The 3D table says itself when a card has touched it, so the
// games ask for their own cards only while they show the 2D one.
import { useCallback, useEffect } from 'react';
import { feel, wantFeelings } from '../platform/vibration';
import { useLatest } from '../table3d/ui/useLatest';

/** Returns what to call when a card of the player's own touches the 2D table; it never changes. */
export function useVibration(on: boolean, in3D: boolean): () => void {
  useEffect(() => {
    wantFeelings(on);
    return () => wantFeelings(false);
  }, [on]);
  const flat = useLatest(!in3D);
  return useCallback(() => {
    if (flat.current) feel('card');
  }, [flat]);
}

/** Something to celebrate: felt as its banner comes up. */
export function useFelt(shown: boolean): void {
  useEffect(() => {
    if (shown) feel('strong');
  }, [shown]);
}
