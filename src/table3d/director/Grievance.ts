// How it takes losing the card it has just laid down. A greedy player does
// that two or three times in a round, so it must not be the same scene every
// time: the first is a pity, the second an outrage, and the great collapse is
// kept for a loss that hurts, once in a match. Whoever has been through that
// knows the player, and has little more than a shrug left.

import type { Act, TableCard, TableSnapshot } from '../contract';

export type Grief = Extract<Act, 'oppBigCapture' | 'robbed' | 'robbedAgain' | 'robbedDespair' | 'resigned'>;

export interface Loss {
  /** Counts the cards taken like this in the round, this one included. */
  times: number;
  game: TableSnapshot['game'];
  card: TableCard;
  /** Much else went with it. */
  big: boolean;
  /** -1..1: how far the opponent is ahead (Fortune.ts, leadOf). */
  lead: number;
}

/** Behind by this much, every card counts. */
const TRAILING = -0.12;

/** Coins and sevens are what is counted in Scopa; in Briscola only aces and threes are worth stealing. */
export const hurts = ({ game, card, big, lead }: Loss): boolean =>
  big || lead < TRAILING || game === 'briscola' || card.suit === 'coins' || card.value === 7;

export class Grievance {
  /** The collapse of this match has been seen. */
  private collapsed = false;
  private last: Grief | null = null;

  /** What this loss calls for. Nothing is remembered until it is shown(). */
  answer(loss: Loss): Grief {
    const { times, big } = loss;
    if (times <= 1) return big ? 'oppBigCapture' : 'robbed';
    if (times === 2) return 'robbedAgain';
    if (!this.collapsed && hurts(loss)) return 'robbedDespair';
    if (times === 3 && !this.collapsed) return 'robbed';
    return this.last === 'resigned' ? 'robbedAgain' : 'resigned';
  }

  shown(act: Act): void {
    if (act === 'robbedDespair') this.collapsed = true;
    if (act === 'robbed' || act === 'robbedAgain' || act === 'robbedDespair' || act === 'resigned') this.last = act;
  }

  /** A new match, or somebody else. */
  clear(): void {
    this.collapsed = false;
    this.last = null;
  }
}
