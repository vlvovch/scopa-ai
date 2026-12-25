// What a snapshot says about each card, and which physical card is meant.
// Pure functions: CardTable.ts turns the differences into motion.

import type { Seat, TableCard, TableSnapshot } from '../contract';
import { SEATS } from '../contract';

export type Place =
  | { zone: 'trump' }
  | { zone: 'hand'; seat: Seat; slot: number; count: number }
  | { zone: 'play'; seat: Seat; moving: boolean }
  | { zone: 'table' }
  | { zone: 'trick'; seat: Seat; follows: boolean }
  | { zone: 'pile'; seat: Seat; index: number }
  /** `nth` scopa of the round; its card lies face up across the pile. */
  | { zone: 'scopa'; seat: Seat; index: number; nth: number };

export interface Wanted {
  card: TableCard;
  place: Place;
}

export interface Placement {
  /** Every card with an identity, by id. */
  cards: Map<string, Wanted>;
  /** Anonymous cards in the deck; the trump under it is not counted. */
  deckCount: number;
  /** Face-up cards in the order they lie on the table (Scopa). */
  table: string[];
}

/** A card as it lies on the 3D table right now. */
export interface Held {
  key: number;
  /** null: anonymous, somewhere in the deck. */
  id: string | null;
  zone: Place['zone'] | 'deck';
  seat: Seat | null;
  hidden: boolean;
  /** Position in its deck, hand or pile; decides which one is taken first. */
  order: number;
}

/**
 * Sorts a snapshot into places. While the hands are not dealt yet
 * (dealStage 'table' or 'pause') their cards still count as deck.
 */
export function placementOf(snapshot: TableSnapshot, handBefore?: Partial<Record<Seat, number>>): Placement {
  const cards = new Map<string, Wanted>();
  const table: string[] = [];
  const { play } = snapshot;
  let deckCount = snapshot.deckCount;

  const put = (card: TableCard, place: Place) => {
    if (!cards.has(card.id)) cards.set(card.id, { card, place });
  };

  // The played card belongs to nobody's hand any more, whatever the lists say
  if (play && play.phase !== 'capturing') {
    put(play.card, { zone: 'play', seat: play.seat, moving: play.phase === 'moving' });
  }

  for (const seat of SEATS) {
    const pile = snapshot.piles[seat];
    const marks = new Map(pile.scopaCards.map((card, nth) => [card.id, nth]));
    pile.cards.forEach((card, index) => {
      const nth = marks.get(card.id);
      put(card, nth === undefined ? { zone: 'pile', seat, index } : { zone: 'scopa', seat, index, nth });
    });
    pile.scopaCards.forEach((card, nth) => put(card, { zone: 'scopa', seat, index: pile.cards.length, nth }));
  }

  if (snapshot.trick) {
    const { lead, follow } = snapshot.trick;
    if (lead) put(lead.card, { zone: 'trick', seat: lead.seat, follows: false });
    if (follow) put(follow.card, { zone: 'trick', seat: follow.seat, follows: true });
  }

  for (const card of snapshot.table) {
    if (cards.has(card.id)) continue;
    put(card, { zone: 'table' });
    table.push(card.id);
  }

  if (snapshot.trump) {
    put(snapshot.trump, { zone: 'trump' });
    deckCount = Math.max(0, deckCount - 1);
  }

  const undealt = snapshot.dealStage === 'table' || snapshot.dealStage === 'pause';
  for (const seat of SEATS) {
    let hand = snapshot.hands[seat].filter((card) => !cards.has(card.id));
    if (undealt) {
      deckCount += hand.length;
      continue;
    }
    // The other player's hand online is a list of placeholders. While their
    // card is on its way, the list may still have one for it: drop the last.
    const before = handBefore?.[seat];
    if (
      play && play.phase !== 'capturing' && play.seat === seat && before !== undefined
      && hand.length >= before && hand.length > 0 && hand[hand.length - 1].hidden
    ) {
      hand = hand.slice(0, -1);
    }
    hand.forEach((card, slot) => put(card, { zone: 'hand', seat, slot, count: hand.length }));
  }

  return { cards, deckCount, table };
}

/**
 * Which physical card becomes which card of the snapshot; the rest is
 * anonymous deck. `first` is the seat that is dealt to first.
 */
export function matchCards(held: readonly Held[], placement: Placement, first: Seat = 'human'): Map<string, number> {
  const result = new Map<string, number>();
  const free = new Map(held.map((h) => [h.key, h]));
  const take = (id: string, h: Held) => {
    result.set(id, h.key);
    free.delete(h.key);
  };

  const byId = new Map(held.filter((h) => h.id !== null).map((h) => [h.id!, h]));
  const missing: Wanted[] = [];
  for (const wanted of placement.cards.values()) {
    const h = byId.get(wanted.card.id);
    if (h && free.has(h.key)) take(wanted.card.id, h);
    else missing.push(wanted);
  }
  if (missing.length === 0) return result;

  // Cards that lost their id (a placeholder got its face, or the other way round)
  const orphans = () => [...free.values()].filter((h) => h.id !== null);
  const highest = (list: Held[]) => list.reduce<Held | undefined>((a, b) => (!a || b.order > a.order ? b : a), undefined);
  const lowest = (list: Held[]) => list.reduce<Held | undefined>((a, b) => (!a || b.order < a.order ? b : a), undefined);
  const zoneIs = (...zones: Held['zone'][]) => (h: Held) => zones.includes(h.zone);
  const seatIs = (seat: Seat) => (h: Held) => h.seat === seat;

  const candidate = (place: Place): Held | undefined => {
    const lost = orphans();
    switch (place.zone) {
      case 'hand':
        return lowest(lost.filter(zoneIs('hand')).filter(seatIs(place.seat)));
      case 'play':
      case 'trick':
        return highest(lost.filter(zoneIs('hand', 'play')).filter(seatIs(place.seat)));
      case 'table':
        return highest(lost.filter(zoneIs('hand', 'play')).filter((h) => h.hidden));
      case 'pile':
      case 'scopa':
        return lowest(lost.filter(zoneIs('table', 'trick', 'play')))
          ?? lowest(lost.filter(zoneIs('pile', 'scopa')).filter(seatIs(place.seat)))
          ?? highest(lost.filter(zoneIs('hand')).filter((h) => h.hidden));
      case 'trump':
        return undefined;
    }
  };

  // Known faces choose before placeholders do
  missing.sort((a, b) => Number(a.card.hidden ?? false) - Number(b.card.hidden ?? false));
  const fromDeck: Wanted[] = [];
  for (const wanted of missing) {
    const h = candidate(wanted.place);
    if (h) take(wanted.card.id, h);
    else fromDeck.push(wanted);
  }
  // The rest comes off the top of the deck, or is whatever card is left over
  const deck = [...free.values()].filter((h) => h.id === null).sort((a, b) => b.order - a.order);
  for (const wanted of dealOrder(fromDeck, first)) {
    const h = deck.shift() ?? orphans()[0];
    if (h) take(wanted.card.id, h);
  }
  return result;
}

/**
 * The order in which cards leave the deck: the table first, then the hands
 * card by card, starting with `first`; Briscola's trump comes last.
 */
export function dealOrder<T extends { place: Place }>(cards: readonly T[], first: Seat): T[] {
  const rank = ({ place }: T): number => {
    if (place.zone === 'hand') return 100 + (place.slot - place.count) * 2 + (place.seat === first ? 0 : 1);
    if (place.zone === 'trump') return 200;
    return 0;
  };
  return cards
    .map((card, i) => ({ card, i }))
    .sort((a, b) => rank(a.card) - rank(b.card) || a.i - b.i)
    .map(({ card }) => card);
}
