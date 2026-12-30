// The table of an online Briscola match: the state in view, and the moves that
// have come in since and wait to be shown, oldest first. A trick stays on the
// table for a moment, so the next lead may arrive before it has been cleared
// away; it waits its turn here instead of taking the place of the trick.

import type { Card } from '../types';
import { calculateRoundScore, sumPoints } from '../scoring';
import type { MultiplayerMove, MultiplayerPlayerId, PlayerVisibleGameState, RoundScore } from './types';

export interface OnlineMove {
  move: MultiplayerMove;
  byPlayer: MultiplayerPlayerId;
  /** The state to go on with once the move has been shown. */
  pendingState: PlayerVisibleGameState;
}

export interface OnlineTable {
  state: PlayerVisibleGameState | null;
  moves: OnlineMove[];
}

export interface OnlineRoundEnd {
  scores: Record<MultiplayerPlayerId, RoundScore>;
  cumulativeScores: Record<MultiplayerPlayerId, number>;
  capturedCards: Record<MultiplayerPlayerId, Card[]>;
}

export interface OnlineGameEnd {
  winner: MultiplayerPlayerId | 'tie';
  finalScores: Record<MultiplayerPlayerId, number>;
  roundScores: Record<MultiplayerPlayerId, RoundScore>;
  capturedCards: Record<MultiplayerPlayerId, Card[]>;
  /** This player had seen the match end before (a reload): not to be counted again. */
  seenBefore?: boolean;
}

const otherPlayer = (player: MultiplayerPlayerId): MultiplayerPlayerId =>
  player === 'player1' ? 'player2' : 'player1';

/** The server sent the whole state anew: whatever was still to be shown is in it. */
export const laidTable = (state: PlayerVisibleGameState | null): OnlineTable => ({ state, moves: [] });

export function moveCameIn(
  table: OnlineTable,
  move: MultiplayerMove,
  pendingState: PlayerVisibleGameState
): OnlineTable {
  return { ...table, moves: [...table.moves, { move, byPlayer: move.player, pendingState }] };
}

/** The oldest move has been shown: go on with its state. */
export function moveShown(table: OnlineTable): OnlineTable {
  const [shown, ...waiting] = table.moves;
  return shown ? { state: shown.pendingState, moves: waiting } : table;
}

/** The oldest move is not to be shown any more. */
export function moveDropped(table: OnlineTable): OnlineTable {
  return table.moves.length > 0 ? { ...table, moves: table.moves.slice(1) } : table;
}

/**
 * The round is over. Servers up to December 2026 do not send the last card as
 * a move, only the captured piles: the card is found there, and played like
 * any other, on to the finished state.
 */
export function roundEnded(
  table: OnlineTable,
  myId: MultiplayerPlayerId,
  { capturedCards, cumulativeScores }: Pick<OnlineRoundEnd, 'capturedCards' | 'cumulativeScores'>
): OnlineTable {
  const newest = table.moves.length > 0 ? table.moves[table.moves.length - 1].pendingState : table.state;
  // The server did send the last card: its state has ended already
  if (!newest?.round || newest.status !== 'playing') return table;

  const { leadCard, leader } = newest.round.trick;
  const has = (cards: Card[], card: Card | null) => cards.some((c) => c.id === card?.id);
  const winner: MultiplayerPlayerId = has(capturedCards.player1, leadCard) ? 'player1' : 'player2';
  const follow = capturedCards[winner].find(
    (c) => c.id !== leadCard?.id && !has(newest.self.captured, c) && !has(newest.opponent.captured, c)
  );

  const pile = (player: MultiplayerPlayerId) => ({
    captured: capturedCards[player],
    capturedCount: capturedCards[player].length,
    points: sumPoints(capturedCards[player]),
  });
  const finished: PlayerVisibleGameState = {
    ...newest,
    status: 'roundEnd',
    round: { ...newest.round, deckCount: 0, trick: { leadCard: null, leader: winner }, currentPlayer: winner },
    self: { ...pile(myId), hand: [] },
    opponent: { ...pile(otherPlayer(myId)), handCount: 0 },
    scores: cumulativeScores,
  };
  // Without a trick to finish (a move was missed), straight to the end
  if (!leadCard || !follow) return laidTable(finished);
  return moveCameIn(table, { player: otherPlayer(leader), cardPlayed: follow }, finished);
}

/**
 * What ROUND_END and GAME_END said, for a player who comes back after them:
 * the server sends only the state then, and everything is in it.
 */
export function endOf(
  state: PlayerVisibleGameState,
  myId: MultiplayerPlayerId
): { roundEnd: OnlineRoundEnd | null; gameEnd: OnlineGameEnd | null } {
  if (state.status !== 'roundEnd' && state.status !== 'gameEnd') return { roundEnd: null, gameEnd: null };
  const seats = <T>(mine: T, theirs: T): Record<MultiplayerPlayerId, T> =>
    myId === 'player1' ? { player1: mine, player2: theirs } : { player1: theirs, player2: mine };
  const { self, opponent, scores } = state;
  const capturedCards = seats(self.captured, opponent.captured);
  const roundScores = seats(
    calculateRoundScore(self.captured, opponent.captured),
    calculateRoundScore(opponent.captured, self.captured)
  );
  const winner = scores.player1 === scores.player2 ? 'tie' : scores.player1 > scores.player2 ? 'player1' : 'player2';
  return {
    roundEnd: { scores: roundScores, cumulativeScores: scores, capturedCards },
    gameEnd: state.status === 'gameEnd' ? { winner, finalScores: scores, roundScores, capturedCards } : null,
  };
}
