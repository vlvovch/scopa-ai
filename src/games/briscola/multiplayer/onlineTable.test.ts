// What an online Briscola table shows: moves one after another, the last card
// of a round even when the server does not send it, and the end of a round for
// a player who comes back after it.
import { describe, expect, it } from 'vitest';
import type { Card, CardValue, Suit } from '../types';
import type { MultiplayerPlayerId, PlayerVisibleGameState } from './types';
import { endOf, laidTable, moveCameIn, moveDropped, moveShown, roundEnded } from './onlineTable';

const card = (suit: Suit, value: CardValue): Card => ({ suit, value, id: `${suit}-${value}` });

const [mine, theirs] = [card('cups', 1), card('swords', 3)]; // 11 and 10 points
const [lead, follow] = [card('clubs', 10), card('clubs', 3)]; // 4 and 10 points

/** Seen by player1; the trumps are coins. */
function stateWith(over: Partial<PlayerVisibleGameState> & { trick?: { leadCard: Card | null; leader: MultiplayerPlayerId } } = {}): PlayerVisibleGameState {
  const { trick = { leadCard: null, leader: 'player1' }, ...rest } = over;
  const trump = card('coins', 4);
  return {
    status: 'playing',
    round: { deckCount: 0, trump, trumpSuit: 'coins', trick, currentPlayer: 'player2', dealer: 'player2' },
    self: { hand: [], capturedCount: 1, points: 11, captured: [mine] },
    opponent: { handCount: 1, capturedCount: 1, points: 10, captured: [theirs] },
    scores: { player1: 0, player2: 0 },
    roundNumber: 1,
    targetScore: 2,
    pileViewEnabled: true,
    pileStatsEnabled: true,
    ...rest,
  };
}
const move = (player: MultiplayerPlayerId, cardPlayed: Card) => ({ player, cardPlayed });

describe('moves of an online match', () => {
  it('keeps a quick lead waiting until the trick before it has been shown', () => {
    const [before, afterTrick, afterLead] = [stateWith(), stateWith({ roundNumber: 2 }), stateWith({ roundNumber: 3 })];
    let table = moveCameIn(laidTable(before), move('player2', follow), afterTrick);
    const shown = table.moves[0];
    table = moveCameIn(table, move('player2', lead), afterLead);
    expect(table.state).toBe(before);
    expect(table.moves[0]).toBe(shown);

    table = moveShown(table);
    expect(table.state).toBe(afterTrick);
    expect(table.moves.map((m) => m.move.cardPlayed)).toEqual([lead]);
    table = moveShown(table);
    expect(table).toEqual({ state: afterLead, moves: [] });
    expect(moveShown(table)).toBe(table);
  });

  it('drops only the move in view', () => {
    const table = moveCameIn(moveCameIn(laidTable(stateWith()), move('player1', lead), stateWith()), move('player2', follow), stateWith());
    expect(moveDropped(table).moves.map((m) => m.move.cardPlayed)).toEqual([follow]);
    expect(moveDropped(laidTable(null)).moves).toEqual([]);
  });
});

describe('the last card of a round', () => {
  const cumulativeScores = { player1: 0, player2: 1 };

  it.each([
    ['the player who followed', 'player2' as const, { player1: [mine], player2: [theirs, lead, follow] }],
    ['the player who led', 'player1' as const, { player1: [mine, lead, follow], player2: [theirs] }],
  ])('is found in the pile of %s', (_, winner, capturedCards) => {
    const before = stateWith({ trick: { leadCard: lead, leader: 'player1' } });
    const table = roundEnded(laidTable(before), 'player1', { capturedCards, cumulativeScores });
    expect(table.state).toBe(before);
    expect(table.moves).toHaveLength(1);
    expect(table.moves[0]).toMatchObject({ byPlayer: 'player2', move: move('player2', follow) });
    const finished = table.moves[0].pendingState;
    expect(finished).toMatchObject({
      status: 'roundEnd',
      scores: cumulativeScores,
      round: { deckCount: 0, currentPlayer: winner, trick: { leadCard: null, leader: winner } },
      self: { hand: [], captured: capturedCards.player1, capturedCount: capturedCards.player1.length },
      opponent: { handCount: 0, captured: capturedCards.player2, capturedCount: capturedCards.player2.length },
    });
    expect([finished.self.points, finished.opponent.points]).toEqual(winner === 'player2' ? [11, 24] : [25, 10]);
  });

  it('follows the last lead when that is still waiting to be shown', () => {
    const led = stateWith({ trick: { leadCard: lead, leader: 'player2' } });
    const table = moveCameIn(laidTable(stateWith()), move('player2', lead), led);
    const ended = roundEnded(table, 'player1', { capturedCards: { player1: [mine, lead, follow], player2: [theirs] }, cumulativeScores });
    expect(ended.moves.map((m) => m.move)).toEqual([move('player2', lead), move('player1', follow)]);
  });

  it('is not played twice when the server has sent it', () => {
    const table = moveCameIn(laidTable(stateWith()), move('player2', follow), stateWith({ status: 'gameEnd' }));
    expect(roundEnded(table, 'player1', { capturedCards: { player1: [mine], player2: [theirs, lead, follow] }, cumulativeScores })).toBe(table);
  });

  it('is skipped when the trick is not known', () => {
    const table = roundEnded(laidTable(stateWith()), 'player1', { capturedCards: { player1: [mine], player2: [theirs, lead, follow] }, cumulativeScores });
    expect(table.moves).toEqual([]);
    expect(table.state?.status).toBe('roundEnd');
  });
});

describe('coming back after the end', () => {
  it('has nothing to tell while the round goes on', () => {
    expect(endOf(stateWith(), 'player1')).toEqual({ roundEnd: null, gameEnd: null });
  });

  it('reads the round from the state, in the seats of the server', () => {
    const { roundEnd, gameEnd } = endOf(stateWith({ status: 'roundEnd', scores: { player1: 0, player2: 1 } }), 'player2');
    expect(gameEnd).toBeNull();
    expect(roundEnd).toMatchObject({
      scores: { player1: { points: 10, outcome: 'loss' }, player2: { points: 11, outcome: 'win' } },
      cumulativeScores: { player1: 0, player2: 1 },
      capturedCards: { player1: [theirs], player2: [mine] },
    });
  });

  it('knows who won the match', () => {
    const { gameEnd } = endOf(stateWith({ status: 'gameEnd', scores: { player1: 2, player2: 1 } }), 'player2');
    expect(gameEnd).toMatchObject({ winner: 'player1', finalScores: { player1: 2, player2: 1 } });
  });
});
