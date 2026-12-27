// Whose turn it is, in words: what the overlay writes beside the hand, and
// what a screen reader hears of it. Both games, so it goes by the snapshot
// alone, like the figure across the table: "is thinking" stands there exactly
// as long as it thinks, and no longer than until its hand begins to move.

import type { Seat, TableSnapshot } from '../contract';
import { TURN_MS_3D } from '../timing';

/** Who is at the table: the viewer against a bot, a language model (which takes its time) or a person online; or two that are watched. */
export type Company = 'bot' | 'model' | 'person' | 'watched';

export interface Said {
  what: 'yours' | 'thinks' | 'plays' | 'turn' | 'takes' | 'over';
  seat: Seat;
}

/** `heard`: a screen reader says it: it concerns the player, or somebody has been taking their time. */
export type Shown = Said & { heard: boolean };

/** A bot that makes up its mind within so many milliseconds just plays, when the game is set to be fast: nobody can read the other text in that time. */
const AT_ONCE = 900;
/** With the animations off a bot's whole move takes less than that: what does not last is not written at all. */
const INSTANT = 0.05;
const LASTS = 150;
/** Whoever takes longer than that over a move is worth a word to a screen reader. */
const STANDS = 2500;

const same = (a: Said | null, b: Said | null) => a?.what === b?.what && a?.seat === b?.seat;

/** What there is to say about this moment. `last`: what was said before it. */
export function saidOf(snapshot: TableSnapshot, company: Company, last: Said | null): Said | null {
  const { game, phase, dealStage, trick, play, turn, thinking, canAct } = snapshot;
  if (phase === 'roundEnd') return game === 'briscola' ? { what: 'over', seat: 'cpu' } : null;
  if (phase !== 'playing' || dealStage) return null;
  if (trick?.winner) return { what: 'takes', seat: trick.winner };
  if (canAct) return { what: 'yours', seat: 'human' };
  // A move lasts until its cards are away, whoever is next by then
  const seat = play?.seat ?? turn;
  // The trick is being carried off
  if (!seat) return last?.what === 'takes' ? last : null;
  if (company === 'watched') return { what: 'turn', seat };
  if (company === 'person') return seat === 'human' ? null : { what: 'turn', seat };
  // The player's own card on its way, or a scopa being celebrated: there is nothing to say
  if (seat === 'human' || !(play || thinking === seat)) return null;
  return { what: play ? 'plays' : 'thinks', seat };
}

/** Says it at the right time: nothing flashes up, and nothing comes before the cards do. */
export class TurnTeller {
  private last: Said | null = null;
  private since = 0;
  private wanted: Said | null = null;
  private wantedSince = 0;
  private shown: Shown | null = null;
  private shownSince = 0;
  /** The card that was being brought to the table a moment ago. */
  private inPlay: string | null = null;
  /** The trick is won by a card that has yet to get there. */
  private flies = false;
  /** When to look again, although nothing has happened; Infinity = no need to. */
  next = Infinity;

  /** `speed`: the multiplier of all durations. The same object as long as nothing changes. */
  update(now: number, snapshot: TableSnapshot, company: Company, speed: number): Shown | null {
    const said = saidOf(snapshot, company, this.last);
    if (!same(said, this.last)) {
      this.last = said;
      this.since = now;
      // A bot's card has been brought step by step, and lies. One of the player's still has to fly, and so does the
      // answer of a person online: only what that person leads with is brought like a bot's
      this.flies = said?.what === 'takes' && snapshot.trick?.follow?.card.id !== this.inPlay;
    }
    this.inPlay = snapshot.play?.card.id ?? null;

    this.next = Infinity;
    const wanted = this.soon(now, said, speed, company);
    if (!same(wanted, this.wanted)) {
      this.wanted = wanted;
      this.wantedSince = now;
    }
    const waits = speed <= INSTANT && !same(wanted, this.shown) ? this.wantedSince + LASTS : 0;
    if (waits > now) {
      this.next = Math.min(this.next, waits);
      return this.shown;
    }
    if (!same(wanted, this.shown)) this.shownSince = now;
    const waited = wanted?.what === 'thinks' || wanted?.what === 'turn';
    if (waited && now < this.shownSince + STANDS) this.next = Math.min(this.next, this.shownSince + STANDS);
    const heard = !!wanted && (waited ? now >= this.shownSince + STANDS : wanted.what !== 'plays');
    if (!same(wanted, this.shown) || (wanted && this.shown?.heard !== heard)) this.shown = wanted && { ...wanted, heard };
    return this.shown;
  }

  private soon(now: number, said: Said | null, speed: number, company: Company): Said | null {
    const until = (ms: number) => {
      const at = this.since + ms;
      if (now >= at) return false;
      this.next = at;
      return true;
    };
    // Not a language model: that needs longer, and the text would be wrong first and right later
    if (said?.what === 'thinks' && company === 'bot' && speed < 1 && until(AT_ONCE)) return { ...said, what: 'plays' };
    if (said?.what === 'takes' && this.flies && until(TURN_MS_3D.playerMove * speed)) return this.wanted?.what === 'turn' ? this.wanted : null;
    return said;
  }
}
