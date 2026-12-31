// The win odds of a Briscola round, from its first card to its last.
//
// The simulation (useWinOdds) knows a position's odds only while that
// position lies on the table, and drops them with the next card. The panel
// is on screen for the whole round, so this keeps the last estimate until
// there is a newer one:
//
//   - our turn: the odds of our best card, and of each card;
//   - our card is played: the odds that card had, which are the odds of the
//     position it makes, so nothing is computed again;
//   - the opponent leads, or answers a card played before its odds were
//     known: the odds of the position as it stands;
//   - cards on the move, and the end of the round: the last estimate.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, GameState } from '../types';
import type { WinOdds, WinOddsView } from '../ai/winOdds';
import { useWinOdds } from './useWinOdds';

/**
 * What the bottom seat ('human', player 1 in watch mode) knows of a round in
 * play, or null if there is nothing to compute. `answered` is the card of
 * ours whose odds are already on screen.
 */
export function oddsView(game: GameState, answered: string | null): WinOddsView | null {
  const { round, players } = game;
  const { leadCard } = round.trick;
  const opponentToMove = round.currentPlayer !== 'human';
  if (players.human.hand.length === 0) return null;
  if (opponentToMove && leadCard && leadCard.id === answered) return null;
  return {
    hand: players.human.hand,
    player: 'human',
    trump: round.trump,
    trumpSuit: round.trumpSuit,
    leadCard,
    deckCount: round.deck.length,
    myCaptured: players.human.captured,
    oppCaptured: players.cpu.captured,
    opponentToMove,
  };
}

/** The card that left the hand, if one was played. */
export function playedFrom(before: Card[], now: Card[]): Card | null {
  if (now.length !== before.length - 1) return null;
  return before.find((c) => !now.some((n) => n.id === c.id)) ?? null;
}

interface RoundOdds {
  /** For the panel: the last estimate, null before the round's first one. */
  shown: WinOdds | null;
  computing: boolean;
  /** Our turn: each card's odds, while they are of the hand on the table. */
  perCard: WinOdds['perCard'];
}

export function useRoundOdds({
  enabled,
  game,
  dealt,
  settled,
  totalSamples,
}: {
  enabled: boolean;
  /** The round as it is shown, or null without one. */
  game: GameState | null;
  /** The round's cards are out: until then there are no odds. */
  dealt: boolean;
  /** No trick is being cleared and no card drawn. */
  settled: boolean;
  totalSamples: number;
}): RoundOdds {
  const [shown, setShown] = useState<WinOdds | null>(null);
  const [answered, setAnswered] = useState<string | null>(null);

  const view = useMemo(
    () => (enabled && game && dealt && settled ? oddsView(game, answered) : null),
    [enabled, game, dealt, settled, answered]
  );
  const { odds, computing } = useWinOdds({ enabled, view, totalSamples });

  useEffect(() => {
    if (odds) setShown(odds);
  }, [odds]);

  // Another round, or the panel switched off
  const running = enabled && dealt;
  useEffect(() => {
    if (running) return;
    setShown(null);
    setAnswered(null);
  }, [running]);

  const hand = game?.players.human.hand;
  const handBefore = useRef(hand);
  useEffect(() => {
    const before = handBefore.current;
    handBefore.current = hand;
    const card = running && before && hand && playedFrom(before, hand);
    const known = card && shown?.perCard?.[card.id];
    if (!known) return;
    setShown(known);
    setAnswered(card.id);
  }, [running, hand, shown]);

  // Not of the last round while the next is dealt
  return { shown: running ? shown : null, computing, perCard: view?.opponentToMove === false ? odds?.perCard : undefined };
}
