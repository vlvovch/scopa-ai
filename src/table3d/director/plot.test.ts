import { describe, expect, it } from 'vitest';
import { scopaSnapshot } from '../adapters/scopa';
import { createInitialState, gameReducer } from '../../games/scopa/reducer';
import { getValidMoves } from '../../games/scopa/rules';
import type { GameState } from '../../games/scopa/types';
import type { CardValue, Seat, Suit, TableCard, TableSnapshot } from '../contract';
import { otherSeat } from '../contract';
import { diffSnapshots } from './events';
import { openTable, Plot, scopaPossible, type Beat } from './plot';

const card = (id: string): TableCard => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const cards = (ids: string) => ids.split(' ').filter(Boolean).map(card);
const without = (list: readonly TableCard[], gone: readonly TableCard[]) => list.filter(({ id }) => !gone.some((g) => g.id === id));

const base: TableSnapshot = {
  game: 'scopa', roundKey: '1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'cpu',
  deckCount: 20, trump: null,
  hands: { human: cards('clubs-6 coins-5 swords-4 clubs-9'), cpu: cards('cups-6 swords-5 cups-4 cups-9') },
  handFaceUp: { human: true, cpu: false }, table: cards('cups-10 swords-10'), trick: null,
  piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: [], scopaCards: [] } }, play: null,
  selection: { handCardId: null, targetIds: [], chosenIds: [] },
  canAct: true, thinking: null, scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};

/** Follows a game move by move and collects what each means. */
class Game {
  readonly plot = new Plot();
  constructor(public now: TableSnapshot = base) {
    this.plot.read(openTable(now), []);
  }

  show(patch: Partial<TableSnapshot>): Beat[] {
    const next = { ...this.now, ...patch };
    const beats = this.plot.read(openTable(next), diffSnapshots(this.now, next));
    this.now = next;
    return beats;
  }

  /** One move in one step, as at instant speed. */
  move(seat: Seat, id: string, takes = ''): Beat[] {
    const { hands, table, piles } = this.now;
    const taken = cards(takes);
    const left = without(table, taken);
    return this.show({
      hands: { ...hands, [seat]: without(hands[seat], [card(id)]) },
      table: takes ? left : [...table, card(id)],
      piles: takes ? { ...piles, [seat]: { cards: [...piles[seat].cards, ...taken, card(id)], scopaCards: left.length ? piles[seat].scopaCards : [...piles[seat].scopaCards, card(id)] } } : piles,
      turn: otherSeat(seat),
    });
  }
}

const names = (beats: Beat[]) => beats.map((beat) => `${beat.type}:${beat.seat}`);

describe('robbed', () => {
  it('is whoever loses the card just laid down, and it is counted within the round', () => {
    const game = new Game();
    game.move('cpu', 'cups-6');
    expect(game.move('human', 'clubs-6', 'cups-6')).toMatchObject([{ type: 'robbed', seat: 'cpu', card: { id: 'cups-6' }, times: 1 }]);
    game.move('cpu', 'swords-5');
    expect(game.move('human', 'coins-5', 'swords-5')).toMatchObject([{ type: 'robbed', times: 2 }]);
    game.show({ roundKey: '2' });
    game.move('cpu', 'cups-4');
    expect(game.move('human', 'swords-4', 'cups-4')).toMatchObject([{ type: 'robbed', times: 1 }]);
  });

  it('is nobody if another card is taken, or one that has been lying there', () => {
    const game = new Game();
    game.move('cpu', 'cups-6');
    expect(names(game.move('human', 'clubs-6', 'swords-10'))).toEqual([]);
    game.move('cpu', 'swords-5');
    expect(names(game.move('human', 'coins-5', 'cups-6'))).toEqual([]);
  });

  it('works in the other direction, and in the middle of a longer capture', () => {
    const game = new Game();
    game.move('cpu', 'cups-4');
    game.move('human', 'coins-5');
    expect(game.move('cpu', 'cups-9', 'cups-4 coins-5')).toMatchObject([{ type: 'robbed', seat: 'human', card: { id: 'coins-5' } }]);
  });

  it('is told once, however many steps the move is shown in', () => {
    const game = new Game();
    game.move('cpu', 'cups-6');
    const play = { seat: 'human' as const, card: card('clubs-6'), captured: cards('cups-6') };
    const { hands, piles, table } = game.now;
    const beats = [
      ...game.show({ play: { ...play, phase: 'moving' } }),
      ...game.show({
        play: { ...play, phase: 'capturing' }, table: without(table, play.captured), hands: { ...hands, human: without(hands.human, [play.card]) },
        piles: { ...piles, human: { cards: cards('cups-6 clubs-6'), scopaCards: [] } },
      }),
      ...game.show({ play: null, turn: 'cpu' }),
    ];
    expect(names(beats)).toEqual(['robbed:cpu']);
  });

  it('is forgotten when nobody was watching', () => {
    const game = new Game();
    game.move('cpu', 'cups-6');
    game.plot.forget();
    expect(names(game.move('human', 'clubs-6', 'cups-6'))).toEqual([]);
  });
});

describe('a card nobody overlooks', () => {
  const noted = (beats: Beat[]) => beats.flatMap((beat) => (beat.type === 'noted' ? [`${beat.seat} ${beat.card.id}`] : []));
  const deal = (patch: Partial<TableSnapshot>) => {
    const game = new Game();
    return noted(game.show({ roundKey: '2', phase: 'dealing', dealStage: 'table', turn: null, ...patch }));
  };

  it('is the sette bello, whoever lays it down', () => {
    const game = new Game({ ...base, hands: { human: cards('coins-7 clubs-9'), cpu: cards('cups-6 cups-7') } });
    expect(noted(game.move('cpu', 'cups-6'))).toEqual([]);
    expect(noted(game.move('human', 'coins-7'))).toEqual(['human coins-7']);
    expect(noted(game.move('cpu', 'cups-7', 'coins-7'))).toEqual([]);
    const other = new Game({ ...base, hands: { human: cards('clubs-9'), cpu: cards('coins-7') } });
    expect(noted(other.move('cpu', 'coins-7'))).toEqual(['cpu coins-7']);
    expect(noted(other.move('human', 'clubs-9'))).toEqual([]);
  });

  it('is told when it has arrived, and not at all if it takes something', () => {
    for (const captured of ['', 'cups-7']) {
      const game = new Game({ ...base, table: cards('cups-7 cups-10'), hands: { human: cards('clubs-9'), cpu: cards('coins-7') } });
      const play = { seat: 'cpu' as const, card: card('coins-7'), captured: cards(captured) };
      expect(noted(game.show({ play: { ...play, phase: 'reveal' } }))).toEqual([]);
      expect(noted(game.show({ play: { ...play, phase: 'moving' } }))).toEqual([]);
      const { hands, table, piles } = game.now;
      const landed = captured
        ? { play: { ...play, phase: 'capturing' as const }, table: cards('cups-10'), piles: { ...piles, cpu: { cards: cards('cups-7 coins-7'), scopaCards: [] } } }
        : { play: null, table: [...table, card('coins-7')], turn: 'human' as const };
      expect(noted(game.show({ ...landed, hands: { ...hands, cpu: [] } }))).toEqual(captured ? [] : ['cpu coins-7']);
      expect(noted(game.show({ play: null, turn: 'human' }))).toEqual([]);
    }
  });

  it('is seen in the deal, once', () => {
    expect(deal({ table: cards('cups-2 coins-7 clubs-4 cups-9') })).toEqual(['null coins-7']);
    expect(deal({ table: cards('cups-2 cups-7 clubs-4 cups-9') })).toEqual([]);
    const game = new Game();
    game.show({ roundKey: '2', phase: 'dealing', dealStage: 'table', turn: null, table: cards('coins-7 clubs-4') });
    expect(noted([...game.show({ dealStage: 'pause' }), ...game.show({ dealStage: 'hands' }), ...game.show({ phase: 'playing', dealStage: null, turn: 'human' })])).toEqual([]);
  });

  it('is old news to somebody who joins a round, or was not looking when it came', () => {
    const plot = new Plot();
    const joined: TableSnapshot = { ...base, phase: 'dealing', dealStage: 'hands', table: cards('coins-7'), piles: { ...base.piles, human: { cards: cards('cups-2 clubs-2'), scopaCards: [] } } };
    expect(noted(plot.read(openTable(joined), diffSnapshots(null, joined)))).toEqual([]);
    const game = new Game({ ...base, table: cards('coins-7 cups-10') });
    expect(noted(game.move('cpu', 'cups-6'))).toEqual([]);
    game.plot.forget();
    expect(noted(game.move('human', 'clubs-9'))).toEqual([]);
    // On its way when the tab was hidden, and there when it is shown again
    const away = new Game({ ...base, hands: { human: cards('clubs-9'), cpu: cards('coins-7') } });
    away.show({ play: { seat: 'cpu', card: card('coins-7'), captured: [], phase: 'moving' } });
    away.now = { ...away.now, play: null, turn: 'human', table: cards('coins-7'), hands: { human: cards('clubs-9'), cpu: [] } };
    away.plot.forget();
    expect(noted(away.move('human', 'clubs-9'))).toEqual([]);
  });

  it('is in Briscola the ace or the three that is turned up', () => {
    const briscola = { game: 'briscola' as const, dealStage: 'hands' as const, table: [], trick: { lead: null, follow: null, winner: null } };
    for (const [id, told] of [['cups-1', true], ['cups-3', true], ['cups-10', false], ['cups-7', false]] as const) {
      expect(deal({ ...briscola, trump: card(id) }), id).toEqual(told ? [`null ${id}`] : []);
    }
    // In Scopa a sette bello among the cards is what counts, and the deck has no trump
    expect(deal({ ...briscola, trump: card('coins-7') })).toEqual([]);
  });
});

describe('danger', () => {
  it('is a table that one card could clear, until the other side has moved', () => {
    const game = new Game({ ...base, table: cards('cups-3') });
    expect(game.move('cpu', 'cups-4')).toMatchObject([{ type: 'danger', seat: 'cpu', stake: 'scopa', cardId: 'cups-4' }]);
    expect(game.plot.dangerFor('cpu')).not.toBeNull();
    expect(names(game.move('human', 'clubs-9'))).toEqual(['spared:cpu']);
    expect(game.plot.dangerFor('cpu')).toBeNull();
  });

  it('is no relief if it comes true', () => {
    const game = new Game({ ...base, table: cards('cups-1') });
    game.move('cpu', 'cups-4');
    expect(names(game.move('human', 'coins-5', 'cups-1 cups-4'))).toEqual(['robbed:cpu']);
  });

  it('is the settebello, or a seven just laid down', () => {
    const settebello = new Game({ ...base, table: cards('coins-7 cups-10') });
    expect(settebello.move('cpu', 'cups-6')).toMatchObject([{ type: 'danger', stake: 'setteBello', cardId: 'coins-7' }]);
    const seven = new Game({ ...base, hands: { ...base.hands, cpu: cards('cups-7 cups-6') } });
    expect(seven.move('cpu', 'cups-7')).toMatchObject([{ type: 'danger', stake: 'seven', cardId: 'cups-7' }]);
    seven.move('human', 'clubs-9');
    expect(names(seven.move('cpu', 'cups-6'))).toEqual([]);
  });

  it('is none if all four cards that could do it are on the open table or in the piles', () => {
    const table = openTable({ ...base, table: cards('cups-1 swords-2') });
    expect(scopaPossible(table)).toBe(true);
    const human = { cards: cards('cups-3 clubs-3 coins-3 swords-3'), scopaCards: [] };
    expect(scopaPossible({ ...table, piles: { ...table.piles, human } })).toBe(false);
  });

  it('is none with the last card of the round', () => {
    const table = openTable({ ...base, deckCount: 0, table: cards('cups-3'), turn: 'human', hands: { human: cards('clubs-3'), cpu: [] } });
    expect(scopaPossible(table)).toBe(false);
  });
});

describe('what a hand holds', () => {
  it('is not known here', () => {
    expect(JSON.stringify(openTable({ ...base, table: [] }))).not.toMatch(/cups-6|clubs-6/);
  });

  it('changes nothing', () => {
    const told = (cpu: string) => {
      const game = new Game({ ...base, table: cards('cups-3 cups-1'), hands: { ...base.hands, cpu: cards(`cups-2 ${cpu}`) } });
      return [...game.move('cpu', 'cups-2'), ...game.move('human', 'clubs-9')];
    };
    expect(told('coins-7 clubs-7 swords-7')).toEqual(told('swords-8 clubs-8 cups-8'));
  });
});

describe('Briscola', () => {
  const none = { lead: null, follow: null, winner: null };
  const start: TableSnapshot = { ...base, game: 'briscola', trump: card('cups-7'), table: [], trick: none, hands: { human: cards('cups-2 coins-1 swords-4'), cpu: cards('clubs-1 coins-3 cups-1') } };
  const trick = (leader: Seat, lead: string, follow: string, winner: Seat) => {
    const game = new Game({ ...start, turn: leader });
    const [a, b] = [{ seat: leader, card: card(lead) }, { seat: otherSeat(leader), card: card(follow) }];
    const { hands } = game.now;
    const first = game.show({ table: [a.card], trick: { lead: a, follow: null, winner: null }, turn: b.seat, hands: { ...hands, [leader]: without(hands[leader], [a.card]) } });
    const second = game.show({ table: [a.card, b.card], trick: { lead: a, follow: b, winner }, turn: null });
    const third = game.show({ table: [], trick: none, turn: winner, piles: { ...game.now.piles, [winner]: { cards: [a.card, b.card], scopaCards: [] } } });
    return { first: names(first), second: names(second), third: names(third) };
  };

  it('fears for an ace that has been led, and mourns it if a small trump takes it', () => {
    expect(trick('cpu', 'clubs-1', 'cups-2', 'human')).toEqual({ first: ['danger:cpu'], second: ['robbed:cpu'], third: [] });
    expect(trick('human', 'coins-1', 'cups-2', 'cpu').second).toEqual(['robbed:human']);
  });

  it('is relieved when the ace comes home', () => {
    expect(trick('cpu', 'clubs-1', 'swords-4', 'cpu').second).toEqual(['spared:cpu']);
  });

  it('does not fear for a trump, nor call an ace of trumps small', () => {
    expect(trick('cpu', 'cups-1', 'swords-4', 'cpu').first).toEqual(['noted:cpu']);
    expect(trick('human', 'coins-1', 'cups-1', 'cpu').second).toEqual(['noted:cpu']);
  });

  /** Who has played a trump nobody overlooks, with the first card and with the second. */
  const trumps = (leader: Seat, lead: string, follow: string, winner: Seat) => {
    const { first, second, third } = trick(leader, lead, follow, winner);
    expect(third).toEqual([]);
    return [first, second].map((beats) => beats.filter((name) => name.startsWith('noted')));
  };

  it('notices the ace and the three of trumps, whoever plays them, and no other', () => {
    expect(trumps('cpu', 'cups-1', 'swords-4', 'cpu')).toEqual([['noted:cpu'], []]);
    expect(trumps('human', 'coins-1', 'cups-3', 'cpu')).toEqual([[], ['noted:cpu']]);
    expect(trumps('cpu', 'swords-2', 'cups-3', 'human')).toEqual([[], ['noted:human']]);
    expect(trumps('human', 'cups-10', 'cups-9', 'human')).toEqual([[], []]);
    expect(trumps('cpu', 'clubs-1', 'coins-3', 'cpu')).toEqual([[], []]);
  });

  it('has no eye for a three thrown under the ace, but for the ace that beats one', () => {
    expect(trumps('human', 'cups-1', 'cups-3', 'human')).toEqual([['noted:human'], []]);
    expect(trumps('human', 'cups-3', 'cups-1', 'cpu')).toEqual([['noted:human'], ['noted:cpu']]);
  });

  it('knows the trumps when the last of them has been drawn, also if it has not seen it lie there', () => {
    const game = new Game({ ...start, turn: 'human', hands: { human: cards('cups-1'), cpu: cards('clubs-4') }, trump: null, trumpSuit: 'cups', deckCount: 0 });
    const lead = { seat: 'human' as const, card: card('cups-1') };
    expect(names(game.show({ table: [lead.card], trick: { lead, follow: null, winner: null }, turn: 'cpu', hands: { human: [], cpu: cards('clubs-4') } }))).toEqual(['noted:human']);
  });

  it('knows a trick that was lost by a single rank', () => {
    expect(trick('cpu', 'coins-3', 'coins-1', 'human').second).toEqual(['byAHair:cpu']);
  });
});

describe('over whole games of Scopa', () => {
  const random = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const view = (state: GameState) => scopaSnapshot({
    state, matchKey: 'test', dealing: null, dealHeld: false, moving: null, blocked: false,
    selection: { card: null, targetIds: [], chosen: [] }, watching: null, botsRunning: true, leftoversLying: false,
  });

  it.each([1, 2, 3])('finds every robbery and no other (seed %i)', (seed) => {
    const next = random(seed);
    let state = gameReducer(createInitialState(11), { type: 'START_GAME', payload: { targetScore: 11 } });
    const plot = new Plot();
    let before = view(state);
    let laid: { seat: Seat; id: string } | null = null;
    const expected: string[] = [];
    const found: string[] = [];
    const step = () => {
      const after = view(state);
      for (const beat of plot.read(openTable(after), diffSnapshots(before, after))) if (beat.type === 'robbed') found.push(`${beat.seat} ${beat.card.id}`);
      before = after;
    };
    plot.read(openTable(before), []);
    while (state.status === 'playing') {
      const { currentPlayer, table } = state.round;
      const moves = state.players[currentPlayer].hand.flatMap((c) => getValidMoves(c, table, currentPlayer));
      const move = moves[Math.floor(next() * moves.length)];
      const hit = move.capturedCards.find(({ id }) => id === laid?.id);
      const robbed = hit && `${laid!.seat} ${laid!.id}`;
      laid = move.capturedCards.length ? null : { seat: currentPlayer, id: move.cardPlayed.id };
      state = gameReducer(state, { type: 'PLAY_CARD', payload: { move } });
      // The last capture and the leftovers come in one step here
      if (robbed && (state.status === 'playing' || hit.value === move.cardPlayed.value)) expected.push(robbed);
      step();
      if (state.status !== 'roundEnd') continue;
      laid = null;
      state = gameReducer(state, { type: 'END_ROUND' });
      step();
      state = gameReducer(state, { type: state.isGameOver ? 'SHOW_GAME_END' : 'NEXT_ROUND' });
      step();
    }
    expect(expected.length).toBeGreaterThan(3);
    expect(found).toEqual(expected);
  });
});
