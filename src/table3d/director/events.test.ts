import { describe, expect, it } from 'vitest';
import { POINT_VALUES } from '../../games/briscola/constants';
import { createInitialState, gameReducer } from '../../games/scopa/reducer';
import { getValidMoves } from '../../games/scopa/rules';
import type { GameState } from '../../games/scopa/types';
import { scopaSnapshot } from '../adapters/scopa';
import type { Card, CardValue, TableCard, TableEvent, TableSnapshot } from '../contract';
import { TRICK_POINTS, captureValue, diffSnapshots } from './events';

const card = (id: string): Card => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Card['suit'], value: Number(value) as CardValue };
};
const cards = (...ids: string[]) => ids.map(card);
const noPile = { cards: [], scopaCards: [] };

const base: TableSnapshot = {
  game: 'scopa', roundKey: 'a-1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'human',
  deckCount: 30, trump: null,
  hands: { human: cards('swords-3', 'swords-9'), cpu: cards('cups-7', 'cups-1') },
  handFaceUp: { human: true, cpu: false }, table: cards('cups-3', 'coins-7'), trick: null,
  piles: { human: noPile, cpu: noPile }, play: null,
  selection: { handCardId: null, targetIds: [], chosenIds: [] },
  canAct: true, thinking: null, scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};
const snap = (patch: Partial<TableSnapshot>): TableSnapshot => ({ ...base, ...patch });
const types = (events: TableEvent[]) => events.map((e) => ('seat' in e ? `${e.type}:${e.seat}` : e.type));
/** All events of a sequence of snapshots, the first one included. */
const story = (...steps: TableSnapshot[]) =>
  steps.flatMap((step, i) => diffSnapshots(i ? steps[i - 1] : null, step));

describe('diffSnapshots', () => {
  it('says nothing when a page reload lands in the middle of a round', () => {
    expect(diffSnapshots(null, base)).toEqual([]);
    expect(diffSnapshots(base, { ...base })).toEqual([]);
  });

  it('starts a round with the deal, and reports the hands when they have arrived', () => {
    const empty = { human: [], cpu: [] };
    const steps = [
      snap({ phase: 'dealing', dealStage: 'table', hands: empty, turn: null }),
      snap({ phase: 'dealing', dealStage: 'pause', hands: empty, turn: null }),
      snap({ phase: 'dealing', dealStage: 'hands', turn: null }),
      base,
    ];
    expect(types(story(...steps))).toEqual(['roundStart', 'handsDealt', 'turn:human']);
    expect(types(diffSnapshots(base, { ...steps[0], roundKey: 'a-2' }))).toEqual(['roundStart']);
    // Instant speed: the whole deal in one step
    expect(types(diffSnapshots(base, snap({ roundKey: 'a-2' })))).toEqual(['roundStart', 'handsDealt', 'turn:human']);
  });

  it('reports a bot’s capture once, over all steps of its turn', () => {
    const play = { seat: 'cpu' as const, card: card('cups-7'), captured: cards('coins-7') };
    const cpuTurn = snap({ turn: 'cpu', canAct: false, thinking: 'cpu' });
    const applied = { hands: { ...base.hands, cpu: cards('cups-1') }, table: cards('cups-3'), piles: { human: noPile, cpu: { cards: cards('cups-7', 'coins-7'), scopaCards: [] } } };
    const events = story(
      cpuTurn,
      { ...cpuTurn, thinking: null, play: { ...play, phase: 'reveal' } },
      { ...cpuTurn, thinking: null, play: { ...play, phase: 'moving' } },
      { ...cpuTurn, ...applied, turn: null, thinking: null, play: { ...play, phase: 'capturing' } },
      snap(applied),
    );
    expect(types(events)).toEqual(['thinking:cpu', 'cardPlayed:cpu', 'capture:cpu', 'setteBello:cpu', 'turn:human']);
    expect(events.find((e) => e.type === 'capture')).toMatchObject({ cards: cards('cups-7', 'coins-7') });
    // The same turn with every step skipped
    expect(types(diffSnapshots(cpuTurn, snap(applied)))).toEqual(['cardPlayed:cpu', 'capture:cpu', 'setteBello:cpu', 'thinking:cpu', 'turn:human']);
  });

  it('reports a card laid down, also one from a hidden hand', () => {
    const laid = snap({ hands: { ...base.hands, human: cards('swords-3') }, table: cards('cups-3', 'coins-7', 'swords-9'), turn: 'cpu' });
    expect(types(diffSnapshots(base, laid))).toEqual(['cardPlayed:human', 'turn:cpu']);

    const hidden = (n: number): TableCard[] => Array.from({ length: n }, (_, i) => ({ ...card('coins-1'), id: `opponent-${i}`, hidden: true }));
    const theirs = snap({ hands: { ...base.hands, cpu: hidden(2) }, turn: 'cpu' });
    const after = snap({ hands: { ...base.hands, cpu: hidden(1) }, table: cards('cups-3', 'coins-7', 'clubs-5') });
    expect(types(diffSnapshots(theirs, after))).toEqual(['cardPlayed:cpu', 'turn:human']);
  });

  it('reports a scopa with its capture', () => {
    const before = snap({ table: cards('cups-3') });
    const after = snap({ table: [], hands: { ...base.hands, human: cards('swords-9') }, turn: 'cpu', piles: { cpu: noPile, human: { cards: cards('swords-3', 'cups-3'), scopaCards: cards('swords-3') } } });
    expect(types(diffSnapshots(before, after))).toEqual(['cardPlayed:human', 'capture:human', 'scopa:human', 'turn:cpu']);
    expect(types(diffSnapshots(after, { ...after }))).toEqual([]);
  });

  it('does not take the leftovers for a capture, but notices the sette bello among them', () => {
    const last = snap({ hands: { human: [], cpu: [] }, turn: null });
    const over = { ...last, phase: 'roundEnd' as const, table: [], piles: { human: noPile, cpu: { cards: base.table, scopaCards: [] } }, roundResult: { winner: 'cpu' as const, matchWinner: null } };
    expect(types(diffSnapshots(last, over))).toEqual(['setteBello:cpu', 'roundEnd']);
  });

  it('ends a round or the match, once', () => {
    const over = snap({ phase: 'roundEnd', turn: null, roundResult: { winner: null, matchWinner: null } });
    expect(diffSnapshots(base, over)).toEqual([{ type: 'roundEnd', winner: null }]);
    expect(diffSnapshots(over, { ...over })).toEqual([]);
    const match = { ...over, roundResult: { winner: 'human' as const, matchWinner: 'cpu' as const } };
    expect(diffSnapshots(base, match)).toEqual([{ type: 'matchEnd', winner: 'cpu' }]);
  });

  it('follows a trick in Briscola', () => {
    const lead = { seat: 'human' as const, card: card('coins-1') };
    const follow = { seat: 'cpu' as const, card: card('cups-3') };
    const start = snap({ game: 'briscola', table: [], hands: { human: cards('coins-1', 'coins-2'), cpu: cards('cups-3', 'cups-4') }, trick: { lead: null, follow: null, winner: null } });
    const led = { ...start, hands: { ...start.hands, human: cards('coins-2') }, table: [lead.card], trick: { lead, follow: null, winner: null }, turn: 'cpu' as const };
    const decided = { ...led, hands: { human: cards('coins-2'), cpu: cards('cups-4') }, table: [lead.card, follow.card], trick: { lead, follow, winner: 'cpu' as const }, turn: null };
    const swept = { ...decided, table: [], trick: { lead: null, follow: null, winner: null }, piles: { human: noPile, cpu: { cards: [lead.card, follow.card], scopaCards: [] } } };
    const drawn = { ...swept, hands: { human: cards('coins-2', 'clubs-1'), cpu: cards('cups-4', 'clubs-2') }, turn: 'cpu' as const };
    const events = story(start, led, decided, swept, drawn);
    expect(types(events)).toEqual(['cardPlayed:human', 'turn:cpu', 'cardPlayed:cpu', 'trickWon:cpu', 'turn:cpu']);
    expect(events.find((e) => e.type === 'trickWon')).toMatchObject({ points: 21 });
    // A step skipped: the trick is seen only in the pile
    expect(types(diffSnapshots(led, drawn))).toContain('trickWon:cpu');
  });

  it('scores tricks as the game does', () => {
    for (const [value, points] of Object.entries(POINT_VALUES)) expect(TRICK_POINTS[Number(value)] ?? 0).toBe(points);
  });

  it('tells good captures from small ones', () => {
    expect(captureValue(cards('cups-3', 'swords-3'))).toBeLessThan(1);
    expect(captureValue(cards('cups-7', 'coins-7'))).toBeGreaterThanOrEqual(1);
    expect(captureValue(cards('cups-10', 'clubs-5', 'swords-3', 'coins-2', 'cups-1'))).toBeGreaterThanOrEqual(1);
  });
});

describe('diffSnapshots over whole games of Scopa', () => {
  // A small deterministic generator, so that a failure can be repeated
  const random = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const view = (state: GameState) => scopaSnapshot({
    state, matchKey: 'test', dealing: null, dealHeld: false, moving: null, blocked: false,
    selection: { card: null, targetIds: [], chosen: [] }, watching: null, botsRunning: true, leftoversLying: false,
  });

  it.each([1, 2, 3, 4, 5])('counts plays, captures, scopas and ends exactly (seed %i)', (seed) => {
    const next = random(seed);
    let state = gameReducer(createInitialState(11), { type: 'START_GAME', payload: { targetScore: 11 } });
    let before = view(state);
    const seen: TableEvent[] = [];
    const expected = { plays: 0, captures: 0, rounds: 0 };
    let scopas = 0;
    const step = () => {
      const after = view(state);
      seen.push(...diffSnapshots(before, after));
      before = after;
    };
    while (state.status === 'playing') {
      const { currentPlayer, table } = state.round;
      const moves = state.players[currentPlayer].hand.flatMap((c) => getValidMoves(c, table, currentPlayer));
      const move = moves[Math.floor(next() * moves.length)];
      expected.plays += 1;
      if (move.capturedCards.length) expected.captures += 1;
      state = gameReducer(state, { type: 'PLAY_CARD', payload: { move } });
      step();
      if (state.status !== 'roundEnd') continue;
      scopas += state.players.human.scopaCount + state.players.cpu.scopaCount;
      expected.rounds += 1;
      state = gameReducer(state, { type: 'END_ROUND' });
      step();
      state = gameReducer(state, { type: state.isGameOver ? 'SHOW_GAME_END' : 'NEXT_ROUND' });
      step();
    }
    const count = (type: TableEvent['type']) => seen.filter((e) => e.type === type).length;
    expect(count('cardPlayed')).toBe(expected.plays);
    expect(count('capture')).toBe(expected.captures);
    expect(count('scopa')).toBe(scopas);
    expect(count('setteBello')).toBe(expected.rounds);
    expect(count('roundEnd')).toBe(expected.rounds - 1);
    expect(count('matchEnd')).toBe(1);
  });
});
