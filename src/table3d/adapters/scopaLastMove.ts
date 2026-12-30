// The Scopa server does not send the last move of a round, only where the
// cards ended up. The summary used to cover the board at that point; the 3D
// table stays in view, so the move is worked out from the final piles.

import type { Card, PlayerId } from '../../games/scopa/types';
import type { MultiplayerPlayerId, PlayerVisibleGameState } from '../../games/scopa/multiplayer/types';

/** The part of the server's round end this needs. */
export interface OnlineRoundEnd {
  cumulativeScores: Record<MultiplayerPlayerId, number>;
  capturedCards: Record<MultiplayerPlayerId, Card[]>;
  scopaCaptures: Record<MultiplayerPlayerId, Card[][]>;
  remainingTableCards: Card[];
}

export interface LastMove {
  player: PlayerId;
  card: Card;
  capturedCards: Card[];
}

/** Null if the state is not exactly one card short of the end. */
export function lastMoveOf(state: PlayerVisibleGameState, end: OnlineRoundEnd): LastMove | null {
  const { self, opponent, round } = state;
  if (self.hand.length + opponent.handCount !== 1) return null;
  const seen = new Set([...self.captured, ...opponent.captured, ...round.table].map((card) => card.id));
  const card = self.hand[0]
    ?? [...end.capturedCards.player1, ...end.capturedCards.player2].find((c) => !seen.has(c.id));
  if (!card) return null;
  const left = new Set(end.remainingTableCards.map((c) => c.id));
  return {
    player: self.hand.length > 0 ? 'human' : 'cpu',
    card,
    capturedCards: round.table.filter((c) => !left.has(c.id)),
  };
}

/** How far the 3D table has come with it; 'done' = the card and what it took are away. */
export type LastMoveStep = 'reveal' | 'moving' | 'capturing' | 'done';

export function nextStep(step: LastMoveStep | null, move: LastMove | null): LastMoveStep {
  if (!move) return 'done';
  if (step === null && move.player === 'cpu') return 'reveal';
  // The player's own card is on the table as soon as it is played, unless it takes something
  if (step === 'reveal' || (step === null && move.capturedCards.length > 0)) return 'moving';
  return step === 'moving' && move.capturedCards.length > 0 ? 'capturing' : 'done';
}

/** What to do now: begin with the first step, let the current one take its time, stay there, or forget it all. */
export function replayAction({ ended, active, busy, step }: {
  /** The round is over; false as soon as the next one begins. */
  ended: boolean;
  /** The 3D table is in view. */
  active: boolean;
  /** The move before it is still under way, or the table is still being laid. */
  busy: boolean;
  step: LastMoveStep | null;
}): 'forget' | 'stay' | 'begin' | 'run' {
  if (!ended) return 'forget';
  // Out of view it only pauses: on return the move must not be played again
  if (!active || busy || step === 'done') return 'stay';
  return step === null ? 'begin' : 'run';
}

/** The state as the server holds it after that move: everything lies on the piles. */
export function finishedState(
  state: PlayerVisibleGameState,
  playerId: MultiplayerPlayerId,
  end: OnlineRoundEnd,
): PlayerVisibleGameState {
  // Come back to after the round's end: it is that state, and `end`, worked out
  // from it, does not know which cards made a scopa
  if (state.status !== 'playing') return state;
  const pileOf = (id: MultiplayerPlayerId) => {
    const captured = end.capturedCards[id];
    return {
      captured,
      capturedCount: captured.length,
      scopaCount: end.scopaCaptures[id].length,
      coinsCount: captured.filter((card) => card.suit === 'coins').length,
      hasSetteBello: captured.some((card) => card.suit === 'coins' && card.value === 7),
    };
  };
  return {
    ...state,
    status: 'roundEnd',
    round: { ...state.round, table: [] },
    self: { hand: [], ...pileOf(playerId) },
    opponent: { handCount: 0, ...pileOf(playerId === 'player1' ? 'player2' : 'player1') },
    scores: end.cumulativeScores,
  };
}
