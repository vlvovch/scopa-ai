import { describe, expect, it } from 'vitest';
import type { Card, GameState } from '../../games/scopa/types';
import type { PlayerVisibleGameState, RoundScore } from '../../games/scopa/multiplayer/types';
import { createInitialState, gameReducer } from '../../games/scopa/reducer';
import { isLastMove } from '../director/events';
import { matchOf } from '../ui/useMatchKey';
import { pileFacts, scopaMultiplayerSnapshot, scopaSnapshot, type ScopaMultiplayerInput, type ScopaTableInput } from './scopa';
import { personaFor } from './persona';

const card = (id: string): Card => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Card['suit'], value: Number(value) as Card['value'] };
};
const cards = (...ids: string[]) => ids.map(card);
const ids = (list: Array<{ id: string }>) => list.map((c) => c.id);

const nothing = {
  matchKey: 1, dealing: null, dealHeld: false, moving: null, blocked: false,
  selection: { card: null, targetIds: [], chosen: [] },
} satisfies Partial<ScopaTableInput>;

/** A game in its first round, with the cards laid out by hand. */
function game(patch: {
  human?: Card[]; cpu?: Card[]; table?: Card[]; deck?: Card[]; turn?: 'human' | 'cpu';
  humanPile?: Card[]; cpuPile?: Card[]; status?: GameState['status']; lastCapture?: 'human' | 'cpu';
}): GameState {
  const base = createInitialState(11);
  return {
    ...base,
    status: patch.status ?? 'playing',
    round: {
      ...base.round,
      deck: patch.deck ?? cards('clubs-1', 'clubs-2', 'clubs-3', 'clubs-4', 'clubs-5', 'clubs-6'),
      table: patch.table ?? cards('cups-3', 'coins-7'),
      currentPlayer: patch.turn ?? 'human',
      lastCapture: patch.lastCapture ?? null,
    },
    players: {
      human: { ...base.players.human, hand: patch.human ?? cards('swords-3', 'swords-9'), captured: patch.humanPile ?? [] },
      cpu: { ...base.players.cpu, hand: patch.cpu ?? cards('cups-7', 'cups-1'), captured: patch.cpuPile ?? [] },
    },
  };
}

const view = (state: GameState, patch: Partial<ScopaTableInput> = {}) =>
  scopaSnapshot({ ...nothing, state, watching: null, botsRunning: true, leftoversLying: false, ...patch });

describe('scopaSnapshot', () => {
  it('shows a player on turn their own cards only, and lets them act', () => {
    const s = view(game({}));
    expect(s).toMatchObject({
      game: 'scopa', phase: 'playing', turn: 'human', canAct: true, thinking: null, deckCount: 6,
      handFaceUp: { human: true, cpu: false }, trump: null, roundResult: null,
    });
    expect(ids(s.hands.human)).toEqual(['swords-3', 'swords-9']);
    expect(ids(s.table)).toEqual(['cups-3', 'coins-7']);
  });

  it('passes the selection on', () => {
    const s = view(game({}), { selection: { card: card('swords-3'), targetIds: ['cups-3'], chosen: cards('cups-3') } });
    expect(s.selection).toEqual({ handCardId: 'swords-3', targetIds: ['cups-3'], chosenIds: ['cups-3'] });
  });

  it('keeps undealt cards in the deck while the table is dealt', () => {
    const state = gameReducer(createInitialState(11), { type: 'START_GAME', payload: { targetScore: 11 } });
    for (const dealing of ['table', 'pause'] as const) {
      const s = view(state, { dealing, blocked: true });
      expect(s).toMatchObject({ phase: 'dealing', dealStage: dealing, deckCount: 36, turn: null, canAct: false, thinking: null });
      expect(s.table).toHaveLength(4);
      expect(s.hands.human).toHaveLength(0);
    }
    const hands = view(state, { dealing: 'hands', blocked: true });
    expect(hands).toMatchObject({ phase: 'dealing', dealStage: 'hands', deckCount: 30 });
    expect(hands.hands.cpu).toHaveLength(3);
  });

  it('holds new hands back until the last capture is done', () => {
    const s = view(game({}), { dealing: 'hands', dealHeld: true, blocked: true });
    expect(s).toMatchObject({ phase: 'playing', dealStage: null, turn: null, deckCount: 6 + 4, canAct: false });
    expect(s.hands).toEqual({ human: [], cpu: [] });
  });

  it('follows a bot through its turn', () => {
    const state = game({ turn: 'cpu' });
    expect(view(state)).toMatchObject({ turn: 'cpu', thinking: 'cpu', canAct: false });
    expect(view(state, { botsRunning: false }).thinking).toBeNull();

    const moving = { card: card('cups-7'), capturedCards: cards('coins-7'), player: 'cpu' as const };
    const reveal = view(state, { moving: { ...moving, phase: 'reveal' }, blocked: true });
    expect(reveal.play).toEqual({ seat: 'cpu', card: card('cups-7'), captured: cards('coins-7'), phase: 'reveal' });
    expect(reveal.thinking).toBeNull();
    // Not applied yet: the card is still its own, the taken one still lies there
    expect(ids(reveal.hands.cpu)).toContain('cups-7');
    expect(ids(reveal.table)).toContain('coins-7');

    const applied = gameReducer(state, {
      type: 'PLAY_CARD',
      payload: { move: { player: 'cpu', cardPlayed: moving.card, capturedCards: moving.capturedCards, isScopa: false } },
    });
    const capturing = view(applied, { moving: { ...moving, phase: 'capturing' }, blocked: true });
    expect(ids(capturing.piles.cpu.cards)).toEqual(['cups-7', 'coins-7']);
    // The next turn begins when the cards are away
    expect(capturing).toMatchObject({ turn: null, canAct: false });
  });

  it('puts the card that made a scopa across the pile', () => {
    const state = game({ table: cards('cups-3') });
    const after = gameReducer(state, {
      type: 'PLAY_CARD',
      payload: { move: { player: 'human', cardPlayed: card('swords-3'), capturedCards: cards('cups-3'), isScopa: true } },
    });
    expect(ids(view(after).piles.human.scopaCards)).toEqual(['swords-3']);
  });

  it('knows the end of a round before the game has done its sums, and stays with it', () => {
    const state = game({
      human: [], cpu: [], deck: [], table: cards('clubs-9'), status: 'roundEnd', lastCapture: 'human',
      humanPile: cards('coins-7', 'coins-1', 'cups-7'), cpuPile: cards('swords-2'),
    });
    const early = view(state);
    expect(early).toMatchObject({ phase: 'roundEnd', turn: null, roundResult: { winner: 'human', matchWinner: null } });
    expect(early.table).toHaveLength(0);
    expect(ids(early.piles.human.cards)).toContain('clubs-9');
    expect(view(gameReducer(state, { type: 'END_ROUND' }))).toEqual(early);

    // ... but not while the last capture is still under way
    const busy = view(state, { moving: { card: card('cups-7'), capturedCards: [], player: 'human', phase: 'capturing' } });
    expect(busy).toMatchObject({ phase: 'playing', roundResult: null });
    expect(busy.table).toHaveLength(1);
    expect(view(state, { leftoversLying: true })).toMatchObject({ phase: 'playing', turn: null, table: cards('clubs-9'), roundResult: null });
  });

  it('tells the last move of a round from the last one before new cards are dealt', () => {
    const last = game({ human: [], cpu: cards('cups-7'), deck: [], table: cards('coins-7', 'clubs-9'), turn: 'cpu', lastCapture: 'human' });
    const move = { card: card('cups-7'), capturedCards: cards('coins-7'), player: 'cpu' as const };
    const at = (state: GameState, phase: 'reveal' | 'moving' | 'capturing') => isLastMove(view(state, { moving: { ...move, phase }, blocked: true }));
    expect(isLastMove(view(last))).toBe(false);
    expect([at(last, 'reveal'), at(last, 'moving')]).toEqual([false, true]);
    const applied = gameReducer(last, {
      type: 'PLAY_CARD',
      payload: { move: { player: 'cpu', cardPlayed: move.card, capturedCards: move.capturedCards, isScopa: false } },
    });
    expect(at(applied, 'capturing')).toBe(true);
    expect(isLastMove(view(applied, { leftoversLying: true }))).toBe(true);

    // The last hands are in the state already, and shown in the deck
    const dealt = game({ deck: [] });
    expect(isLastMove(view(dealt, { dealing: 'hands', dealHeld: true, moving: { ...move, phase: 'capturing' }, blocked: true }))).toBe(false);
  });

  it('counts the leftovers with the pile as soon as they are swept', () => {
    const state = game({
      human: [], cpu: [], deck: [], table: cards('coins-7', 'clubs-9'), status: 'roundEnd', lastCapture: 'cpu',
      humanPile: cards('swords-2'), cpuPile: cards('coins-1', 'cups-7'),
    });
    const facts = (patch: Partial<ScopaTableInput>) => pileFacts(view(state, patch).piles.cpu);
    expect(facts({ leftoversLying: true })).toEqual({ cards: 2, coins: 1, setteBello: false, scopas: 0 });
    // The game itself counts them only with END_ROUND
    expect(facts({})).toEqual({ cards: 4, coins: 2, setteBello: true, scopas: 0 });
  });

  it('names the winner of the match', () => {
    const state = { ...game({
      human: [], cpu: [], deck: [], table: [], status: 'roundEnd', lastCapture: 'cpu',
      humanPile: cards('swords-2'), cpuPile: cards('coins-7', 'coins-1', 'cups-7'),
    }), scores: { human: 3, cpu: 10 } };
    expect(view(state).roundResult).toEqual({ winner: 'cpu', matchWinner: 'cpu' });
    const shown = gameReducer(gameReducer(state, { type: 'END_ROUND' }), { type: 'SHOW_GAME_END' });
    expect(view(shown).roundResult).toEqual({ winner: 'cpu', matchWinner: 'cpu' });
  });

  it('watches two bots: hands as the viewer turned them, both seats think', () => {
    const s = view(game({ turn: 'human' }), { watching: { human: false, cpu: true } });
    expect(s).toMatchObject({ handFaceUp: { human: false, cpu: true }, canAct: false, thinking: 'human' });
  });

  it('tells rounds and matches apart', () => {
    const state = game({});
    const key = view(state).roundKey;
    const again = view(state, { matchKey: 2 }).roundKey, next = view({ ...state, roundNumber: 2 }).roundKey;
    expect(again).not.toBe(key);
    expect(next).not.toBe(key);
    expect(matchOf(next)).toBe(matchOf(key));
    expect(matchOf(again)).not.toBe(matchOf(key));
  });
});

describe('scopaMultiplayerSnapshot', () => {
  const server: PlayerVisibleGameState = {
    status: 'playing',
    round: { deckCount: 12, table: cards('cups-3', 'coins-7'), currentPlayer: 'player2', dealer: 'player2', lastCapture: 'player1' },
    self: { hand: cards('swords-3', 'swords-9'), capturedCount: 0, scopaCount: 0, coinsCount: 0, hasSetteBello: false, captured: [] },
    opponent: { handCount: 3, capturedCount: 4, scopaCount: 2, coinsCount: 0, hasSetteBello: false, captured: cards('cups-2', 'clubs-2', 'cups-4', 'clubs-4') },
    scores: { player1: 4, player2: 6 }, roundNumber: 2, targetScore: 11, pileViewEnabled: false, pileStatsEnabled: true,
  };
  const online = (patch: Partial<ScopaMultiplayerInput> = {}) => scopaMultiplayerSnapshot({
    ...nothing, state: server, playerId: 'player2', sentCardId: null,
    scopaCards: { human: [], cpu: cards('cups-4') }, leftovers: null, roundScores: null, finalScores: null, ...patch,
  });

  it('tells the rounds of a match from a rematch', () => {
    const key = online().roundKey, next = online({ state: { ...server, roundNumber: 3 } }).roundKey;
    expect(next).not.toBe(key);
    expect(matchOf(next)).toBe(matchOf(key));
    expect(matchOf(online({ matchKey: 2 }).roundKey)).not.toBe(matchOf(key));
  });

  it('seats the viewer near and never shows the other hand', () => {
    const s = online();
    expect(s).toMatchObject({ turn: 'human', canAct: true, dealer: 'human', scores: { human: 6, cpu: 4 }, deckCount: 12 });
    expect(s.hands.cpu).toHaveLength(3);
    expect(s.hands.cpu.every((c) => c.hidden)).toBe(true);
    expect(s.handFaceUp).toEqual({ human: true, cpu: false });
  });

  it('counts scopas whose cards this browser never saw', () => {
    expect(ids(online().piles.cpu.scopaCards)).toEqual(['cups-2', 'cups-4']);
  });

  it('sends the player’s card off before the server answers', () => {
    const s = online({ sentCardId: 'swords-9' });
    expect(s.play).toEqual({ seat: 'human', card: card('swords-9'), captured: [], phase: 'moving' });
    expect(s.canAct).toBe(false);
  });

  it('gives the other player’s card a face when it is played', () => {
    const moving = { card: card('cups-7'), capturedCards: cards('coins-7'), player: 'cpu' as const, phase: 'reveal' as const };
    const s = online({ moving });
    expect(s.hands.cpu).toHaveLength(3);
    expect(s.hands.cpu[2]).toEqual(card('cups-7'));
  });

  it('lets the leftovers lie for a moment, then ends the round', () => {
    const ended: PlayerVisibleGameState = {
      ...server, status: 'roundEnd',
      round: { ...server.round, table: [], deckCount: 0 },
      self: { ...server.self, hand: [], captured: cards('cups-3', 'swords-3', 'clubs-9') },
      opponent: { ...server.opponent, handCount: 0 },
    };
    const score = (total: number) => ({ total }) as RoundScore;
    const roundScores = { human: score(3), cpu: score(1) };
    const leftovers = { cards: cards('clubs-9'), taker: 'human' as const, stillLying: true };
    const lying = online({ state: ended, leftovers, roundScores });
    expect(ids(lying.table)).toEqual(['clubs-9']);
    expect(ids(lying.piles.human.cards)).toEqual(['cups-3', 'swords-3']);
    expect(pileFacts(lying.piles.human).cards).toBe(2);
    expect(lying.roundResult).toBeNull();

    const swept = online({ state: ended, leftovers: { ...leftovers, stillLying: false }, roundScores, finalScores: { human: 12, cpu: 7 } });
    expect(swept.table).toHaveLength(0);
    expect(swept.piles.human.cards).toHaveLength(3);
    expect(swept).toMatchObject({ phase: 'roundEnd', roundResult: { winner: 'human', matchWinner: 'human' } });
  });
});

describe('personaFor', () => {
  it('gives every kind of opponent a face', () => {
    expect(personaFor('random')).toBe('scimmietta');
    expect(personaFor('heuristic')).toBe('furbo');
    expect(personaFor('expert')).toBe('esperto');
    // The Free AI is GPT-6.2 Sol since 2026-12-31 (src/ai/freeAI.ts)
    expect(personaFor('gemini-free')).toBe('gpt');
    expect(personaFor('openai-singleturn')).toBe('gpt');
    expect(personaFor('claude')).toBe('claude');
    expect(personaFor('openrouter-singleturn')).toBe('openrouter');
    expect(personaFor('multiplayer')).toBe('maschera');
  });
});
