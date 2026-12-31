// The story between the moves: who took whose card, and what lies on the
// table for whom. diffSnapshots() compares two moments; this remembers the
// moves before, and says what the last one means to either side.
//
// Pure, and blind to what the players hold: openTable() leaves the hands
// out, so nothing decided here can give a hidden card away.

import type { Seat, Suit, TableCard, TableEvent, TableSnapshot } from '../contract';
import { otherSeat } from '../contract';
import { TRICK_POINTS } from './events';

/** What both players can see. */
export type OpenTable =
  & Pick<TableSnapshot, 'game' | 'roundKey' | 'phase' | 'turn' | 'deckCount' | 'trump' | 'table' | 'trick' | 'piles'>
  & { trumpSuit: Suit | null; held: Record<Seat, number> };

export function openTable(snapshot: TableSnapshot): OpenTable {
  const { game, roundKey, phase, turn, deckCount, trump, table, trick, piles, hands } = snapshot;
  const trumpSuit = snapshot.trumpSuit ?? trump?.suit ?? null;
  return { game, roundKey, phase, turn, deckCount, trump, trumpSuit, table, trick, piles, held: { human: hands.human.length, cpu: hands.cpu.length } };
}

/** What lies there for the other side to take. */
export type Stake = 'scopa' | 'setteBello' | 'seven' | 'points';

/** `seat` is always the one it happens to, unless it says otherwise. */
export type Beat =
  /** The other side took what `seat` had just put on the table; `times` in this round. */
  | { type: 'robbed'; seat: Seat; card: TableCard; times: number }
  /** `seat` had to leave something; the other side is choosing now. `cardId`: the card to worry about. */
  | { type: 'danger'; seat: Seat; stake: Stake; cardId: string }
  /** The other side has moved, and the danger is over. */
  | { type: 'spared'; seat: Seat; stake: Stake }
  /** Briscola: `seat` lost a trick that was worth something by a single rank. */
  | { type: 'byAHair'; seat: Seat }
  /**
   * A card nobody overlooks has come to lie on the table: the sette bello, or
   * in Briscola the ace or the three of trumps. `seat`: who played it, null:
   * it came with the deal. Not told of a card that was taken with, nor of a
   * three that was thrown under the ace.
   */
  | { type: 'noted'; seat: Seat | null; card: TableCard };

const SETTE_BELLO = 'coins-7';
/** Cards worth being sorry for in Briscola: aces and threes. */
export const RICH = 10;
/** Briscola's ranks, the strongest first. */
const RANKS: readonly number[] = [1, 3, 10, 9, 8, 7, 6, 5, 4, 2];
const pointsOf = (card: TableCard) => TRICK_POINTS[card.value] ?? 0;
const known = (card: TableCard) => !card.hidden;

/** Whether one more card could clear the table for a scopa, as far as anybody can tell. */
export function scopaPossible({ table, piles, held, deckCount, turn }: OpenTable): boolean {
  const sum = table.reduce((total, card) => total + card.value, 0);
  if (table.length === 0 || sum > 10 || !turn) return false;
  // The very last card of a round makes no scopa
  if (deckCount === 0 && held[turn] === 1 && held[otherSeat(turn)] === 0) return false;
  // Have all four that could do it been played?
  const seen = [...table, ...piles.human.cards, ...piles.cpu.cards].filter((card) => known(card) && card.value === sum);
  return seen.length < 4;
}

const fresh = (): Record<Seat, number> => ({ human: 0, cpu: 0 });

export class Plot {
  private roundKey: string | null = null;
  private readonly robberies = fresh();
  /** Cards that have left a hand and may still take something. */
  private played: Partial<Record<Seat, TableCard>> = {};
  /** Laid down in the last move, for the other side to take. */
  private laid: { seat: Seat; card: TableCard } | null = null;
  private danger: Extract<Beat, { type: 'danger' }> | null = null;

  /** The danger `seat` is in right now. */
  dangerFor(seat: Seat): Extract<Beat, { type: 'danger' }> | null {
    return this.danger?.seat === seat ? this.danger : null;
  }

  /** What the events up to this moment mean. `table` is the table after them. */
  read(table: OpenTable, events: readonly TableEvent[]): Beat[] {
    if (table.roundKey !== this.roundKey) this.begin(table.roundKey);
    const beats: Beat[] = [];
    for (const event of events) {
      if (event.type === 'cardPlayed') this.played[event.seat] = event.card;
      else if (event.type === 'capture') beats.push(...this.taken(event.seat, event.cards, events, table));
      else if (event.type === 'trickWon') beats.push(...this.decided(event.seat, table));
    }
    beats.push(...(table.game === 'scopa' ? this.laidDown(table) : this.trumpsPlayed(table)));
    if (events.some((event) => event.type === 'roundStart')) beats.push(...this.dealt(table));
    if (events.some((event) => event.type === 'turn')) beats.push(...this.look(table));
    return beats;
  }

  /** Nobody watched for a while: no old stories. */
  forget(): void {
    this.played = {};
    this.laid = null;
    this.danger = null;
  }

  private begin(roundKey: string): void {
    this.roundKey = roundKey;
    this.robberies.human = this.robberies.cpu = 0;
    this.forget();
  }

  private rob(seat: Seat, card: TableCard): Beat {
    this.robberies[seat] += 1;
    return { type: 'robbed', seat, card, times: this.robberies[seat] };
  }

  /** The danger has passed, or has come true: then there are louder things to react to. */
  private resolve(mover: Seat, cameTrue: boolean): Beat[] {
    const { danger } = this;
    if (!danger || danger.seat === mover) return [];
    this.danger = null;
    return cameTrue ? [] : [{ type: 'spared', seat: danger.seat, stake: danger.stake }];
  }

  /** The first cards of a round: is there one that nobody overlooks? */
  private dealt({ game, table, trump, piles }: OpenTable): Beat[] {
    // Somebody who joins a round while new hands are dealt has not seen it begin
    if (piles.human.cards.length || piles.cpu.cards.length) return [];
    const card = game === 'scopa' ? table.find(({ id }) => id === SETTE_BELLO) : trump && pointsOf(trump) >= RICH ? trump : null;
    return card ? [{ type: 'noted', seat: null, card }] : [];
  }

  // -- Scopa ------------------------------------------------------------------

  private taken(seat: Seat, cards: readonly TableCard[], events: readonly TableEvent[], { phase }: OpenTable): Beat[] {
    const other = otherSeat(seat);
    const has = (card: TableCard | undefined) => !!card && cards.some(({ id }) => id === card.id);
    // Usually it has been lying there; at instant speed both moves can come at once
    const loot = this.laid?.seat === other ? this.laid.card : this.played[other];
    // With the last card of a round the leftovers may come along: then only an equal card is sure to have been taken
    const sure = phase !== 'roundEnd' || this.played[seat]?.value === loot?.value;
    const beats = sure && has(loot) ? [this.rob(other, loot!)] : [];
    const stake = this.danger?.stake;
    const cameTrue = stake === 'scopa'
      ? events.some((event) => event.type === 'scopa' && event.seat === seat)
      : cards.some((card) => card.id === this.danger?.cardId);
    beats.push(...this.resolve(seat, cameTrue));
    this.played = {};
    this.laid = null;
    return beats;
  }

  /** Has a played card come to lie on the table? */
  private laidDown(table: OpenTable): Beat[] {
    const beats: Beat[] = [];
    for (const seat of ['human', 'cpu'] as const) {
      const card = this.played[seat];
      if (!card || !table.table.some(({ id }) => id === card.id)) continue;
      delete this.played[seat];
      this.laid = { seat, card };
      beats.push(...this.resolve(seat, false));
      if (card.id === SETTE_BELLO) beats.push({ type: 'noted', seat, card });
    }
    return beats;
  }

  /** A new turn: what lies there for whoever has it? */
  private look(table: OpenTable): Beat[] {
    const { turn } = table;
    if (!turn) return [];
    const seat = otherSeat(turn);
    const found = table.game === 'scopa' ? this.scopaStake(table) : this.trickStake(table, seat);
    this.danger = found && { type: 'danger', seat, ...found };
    return this.danger ? [this.danger] : [];
  }

  private scopaStake({ table, ...rest }: OpenTable): { stake: Stake; cardId: string } | null {
    const laid = this.laid && table.find(({ id }) => id === this.laid!.card.id);
    if (scopaPossible({ table, ...rest })) return { stake: 'scopa', cardId: (laid ?? table[0]).id };
    if (table.some(({ id }) => id === SETTE_BELLO)) return { stake: 'setteBello', cardId: SETTE_BELLO };
    // The other sevens count for the primiera; one that has been lying there is old news
    return laid?.value === 7 ? { stake: 'seven', cardId: laid.id } : null;
  }

  // -- Briscola -----------------------------------------------------------------

  /** An ace or a three has been led, and a trump could take it. */
  private trickStake({ trick, trumpSuit }: OpenTable, seat: Seat): { stake: Stake; cardId: string } | null {
    const lead = trick?.lead;
    if (!lead || trick.follow || lead.seat !== seat || pointsOf(lead.card) < RICH || lead.card.suit === trumpSuit) return null;
    return { stake: 'points', cardId: lead.card.id };
  }

  /** The ace or the three of trumps, once it lies there. */
  private trumpsPlayed({ trick, trumpSuit }: OpenTable): Beat[] {
    const [lead, follow] = [trick?.lead, trick?.follow];
    const beats: Beat[] = [];
    for (const [mine, other] of [[lead, follow], [follow, lead]]) {
      if (!mine || this.played[mine.seat]?.id !== mine.card.id) continue;
      delete this.played[mine.seat];
      if (mine.card.suit !== trumpSuit || pointsOf(mine.card) < RICH) continue;
      if (other?.card.suit === mine.card.suit && RANKS.indexOf(other.card.value) < RANKS.indexOf(mine.card.value)) continue;
      beats.push({ type: 'noted', seat: mine.seat, card: mine.card });
    }
    return beats;
  }

  private decided(winner: Seat, { trick }: OpenTable): Beat[] {
    const loser = otherSeat(winner);
    const beats = this.resolve(winner, true);
    // The one who led an ace has got it home
    beats.push(...this.resolve(loser, false));
    if (!trick?.lead || !trick.follow || trick.winner !== winner) return beats;
    const [won, lost] = trick.lead.seat === winner ? [trick.lead.card, trick.follow.card] : [trick.follow.card, trick.lead.card];
    // Another suit beats the one that was led only if it is trump
    if (won.suit !== lost.suit && trick.follow.seat === winner && pointsOf(lost) >= RICH && pointsOf(won) < RICH) beats.push(this.rob(loser, lost));
    else if (won.suit === lost.suit && RANKS.indexOf(lost.value) - RANKS.indexOf(won.value) === 1 && pointsOf(won) + pointsOf(lost) >= 4) {
      beats.push({ type: 'byAHair', seat: loser });
    }
    return beats;
  }
}
