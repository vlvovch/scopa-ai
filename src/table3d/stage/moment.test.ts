import { expect, it } from 'vitest';
import type { TableSnapshot } from '../contract';
import { momentOf } from './moment';

const mine: TableSnapshot = {
  game: 'scopa', roundKey: 'r1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'human', thinking: null, canAct: true,
  deckCount: 30, trump: null, hands: { human: [], cpu: [] }, handFaceUp: { human: true, cpu: false }, table: [], trick: null,
  piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: [], scopaCards: [] } }, play: null,
  selection: { handCardId: null, chosenIds: [], targetIds: [] }, scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};

it('is still at the table while the player thinks, and no card is on its way', () => {
  expect(momentOf(mine, true, false)).toBe('still');
  expect(momentOf(mine, false, false)).toBe('busy');
  expect(momentOf(mine, true, true)).toBe('festive');
  expect(momentOf(null, true, false)).toBe('busy');
});

it('is not still any more when they have picked a card, nor while the opponent thinks', () => {
  expect(momentOf({ ...mine, selection: { ...mine.selection, handCardId: 'coins-7' } }, true, false)).toBe('busy');
  expect(momentOf({ ...mine, canAct: false }, true, false)).toBe('busy');
  // A bot takes a second at most
  expect(momentOf({ ...mine, canAct: false, turn: 'cpu', thinking: 'cpu' }, true, false)).toBe('busy');
});

it('has its still moments in watch mode too', () => {
  expect(momentOf({ ...mine, canAct: false, thinking: 'human' }, true, false)).toBe('still');
});
