import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyMove, trickWinner } from './rules';
import { createDeck, dealInitialHands, shuffleDeck } from './deck';
import { finishRound } from './scoring';
import { loadSavedMatch, restingGame, saveMatch, SAVED_MATCH_KEY, type SavedLineUp } from './savedMatch';
import type { GameState, Move, PlayerId } from './types';
import { storage } from '../../platform/storage';

const LINE_UP: SavedLineUp = {
  opponent: 'claude', geminiModel: 'g', openaiModel: 'o', claudeModel: 'c', openrouterModel: 'r', thinkingLevel: 'high', conversationMode: 'singleturn',
};

function newGame(dealer: PlayerId = 'cpu'): GameState {
  const { hands, trump, deck } = dealInitialHands(shuffleDeck(createDeck()), dealer);
  const leader: PlayerId = dealer === 'human' ? 'cpu' : 'human';
  return {
    status: 'playing',
    round: { deck, trump, trumpSuit: trump.suit, trick: { leadCard: null, leader }, currentPlayer: leader, dealer },
    players: { human: { hand: hands.human, captured: [] }, cpu: { hand: hands.cpu, captured: [] } },
    scores: { human: 1, cpu: 0 },
    roundNumber: 2,
    targetScore: 2,
    roundHistory: [{ playerPoints: 70, cpuPoints: 50 }],
  };
}

/** A whole round with the first card of each hand: every position, and the moves up to it. */
function playRound(): Array<{ game: GameState; moves: Move[] }> {
  let game = newGame();
  const moves: Move[] = [];
  const positions = [{ game, moves: [...moves] }];
  while (game.status === 'playing') {
    const player = game.round.currentPlayer;
    const move = { player, cardPlayed: game.players[player].hand[0] };
    moves.push(move);
    game = applyMove(game, move);
    positions.push({ game, moves: [...moves] });
  }
  return positions;
}

const saved = () => JSON.parse(storage.get(SAVED_MATCH_KEY)!);
function savedWith(change: (match: ReturnType<typeof saved>) => void) {
  const match = saved();
  change(match);
  storage.set(SAVED_MATCH_KEY, JSON.stringify(match));
  return loadSavedMatch();
}

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('the saved Briscola match', () => {
  it('comes back as it was, at every card of a round', () => {
    const positions = playRound();
    expect(positions).toHaveLength(41);
    for (const { game, moves } of positions.slice(0, -1)) {
      saveMatch(restingGame({ status: 'playing', game })!, { lineUp: LINE_UP, bestOf: 2, moves });
      expect(loadSavedMatch()).toEqual({ state: { status: 'playing', game }, lineUp: LINE_UP, bestOf: 2, moves });
    }
  });

  it('holds a card the bot has played, and a trick being cleared away', () => {
    const { game } = playRound()[0];
    const lead = { player: 'human' as const, cardPlayed: game.players.human.hand[0] };
    const led = applyMove(game, lead);
    const answer = { player: 'cpu' as const, cardPlayed: led.players.cpu.hand[1] };
    const after = applyMove(led, answer);
    expect(restingGame({ status: 'cpuAnimating', game: led, cpuMove: answer, phase: 'reveal' })).toEqual(after);
    const winner = trickWinner(lead.cardPlayed, 'human', answer.cardPlayed, 'cpu', game.round.trumpSuit);
    const trick = { leadCard: lead.cardPlayed, leader: 'human' as const, followCard: answer.cardPlayed, follower: 'cpu' as const, winner, resolved: after };
    expect(restingGame({ status: 'animatingTrick', game: led, trick })).toEqual(after);
  });

  it('counts a round whose last trick was still on the table, once', () => {
    const { game: finished, moves } = playRound().pop()!;
    const last = { status: 'animatingTrick', game: finished, trick: { resolved: finished } } as Parameters<typeof restingGame>[0];
    const expected = finishRound(finished);
    saveMatch(restingGame(last)!, { lineUp: LINE_UP, bestOf: 2, moves });
    expect(loadSavedMatch()!.state).toEqual({ status: 'roundEnd', ...expected });
    expect(expected.game.roundHistory).toHaveLength(2);
    expect(expected.finalPoints.human + expected.finalPoints.cpu).toBe(120);
  });

  it('is there between two rounds, but not once the match is decided, watched or not begun', () => {
    const { game } = playRound().pop()!;
    const summary = { status: 'roundEnd' as const, ...finishRound(game) };
    expect(restingGame({ ...summary, matchOver: false })).toBe(summary.game);
    expect(restingGame({ ...summary, matchOver: true })).toBeNull();
    expect(restingGame({ status: 'idle' })).toBeNull();
    expect(loadSavedMatch()).toBeNull();
  });

  it('comes back without what cannot be read: models, or the moves of another round', () => {
    const { game, moves } = playRound()[7];
    saveMatch(game, { lineUp: LINE_UP, bestOf: 2, moves });
    const back = savedWith((m) => {
      m.lineUp = { opponent: 'heuristic', claudeModel: 7, thinkingLevel: 'deep' };
      m.moves.pop();
      delete m.bestOf;
    });
    expect(back).toMatchObject({ lineUp: { opponent: 'heuristic' }, moves: [], bestOf: 2, state: { game } });
    expect(Object.keys(back!.lineUp)).toEqual(['opponent']);
  });

  it.each<[string, (match: ReturnType<typeof saved>) => void]>([
    ['another version', (m) => { m.v = 2; }],
    ['an unknown opponent', (m) => { m.lineUp.opponent = 'toString'; }],
    ['a card twice', (m) => { m.game.players.human.hand[0] = m.game.players.human.hand[1]; }],
    ['a card missing', (m) => { m.game.round.deck.shift(); }],
    ['a card nobody knows', (m) => { m.game.round.deck[0].id = 'hearts-1'; }],
    ['the trump not at the bottom', (m) => { m.game.round.deck.reverse(); }],
    ['one hand longer than the other', (m) => { m.game.players.human.hand.push(m.game.players.cpu.hand.pop()); }],
    ['the wrong side to play', (m) => { m.game.round.currentPlayer = m.game.round.currentPlayer === 'cpu' ? 'human' : 'cpu'; }],
    ['a round that is not over', (m) => { m.game.status = 'roundEnd'; }],
    ['a match already won', (m) => { m.game.scores.cpu = 2; }],
    ['rounds without a result', (m) => { m.game.roundNumber = 5; }],
    ['no players', (m) => { delete m.game.players; }],
  ])('does not come back with %s', (_, change) => {
    const { game, moves } = playRound()[8];
    saveMatch(game, { lineUp: LINE_UP, bestOf: 2, moves });
    expect(loadSavedMatch()).not.toBeNull();
    expect(savedWith(change)).toBeNull();
  });

  it('does not stop the game when the storage holds something else, or nothing works', () => {
    storage.set(SAVED_MATCH_KEY, '{"v":1,');
    expect(loadSavedMatch()).toBeNull();
    const set = vi.spyOn(storage, 'set').mockImplementation(() => { throw new Error('full'); });
    expect(() => saveMatch(newGame(), { lineUp: LINE_UP, bestOf: 2, moves: [] })).not.toThrow();
    set.mockRestore();
  });
});
