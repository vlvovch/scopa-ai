import { describe, expect, it } from 'vitest';
import type { BriscolaTableState } from '../../games/briscola/BriscolaApp';
import type { Card, GameState } from '../../games/briscola/types';
import { applyMove } from '../../games/briscola/rules';
import { isLastMove } from '../director/events';
import { matchOf } from '../ui/useMatchKey';
import { briscolaSnapshot } from './briscola';

const card = (id: string): Card => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Card['suit'], value: Number(value) as Card['value'] };
};
const cards = (...ids: string[]) => ids.map(card);
const ids = (list: Array<{ id: string }>) => list.map((c) => c.id);

const game: GameState = {
  status: 'playing',
  round: {
    deck: cards('clubs-2', 'clubs-4', 'clubs-5', 'cups-7'),
    trump: card('cups-7'), trumpSuit: 'cups',
    trick: { leadCard: null, leader: 'human' }, currentPlayer: 'human', dealer: 'cpu',
  },
  players: {
    human: { hand: cards('coins-1', 'coins-4', 'swords-9'), captured: [] },
    cpu: { hand: cards('coins-3', 'cups-2', 'swords-1'), captured: [] },
  },
  scores: { human: 0, cpu: 1 }, roundNumber: 2, targetScore: 2, roundHistory: [],
};
const view = (state: BriscolaTableState, watching = false, matchKey = 5) => briscolaSnapshot({ state, matchKey, watching });

describe('briscolaSnapshot', () => {
  it('tells the rounds of a match from another match', () => {
    const key = view({ status: 'playing', game }).roundKey, next = view({ status: 'playing', game: { ...game, roundNumber: 3 } }).roundKey;
    expect(next).not.toBe(key);
    expect(matchOf(next)).toBe(matchOf(key));
    expect(matchOf(view({ status: 'playing', game }, false, 6).roundKey)).not.toBe(matchOf(key));
  });

  it('deals only the hands', () => {
    expect(view({ status: 'dealing', game })).toMatchObject({
      phase: 'dealing', dealStage: 'hands', turn: null, canAct: false, deckCount: 4, trump: { id: 'cups-7' }, thinking: null,
    });
  });

  it('gives the turn to the player, or to the bot that sits there in watch mode', () => {
    expect(view({ status: 'playing', game })).toMatchObject({ turn: 'human', canAct: true, thinking: null });
    expect(view({ status: 'playing', game }, true)).toMatchObject({ turn: 'human', canAct: false, thinking: 'human' });
  });

  it('follows a trick from the lead to the draw', () => {
    const led = applyMove(game, { player: 'human', cardPlayed: card('coins-1') });
    const waiting = view({ status: 'playing', game: led });
    expect(waiting).toMatchObject({ turn: 'cpu', thinking: 'cpu', trick: { lead: { seat: 'human' }, follow: null, winner: null } });
    expect(ids(waiting.table)).toEqual(['coins-1']);

    const move = { player: 'cpu' as const, cardPlayed: card('cups-2') };
    const playing = view({ status: 'cpuAnimating', game: led, cpuMove: move, phase: 'moving' });
    expect(playing).toMatchObject({ play: { seat: 'cpu', phase: 'moving', captured: [] }, turn: 'cpu', thinking: null, canAct: false });
    expect(playing.hands.cpu).toHaveLength(3);

    const resolved = applyMove(led, move);
    const visual: GameState = { ...led, players: { ...led.players, cpu: { ...led.players.cpu, hand: cards('coins-3', 'swords-1') } } };
    const trick = { leadCard: card('coins-1'), leader: 'human' as const, followCard: move.cardPlayed, follower: 'cpu' as const, winner: 'cpu' as const, resolved };
    const decided = view({ status: 'animatingTrick', game: visual, trick });
    expect(ids(decided.table)).toEqual(['coins-1', 'cups-2']);
    expect(decided).toMatchObject({ turn: null, trick: { winner: 'cpu' } });
    expect(decided.hands.cpu).toHaveLength(2);

    const before: GameState = {
      ...resolved,
      round: { ...resolved.round, deck: visual.round.deck },
      players: {
        human: { ...resolved.players.human, hand: visual.players.human.hand },
        cpu: { ...resolved.players.cpu, hand: visual.players.cpu.hand },
      },
    };
    const drawing = view({ status: 'drawing', preDrawGame: before, postDrawGame: resolved, drawTargets: ['cpu', 'human'] });
    expect(drawing).toMatchObject({ table: [], deckCount: 4 });
    expect(ids(drawing.piles.cpu.cards).sort()).toEqual(['coins-1', 'cups-2']);
    expect(drawing.hands.human).toHaveLength(2);
    expect(view({ status: 'playing', game: resolved })).toMatchObject({ deckCount: 2, turn: 'cpu' });
  });

  it('takes the trump card from the table when the deck runs out', () => {
    expect(view({ status: 'playing', game: { ...game, round: { ...game.round, deck: [] } } })).toMatchObject({ deckCount: 0, trump: null, trumpSuit: 'cups' });
  });

  it('hides what the server does not tell, and never shows a card twice', () => {
    // Online, the state during a trick is still the one before the move.
    const led = applyMove(game, { player: 'human', cardPlayed: card('coins-1') });
    const online: GameState = {
      ...led,
      players: { ...led.players, cpu: { hand: cards('coins-2', 'coins-2', 'coins-2').map((c, i) => ({ ...c, id: `mp-opp-${i}` })), captured: [] } },
    };
    const playing = view({ status: 'playing', game: online });
    expect(playing.hands.cpu.every((c) => c.hidden)).toBe(true);
    const trick = { leadCard: card('coins-1'), leader: 'human' as const, followCard: card('cups-2'), follower: 'cpu' as const, winner: 'cpu' as const, resolved: online };
    expect(view({ status: 'animatingTrick', game: online, trick }).hands.cpu).toHaveLength(2);
  });

  it.each([['at one table', []], ['online', cards('mp-opp-0')]])('tells the last trick of a round, %s', (_, left) => {
    const lead = card('coins-1'), follow = card('cups-2');
    const led: GameState = {
      ...game, round: { ...game.round, deck: [], trick: { leadCard: lead, leader: 'human' }, currentPlayer: 'cpu' },
      players: { human: { hand: [], captured: [] }, cpu: { hand: [follow], captured: [] } },
    };
    expect(isLastMove(view({ status: 'playing', game: led }))).toBe(false);
    // Online the follower's card is still in the hand, as a placeholder
    const shown: GameState = { ...led, players: { ...led.players, cpu: { hand: left, captured: [] } } };
    const trick = { leadCard: lead, leader: 'human' as const, followCard: follow, follower: 'cpu' as const, winner: 'cpu' as const, resolved: shown };
    expect(isLastMove(view({ status: 'animatingTrick', game: shown, trick }))).toBe(true);
    const drawing: GameState = { ...shown, round: { ...shown.round, deck: cards('clubs-2', 'cups-7') } };
    expect(isLastMove(view({ status: 'animatingTrick', game: drawing, trick }))).toBe(false);
  });

  it('reports the round and the match', () => {
    const over = { status: 'roundEnd' as const, game: { ...game, scores: { human: 1, cpu: 1 } }, finalPoints: { human: 70, cpu: 50 }, roundWinner: 'human' as const, matchOver: false };
    expect(view(over)).toMatchObject({ phase: 'roundEnd', roundResult: { winner: 'human', matchWinner: null } });
    expect(view({ ...over, roundWinner: 'tie' }).roundResult).toEqual({ winner: null, matchWinner: null });
    expect(view({ ...over, game: { ...game, scores: { human: 0, cpu: 2 } }, roundWinner: 'cpu', matchOver: true }).roundResult)
      .toEqual({ winner: 'cpu', matchWinner: 'cpu' });
  });
});
