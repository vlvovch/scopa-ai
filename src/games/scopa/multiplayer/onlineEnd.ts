// The end of an online Scopa round, for a player who comes back after it: the
// server sends ROUND_END and GAME_END only once, and later just the state.

import type { Card, PlayerState } from '../types';
import { calculateRoundScore } from '../scoring';
import type { MultiplayerPlayerId, PlayerVisibleGameState, RoundScore } from './types';

export interface OnlineRoundEnd {
  scores: Record<MultiplayerPlayerId, RoundScore>;
  cumulativeScores: Record<MultiplayerPlayerId, number>;
  capturedCards: Record<MultiplayerPlayerId, Card[]>;
  /** Cards captured during each scopa (for highlighting in round summary) */
  scopaCaptures: Record<MultiplayerPlayerId, Card[][]>;
  lastCapture: MultiplayerPlayerId;
  /** Cards remaining on table that go to lastCapture player (for animation) */
  remainingTableCards: Card[];
}

export interface OnlineGameEnd {
  winner: MultiplayerPlayerId | 'tie';
  finalScores: Record<MultiplayerPlayerId, number>;
  roundScores: Record<MultiplayerPlayerId, RoundScore>;
  capturedCards: Record<MultiplayerPlayerId, Card[]>;
  /** This player had seen the match end before (a reload): not to be counted again. */
  seenBefore?: boolean;
}

/**
 * What ROUND_END and GAME_END said, read from the state alone. Only which
 * cards made a scopa is not in it: the summary counts the scopas but cannot
 * highlight their cards.
 */
export function endOf(
  state: PlayerVisibleGameState,
  myId: MultiplayerPlayerId
): { roundEnd: OnlineRoundEnd | null; gameEnd: OnlineGameEnd | null } {
  if (state.status !== 'roundEnd' && state.status !== 'gameEnd') return { roundEnd: null, gameEnd: null };
  const seats = <T>(mine: T, theirs: T): Record<MultiplayerPlayerId, T> =>
    myId === 'player1' ? { player1: mine, player2: theirs } : { player1: theirs, player2: mine };
  const { self, opponent, scores } = state;
  const player = (side: { captured: Card[]; scopaCount: number }): PlayerState => ({
    hand: [],
    captured: side.captured,
    scopaCount: side.scopaCount,
    scopaCaptures: [],
  });
  const result = calculateRoundScore({ players: { human: player(self), cpu: player(opponent) } });
  const roundScores = seats(result.human, result.cpu);
  const capturedCards = seats(self.captured, opponent.captured);
  const winner = scores.player1 === scores.player2 ? 'tie' : scores.player1 > scores.player2 ? 'player1' : 'player2';
  return {
    roundEnd: {
      scores: roundScores,
      cumulativeScores: scores,
      capturedCards,
      scopaCaptures: seats([], []),
      lastCapture: state.round.lastCapture ?? myId,
      // The leftovers are in the piles by now
      remainingTableCards: [],
    },
    gameEnd: state.status === 'gameEnd' ? { winner, finalScores: scores, roundScores, capturedCards } : null,
  };
}
