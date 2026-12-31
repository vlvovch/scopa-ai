// What happened between two snapshots. Pure, and free of three.js.
//
// Steps can be missing between two snapshots (instant speed, a tab that was
// in the background, a jump from the 2D view), so every event is worked out
// from where the cards are now and were before, not from the animation
// phases alone. Each happening is reported exactly once.

import type { Seat, TableCard, TableEvent, TableSnapshot } from '../contract';
import { SEATS } from '../contract';

const SETTE_BELLO = 'coins-7';
export const isSetteBello = (card: TableCard) => card.id === SETTE_BELLO;

/** Points of a card in Briscola (the same as games/briscola/constants.ts; events.test.ts compares them). */
export const TRICK_POINTS: Partial<Record<number, number>> = { 1: 11, 3: 10, 10: 4, 9: 3, 8: 2 };

const pointsOf = (cards: readonly TableCard[]) => cards.reduce((sum, card) => sum + (TRICK_POINTS[card.value] ?? 0), 0);

/** How much a capture in Scopa is worth being happy about; 1 and more is a good one. */
export function captureValue(cards: readonly TableCard[]): number {
  let value = Math.max(0, cards.length - 2) * 0.25;
  for (const card of cards) {
    if (card.id === SETTE_BELLO) value += 1;
    else if (card.value === 7) value += 0.45;
    else if (card.suit === 'coins') value += 0.25;
    else if (card.value === 6 || card.value === 1) value += 0.1;
  }
  return value;
}

const without = (cards: readonly TableCard[], known: readonly TableCard[]) => {
  const ids = new Set(known.map((card) => card.id));
  return cards.filter((card) => !ids.has(card.id));
};

/** The card has left the hand: its flight has begun, or it is over. */
const isUnderWay = (snapshot: TableSnapshot, cardId: string) =>
  snapshot.play?.card.id === cardId && snapshot.play.phase !== 'reveal';

/** The last card of the round has been played. On its way it is still listed in the hand it came from. */
export const isLastMove = (snapshot: TableSnapshot) =>
  snapshot.deckCount === 0 && SEATS.every((seat) => snapshot.hands[seat].every((card) => isUnderWay(snapshot, card.id)));

/** Cards that are neither in a hand nor in the deck, with who brought them there where that is known. */
function playedCards(prev: TableSnapshot, next: TableSnapshot): Array<{ seat: Seat; card: TableCard }> {
  const played: Array<{ seat: Seat; card: TableCard }> = [];
  const report = (seat: Seat, card: TableCard) => {
    if (isUnderWay(prev, card.id) || played.some((entry) => entry.card.id === card.id)) return;
    played.push({ seat, card });
  };
  if (next.play && next.play.phase !== 'reveal') report(next.play.seat, next.play.card);

  if (next.game === 'briscola') {
    const before = [prev.trick?.lead?.card.id, prev.trick?.follow?.card.id];
    for (const entry of [next.trick?.lead, next.trick?.follow]) {
      if (entry && !before.includes(entry.card.id)) report(entry.seat, entry.card);
    }
    return played;
  }

  const known = [...prev.table, ...prev.piles.human.cards, ...prev.piles.cpu.cards];
  for (const card of without([...next.table, ...next.piles.human.cards, ...next.piles.cpu.cards], known)) {
    const holder = SEATS.find((seat) => prev.hands[seat].some((held) => held.id === card.id))
      // The other player's cards are placeholders until played (multiplayer)
      ?? SEATS.find((seat) => prev.turn === seat && prev.hands[seat].some((held) => held.hidden));
    if (holder) report(holder, card);
  }
  return played;
}

/** Whether new cards in a pile were captured, or are the leftovers the last taker gets. */
function isCapture(taken: readonly TableCard[], prev: TableSnapshot, next: TableSnapshot): boolean {
  if (without(taken, prev.table).length === 0) return false; // all of them lay there: leftovers
  if (next.phase !== 'roundEnd') return true;
  // Last card and leftovers in one step: a card that took something was put
  // on the pile first, one that was only laid down comes after the others.
  return taken.length > 1 && without(taken.slice(0, 1), prev.table).length === 1;
}

function scopaEvents(prev: TableSnapshot, next: TableSnapshot): TableEvent[] {
  const events: TableEvent[] = [];
  for (const seat of SEATS) {
    const taken = without(next.piles[seat].cards, prev.piles[seat].cards);
    if (isCapture(taken, prev, next)) events.push({ type: 'capture', seat, cards: taken, value: captureValue(taken) });
    if (taken.some((card) => card.id === SETTE_BELLO)) events.push({ type: 'setteBello', seat });
    if (next.piles[seat].scopaCards.length > prev.piles[seat].scopaCards.length) events.push({ type: 'scopa', seat });
  }
  return events;
}

function trickEvents(prev: TableSnapshot, next: TableSnapshot): TableEvent[] {
  const decided = next.trick;
  if (decided?.winner && decided.lead && decided.follow) {
    const alreadyDecided = prev.trick?.winner && prev.trick.lead?.card.id === decided.lead.card.id;
    if (alreadyDecided) return [];
    const cards = [decided.lead.card, decided.follow.card];
    return [{ type: 'trickWon', seat: decided.winner, points: pointsOf(cards), cards }];
  }
  if (prev.trick?.winner) return []; // reported when it was decided
  for (const seat of SEATS) {
    const taken = without(next.piles[seat].cards, prev.piles[seat].cards);
    if (taken.length > 0) return [{ type: 'trickWon', seat, points: pointsOf(taken), cards: taken }];
  }
  return [];
}

export function diffSnapshots(prev: TableSnapshot | null, next: TableSnapshot): TableEvent[] {
  // Joining a round that is already under way (page reload) is not news.
  if (!prev) return next.phase === 'dealing' ? [{ type: 'roundStart' }] : [];

  const events: TableEvent[] = [];
  const newRound = prev.roundKey !== next.roundKey || prev.game !== next.game;

  if (newRound) {
    events.push({ type: 'roundStart' });
    if (next.phase === 'playing') events.push({ type: 'handsDealt' });
  } else {
    for (const { seat, card } of playedCards(prev, next)) events.push({ type: 'cardPlayed', seat, card });
    events.push(...(next.game === 'scopa' ? scopaEvents(prev, next) : trickEvents(prev, next)));
    const dealtHands = prev.dealStage === 'hands' && next.dealStage === null;
    // Without a dealing stage: at least two new cards. A single one is Briscola's draw.
    const appeared = next.phase === 'playing' && prev.dealStage === null
      && SEATS.some((seat) => next.hands[seat].length - prev.hands[seat].length >= 2);
    if (dealtHands || appeared) events.push({ type: 'handsDealt' });
  }

  if (prev.thinking !== next.thinking) {
    if (prev.thinking) events.push({ type: 'thinking', seat: prev.thinking, on: false });
    if (next.thinking) events.push({ type: 'thinking', seat: next.thinking, on: true });
  }
  if (next.turn && (next.turn !== prev.turn || newRound)) events.push({ type: 'turn', seat: next.turn });

  if (next.roundResult && (!prev.roundResult || newRound)) {
    // The end of the match outshines the end of its last round.
    const { winner, matchWinner } = next.roundResult;
    events.push(matchWinner ? { type: 'matchEnd', winner: matchWinner } : { type: 'roundEnd', winner });
  }
  return events;
}
