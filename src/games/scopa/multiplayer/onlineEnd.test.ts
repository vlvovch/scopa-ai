// The summary of an online round, for a player who comes back after its end.
import { describe, expect, it } from 'vitest';
import type { Card, CardValue, Suit } from '../types';
import type { PlayerVisibleGameState } from './types';
import { endOf } from './onlineEnd';

const card = (suit: Suit, value: CardValue): Card => ({ suit, value, id: `${suit}-${value}` });
const mine = [card('coins', 7), card('coins', 1), card('cups', 7), card('swords', 7), card('clubs', 7)];
const theirs = [card('cups', 1), card('swords', 1), card('clubs', 1)];

function stateWith(over: Partial<PlayerVisibleGameState>): PlayerVisibleGameState {
  return {
    status: 'roundEnd',
    round: { deckCount: 0, table: [], currentPlayer: 'player1', dealer: 'player1', lastCapture: 'player1' },
    self: { hand: [], capturedCount: mine.length, scopaCount: 2, coinsCount: 2, hasSetteBello: true, captured: mine },
    opponent: { handCount: 0, capturedCount: theirs.length, scopaCount: 1, coinsCount: 0, hasSetteBello: false, captured: theirs },
    scores: { player1: 1, player2: 6 },
    roundNumber: 1,
    targetScore: 11,
    pileViewEnabled: true,
    pileStatsEnabled: true,
    ...over,
  };
}

describe('coming back after the end', () => {
  it('has nothing to tell while the round goes on', () => {
    expect(endOf(stateWith({ status: 'playing' }), 'player1')).toEqual({ roundEnd: null, gameEnd: null });
  });

  it('scores the round from the state, in the seats of the server', () => {
    const { roundEnd, gameEnd } = endOf(stateWith({}), 'player2');
    expect(gameEnd).toBeNull();
    expect(roundEnd).toMatchObject({
      scores: {
        player1: { scopas: 1, total: 1 },
        player2: { cards: 1, coins: 1, setteBello: 1, prime: 1, scopas: 2, total: 6 },
      },
      cumulativeScores: { player1: 1, player2: 6 },
      capturedCards: { player1: theirs, player2: mine },
      lastCapture: 'player1',
      remainingTableCards: [],
    });
  });

  it('knows who won the match', () => {
    const { roundEnd, gameEnd } = endOf(stateWith({ status: 'gameEnd', scores: { player1: 11, player2: 8 } }), 'player1');
    expect(roundEnd).not.toBeNull();
    expect(gameEnd).toMatchObject({ winner: 'player1', finalScores: { player1: 11, player2: 8 } });
  });
});
