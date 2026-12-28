import { useLayoutEffect, useRef, useState } from 'react';

/** Left to play at the start of a round of Briscola. (Scopa lays four of them on the table.) */
const WHOLE_DECK = 40;

let matches = 0;

interface Progress {
  roundNumber: number;
  /** In the deck and the hands. */
  cardsLeft: number;
}

/**
 * Whether a new match has begun: the round number falls, or the cards left to
 * play become more within a round, which is a restart in the first round. In
 * Scopa one more may also be a card the server refused; the whole deck is
 * always a new deal, even if a single card had been played. Exported for tests.
 */
export function isNewMatch(before: Progress, now: Progress): boolean {
  if (now.roundNumber !== before.roundNumber) return now.roundNumber < before.roundNumber;
  const more = now.cardsLeft - before.cardsLeft;
  return more > 1 || (more > 0 && now.cardsLeft === WHOLE_DECK);
}

/** A number of its own for every match, so that the 3D table starts each one with a fresh deck. */
export function useMatchKey(roundNumber: number, cardsLeft: number): number {
  const [key, setKey] = useState(() => ++matches);
  const last = useRef({ roundNumber, cardsLeft });
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { roundNumber, cardsLeft };
    if (isNewMatch(before, last.current)) setKey(++matches);
  }, [roundNumber, cardsLeft]);
  return key;
}

/** Which match a round belongs to: its key in a snapshot without the round number (adapters). */
export const matchOf = (roundKey: string): string => roundKey.slice(0, roundKey.lastIndexOf('-'));
