// Which positions of a round get odds, and when a card played already has them.
import { describe, expect, it } from 'vitest';
import { createDeck } from '../deck';
import type { Card, GameState, PlayerId } from '../types';
import { oddsView, playedFrom } from './useRoundOdds';

const card = (id: string): Card => createDeck().find((c) => c.id === id)!;
const HAND = [card('cups-1'), card('swords-7'), card('clubs-9')];

function game(currentPlayer: PlayerId, leadCard: Card | null = null, hand = HAND): GameState {
  return {
    status: 'playing',
    round: {
      deck: createDeck().slice(0, 34),
      trump: card('coins-2'),
      trumpSuit: 'coins',
      trick: { leadCard, leader: leadCard && currentPlayer === 'human' ? 'cpu' : 'human' },
      currentPlayer,
      dealer: 'cpu',
    },
    players: {
      human: { hand, captured: [] },
      cpu: { hand: [card('coins-1'), card('coins-3'), card('coins-4')], captured: [] },
    },
    scores: { human: 0, cpu: 0 },
    roundNumber: 1,
    targetScore: 1,
    roundHistory: [],
  };
}

describe('oddsView', () => {
  it('has odds for our turn and for the opponent’s', () => {
    expect(oddsView(game('human'), null)).toMatchObject({ hand: HAND, deckCount: 34, opponentToMove: false });
    expect(oddsView(game('cpu'), null)).toMatchObject({ hand: HAND, leadCard: null, opponentToMove: true });
  });

  it('never holds what the opponent has in hand', () => {
    expect(JSON.stringify(oddsView(game('cpu'), null))).not.toContain('coins-1');
  });

  it('leaves out a card of ours whose odds are known', () => {
    const played = card('cups-8');
    expect(oddsView(game('cpu', played), 'cups-8')).toBeNull();
    // Played before there were any
    expect(oddsView(game('cpu', played), null)).toMatchObject({ leadCard: played, opponentToMove: true });
    // The next trick is another matter
    expect(oddsView(game('cpu'), 'cups-8')).not.toBeNull();
    expect(oddsView(game('human', card('coins-4')), 'cups-8')).not.toBeNull();
  });

  it('has nothing to say without cards', () => {
    expect(oddsView(game('cpu', card('cups-8'), []), null)).toBeNull();
  });
});

describe('playedFrom', () => {
  it('finds the card that was played, and nothing in a draw or a deal', () => {
    expect(playedFrom(HAND, [HAND[0], HAND[2]])).toBe(HAND[1]);
    expect(playedFrom([HAND[0], HAND[2]], HAND)).toBeNull();
    expect(playedFrom(HAND, [...HAND])).toBeNull();
    expect(playedFrom(HAND, [])).toBeNull();
  });
});
