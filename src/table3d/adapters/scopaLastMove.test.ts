import { describe, expect, it } from 'vitest';
import type { PlayerVisibleGameState } from '../../games/scopa/multiplayer/types';
import type { Card, CardValue, Suit } from '../../games/scopa/types';
import {
  finishedState, lastMoveOf, nextStep, replayAction, type LastMove, type LastMoveStep, type OnlineRoundEnd,
} from './scopaLastMove';

const card = (id: string): Card => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const cards = (...ids: string[]) => ids.map(card);

const side = (...ids: string[]) => ({
  captured: cards(...ids), capturedCount: ids.length, scopaCount: 0, coinsCount: 0, hasSetteBello: false,
});

// The viewer is player2; a shortened deck, which the functions do not mind
const state = (hand: string[], handCount: number): PlayerVisibleGameState => ({
  status: 'playing',
  round: { deckCount: 0, table: cards('cups-3', 'clubs-4', 'swords-10'), currentPlayer: 'player2', dealer: 'player1', lastCapture: 'player1' },
  self: { hand: cards(...hand), ...side('cups-1', 'clubs-1') },
  opponent: { handCount, ...side('cups-2', 'clubs-2') },
  scores: { player1: 4, player2: 6 }, roundNumber: 2, targetScore: 11, pileViewEnabled: false, pileStatsEnabled: true,
});

const end = (player1: string[], player2: string[], remaining: string[]): OnlineRoundEnd => ({
  cumulativeScores: { player1: 6, player2: 8 },
  capturedCards: { player1: cards(...player1), player2: cards(...player2) },
  scopaCaptures: { player1: [cards('cups-2', 'clubs-2')], player2: [] },
  remainingTableCards: cards(...remaining),
});

describe('lastMoveOf', () => {
  it('finds the other player’s last card in the final piles, and what it took', () => {
    const taken = end(['cups-2', 'clubs-2', 'coins-7', 'cups-3', 'clubs-4', 'swords-10'], ['cups-1', 'clubs-1'], ['swords-10']);
    expect(lastMoveOf(state([], 1), taken)).toEqual({
      player: 'cpu', card: card('coins-7'), capturedCards: cards('cups-3', 'clubs-4'),
    });
  });

  it('knows a card that was only laid down', () => {
    const all = ['cups-2', 'clubs-2', 'cups-3', 'clubs-4', 'swords-10', 'swords-6'];
    const laid = end(all, ['cups-1', 'clubs-1'], ['cups-3', 'clubs-4', 'swords-10', 'swords-6']);
    expect(lastMoveOf(state(['swords-6'], 0), laid)).toEqual({ player: 'human', card: card('swords-6'), capturedCards: [] });
  });

  it('gives up when more than one card is missing', () => {
    expect(lastMoveOf(state(['swords-6'], 1), end([], [], []))).toBeNull();
  });
});

describe('the steps of the last move', () => {
  const taking: LastMove = { player: 'cpu', card: card('coins-7'), capturedCards: cards('cups-7') };
  const stepsOf = (move: LastMove | null) => {
    const steps: LastMoveStep[] = [nextStep(null, move)];
    while (steps[steps.length - 1] !== 'done') steps.push(nextStep(steps[steps.length - 1], move));
    return steps;
  };

  it('shows the other player’s card first, and takes nothing that was not taken', () => {
    expect(stepsOf(taking)).toEqual(['reveal', 'moving', 'capturing', 'done']);
    expect(stepsOf({ ...taking, capturedCards: [] })).toEqual(['reveal', 'moving', 'done']);
    expect(stepsOf({ ...taking, player: 'human' })).toEqual(['moving', 'capturing', 'done']);
    expect(stepsOf(null)).toEqual(['done']);
  });

  it('plays the move once, however often the view is changed', () => {
    const after = { ended: true, active: true, busy: false };
    expect(replayAction({ ...after, busy: true, step: null })).toBe('stay');
    expect(replayAction({ ...after, step: null })).toBe('begin');
    expect(replayAction({ ...after, step: 'moving' })).toBe('run');
    for (const step of ['moving', 'done'] as const) expect(replayAction({ ...after, active: false, step })).toBe('stay');
    expect(replayAction({ ...after, step: 'moving' })).toBe('run');
    expect(replayAction({ ...after, step: 'done' })).toBe('stay');
    expect(replayAction({ ...after, ended: false, step: 'done' })).toBe('forget');
  });
});

describe('finishedState', () => {
  it('leaves the state of a round alone that was over when the player came back', () => {
    const over: PlayerVisibleGameState = { ...state([], 0), status: 'roundEnd' };
    over.self = { ...over.self, scopaCount: 2 };
    // What is worked out from such a state does not know the cards of the scopas
    expect(finishedState(over, 'player2', end(['cups-2'], ['cups-1'], []))).toBe(over);
  });

  it('puts every card on the pile of its owner', () => {
    const done = finishedState(state([], 1), 'player2', end(['cups-2', 'clubs-2', 'coins-7', 'cups-3'], ['cups-1', 'clubs-1'], []));
    expect(done).toMatchObject({
      status: 'roundEnd',
      round: { table: [] },
      self: { hand: [], capturedCount: 2, scopaCount: 0 },
      opponent: { handCount: 0, capturedCount: 4, scopaCount: 1, coinsCount: 1, hasSetteBello: true },
      scores: { player1: 6, player2: 8 },
    });
  });
});
