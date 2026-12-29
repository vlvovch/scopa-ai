import { describe, expect, it } from 'vitest';
import type { CardValue, Seat, Suit, TableCard, TableSnapshot } from '../contract';
import { type Held, matchCards, type Place, placementOf } from './places';

const card = (id: string): TableCard => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const cards = (ids: string) => ids.split(' ').filter(Boolean).map(card);
const secret = (n: number): TableCard[] =>
  Array.from({ length: n }, (_, i) => ({ id: `hidden-${i}`, suit: 'coins', value: 1, hidden: true }));

function snapshot(change: Partial<TableSnapshot> = {}): TableSnapshot {
  return {
    game: 'scopa', roundKey: 'r1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'human', deckCount: 30, trump: null,
    hands: { human: cards('coins-7 cups-10 clubs-3'), cpu: cards('swords-6 coins-4 cups-1') }, handFaceUp: { human: true, cpu: false },
    table: cards('cups-3 swords-5 coins-2 clubs-9'), trick: null,
    piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: [], scopaCards: [] } }, play: null,
    selection: { handCardId: null, targetIds: [], chosenIds: [] }, canAct: true, thinking: null,
    scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null, ...change,
  };
}

const placeOf = (s: TableSnapshot, id: string, before?: Partial<Record<Seat, number>>) => placementOf(s, before).cards.get(id)?.place;

/** The 40 physical cards after a snapshot, as CardTable keeps them. */
function hold(s: TableSnapshot, held: Held[] = deck()): Held[] {
  const placement = placementOf(s, {
    human: held.filter((h) => (h.zone === 'hand' || h.zone === 'play') && h.seat === 'human').length,
    cpu: held.filter((h) => (h.zone === 'hand' || h.zone === 'play') && h.seat === 'cpu').length,
  });
  const taken = matchCards(held, placement);
  const ids = new Map([...taken].map(([id, key]) => [key, id]));
  let index = 0;
  return held.map((h) => {
    const id = ids.get(h.key);
    if (id === undefined) return { ...h, id: null, zone: 'deck', seat: null, hidden: false, order: index++ };
    const { place, card: face } = placement.cards.get(id)!;
    return {
      key: h.key, id, zone: place.zone, seat: 'seat' in place ? place.seat : null, hidden: face.hidden ?? false,
      order: 'index' in place ? place.index : 'slot' in place ? place.slot : 0,
    };
  });
}

const deck = (): Held[] => Array.from({ length: 40 }, (_, key) => ({ key, id: null, zone: 'deck', seat: null, hidden: false, order: key }));
const keyOf = (held: Held[], id: string) => held.find((h) => h.id === id)!.key;

describe('placementOf', () => {
  it('accounts for all forty cards', () => {
    const placement = placementOf(snapshot());
    expect(placement.cards.size + placement.deckCount).toBe(40);
    expect(placement.table).toEqual(['cups-3', 'swords-5', 'coins-2', 'clubs-9']);
    expect(placement.cards.get('cups-10')?.place).toEqual({ zone: 'hand', seat: 'human', slot: 1, count: 3 });
  });

  it('counts hands that are not dealt yet as deck', () => {
    const placement = placementOf(snapshot({ dealStage: 'table' }));
    expect(placement.deckCount).toBe(36);
    expect(placement.cards.has('coins-7')).toBe(false);
  });

  it('takes the played card out of the hand', () => {
    const played = card('swords-6');
    const s = snapshot({ play: { seat: 'cpu', card: played, captured: [], phase: 'reveal' } });
    expect(placeOf(s, 'swords-6')).toEqual({ zone: 'play', seat: 'cpu', moving: false });
    expect(placeOf(s, 'coins-4')).toEqual({ zone: 'hand', seat: 'cpu', slot: 0, count: 2 });
  });

  it('has won cards on the pile while they are still being captured', () => {
    const played = card('coins-7');
    const captured = cards('swords-5 coins-2');
    const s = snapshot({
      play: { seat: 'human', card: played, captured, phase: 'capturing' },
      hands: { human: cards('cups-10 clubs-3'), cpu: cards('swords-6 coins-4 cups-1') },
      piles: { human: { cards: [played, ...captured], scopaCards: [] }, cpu: { cards: [], scopaCards: [] } },
    });
    expect(placeOf(s, 'coins-7')).toEqual({ zone: 'pile', seat: 'human', index: 0 });
    expect(placeOf(s, 'coins-2')).toEqual({ zone: 'pile', seat: 'human', index: 2 });
    expect(placementOf(s).table).toEqual(['cups-3', 'clubs-9']);
  });

  it('lays the card of a scopa across the pile', () => {
    const won = cards('coins-7 swords-5 coins-2 cups-9 clubs-9');
    const s = snapshot({ table: [], piles: { human: { cards: won, scopaCards: [won[3]] }, cpu: { cards: [], scopaCards: [] } } });
    expect(placeOf(s, 'cups-9')).toEqual({ zone: 'scopa', seat: 'human', index: 3, nth: 0 });
  });

  it('lays it under what it has taken, on all that was won before', () => {
    const won = cards('swords-4 cups-4 coins-10 cups-2 clubs-5 swords-3 cups-1 clubs-1');
    const s = snapshot({ table: [], piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: won, scopaCards: [won[2]] } } });
    const order = won.map(({ id }) => ({ id, place: placeOf(s, id) as { index: number } })).sort((a, b) => a.place.index - b.place.index);
    expect(order.map(({ id }) => id).join(' ')).toBe('swords-4 cups-4 coins-10 cups-2 clubs-5 swords-3 cups-1 clubs-1');
    expect(order.map(({ place }) => place.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('does not count the trump among the anonymous cards of the deck', () => {
    const placement = placementOf(snapshot({ game: 'briscola', table: [], trump: card('cups-7'), deckCount: 34 }));
    expect(placement.deckCount).toBe(33);
    expect(placement.cards.get('cups-7')?.place).toEqual({ zone: 'trump' });
  });

  it('leaves one placeholder out while a hidden hand plays a card', () => {
    const play = { seat: 'cpu' as const, card: card('swords-6'), captured: [], phase: 'reveal' as const };
    const s = snapshot({ hands: { human: [], cpu: secret(3) }, play });
    expect(placeOf(s, 'hidden-1', { cpu: 3 })).toEqual({ zone: 'hand', seat: 'cpu', slot: 1, count: 2 });
    expect(placeOf(s, 'hidden-2', { cpu: 3 })).toBeUndefined();
    // The list was shortened already
    const shorter = snapshot({ hands: { human: [], cpu: secret(2) }, play });
    expect(placeOf(shorter, 'hidden-1', { cpu: 3 })).toEqual({ zone: 'hand', seat: 'cpu', slot: 1, count: 2 });
  });
});

describe('matchCards', () => {
  it('gives every card of the snapshot a physical card of its own', () => {
    const held = hold(snapshot());
    expect(new Set(held.map((h) => h.key)).size).toBe(40);
    expect(held.filter((h) => h.zone === 'deck')).toHaveLength(30);
  });

  it('keeps a card the same through hand, table and pile', () => {
    const first = hold(snapshot());
    const key = keyOf(first, 'coins-7');
    const laid = hold(snapshot({
      hands: { human: cards('cups-10 clubs-3'), cpu: cards('swords-6 coins-4 cups-1') }, table: cards('cups-3 swords-5 coins-2 clubs-9 coins-7'),
    }), first);
    expect(keyOf(laid, 'coins-7')).toBe(key);
    const won = hold(snapshot({
      hands: { human: cards('cups-10 clubs-3'), cpu: cards('coins-4 cups-1') }, table: cards('cups-3 swords-5 coins-2 clubs-9'),
      piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: cards('swords-6 coins-7'), scopaCards: [] } },
    }), laid);
    expect(keyOf(won, 'coins-7')).toBe(key);
    expect(won.filter((h) => h.zone === 'pile')).toHaveLength(2);
  });

  it('turns a placeholder of a hidden hand into the card that is played', () => {
    const before = hold(snapshot({ hands: { human: cards('coins-7'), cpu: secret(3) } }));
    const fan = before.filter((h) => h.seat === 'cpu').map((h) => h.key);
    const after = hold(snapshot({
      hands: { human: cards('coins-7'), cpu: secret(3) }, play: { seat: 'cpu', card: card('swords-6'), captured: [], phase: 'reveal' },
    }), before);
    expect(fan).toContain(keyOf(after, 'swords-6'));
    expect(after.filter((h) => h.zone === 'hand' && h.seat === 'cpu')).toHaveLength(2);
    expect(after.filter((h) => h.zone === 'deck')).toHaveLength(before.filter((h) => h.zone === 'deck').length);
  });

  it('draws from the top of the deck, the trump last', () => {
    const empty = { lead: null, follow: null, winner: null };
    const before = hold(snapshot({
      game: 'briscola', table: [], trick: empty, trump: card('cups-7'), deckCount: 2,
      hands: { human: cards('coins-7 cups-10'), cpu: cards('swords-6 coins-4') },
    }));
    const trump = keyOf(before, 'cups-7');
    const after = hold(snapshot({
      game: 'briscola', table: [], trick: empty, trump: null, deckCount: 0,
      hands: { human: cards('coins-7 cups-10 coins-3'), cpu: cards('swords-6 coins-4 cups-7') },
    }), before);
    expect(keyOf(after, 'cups-7')).toBe(trump);
    expect(keyOf(after, 'coins-3')).not.toBe(trump);
  });

  it('survives snapshots that were skipped', () => {
    const start = hold(snapshot());
    const later = hold(snapshot({
      deckCount: 24, hands: { human: cards('swords-1 cups-6 coins-9'), cpu: cards('clubs-7 swords-8 cups-2') }, table: cards('coins-7'),
      piles: { human: { cards: cards('cups-10 clubs-3 cups-3 swords-5'), scopaCards: [] }, cpu: { cards: cards('swords-6 coins-4 cups-1 coins-2 clubs-9'), scopaCards: [] } },
    }), start);
    const zones = (zone: Place['zone'] | 'deck') => later.filter((h) => h.zone === zone).length;
    expect([zones('hand'), zones('table'), zones('pile'), zones('deck')]).toEqual([6, 1, 9, 24]);
    expect(keyOf(later, 'coins-7')).toBe(keyOf(start, 'coins-7'));
  });
});
