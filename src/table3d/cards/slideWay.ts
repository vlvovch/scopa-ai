// Where the opponent puts a card down that it then pushes into its place: on
// its own side, and so that it does not scrape over cards that lie there.
// Pure numbers in the plane of the table (x, z), world space.

import { CARD_H, CARD_W } from '../space';
import type { Point } from './gatherPath';

/** Where the arm is at ease; nothing is put down further back than BACK or further to its left than ACROSS. */
const EASE_X = -0.65;
const BACK = -2.55;
const ACROSS = 0.3;
/** Shorter than this it would be no push, longer no arm would do it. */
const LEAST = 0.8;
const MOST = 3.4;
const SLACK = 0.04;
/** It comes down turned a little, and not right beside a scopa: so far from it, for scale 1. */
const ASKEW = 0.25;
/** The hand that holds the fan rests on the cloth behind this z, to the right of ACROSS. */
const HAND = -2.55;
const STEPS = 14;
/** No more than this of a card that is going to be taken may be under it at first. */
const HIDDEN = 0.2;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * `lying`: the cards on the table, drawn at `scale`; `vary`: -1..1, so that it is not always the same spot; `hand`: another
 * hand holds the fan, and no card goes under it; `taking`: until it is pushed, the player still has to see which cards it
 * takes; `across`: the cards of scopas, which stick out of a pile. Null if there is no free way.
 */
export function slideFrom(
  target: Point, lying: readonly Point[], scale: number, vary: number, hand = false, taking = false, across: readonly Point[] = [],
): Point | null {
  const touches = (a: Point, b: Point) => Math.abs(a.x - b.x) < (CARD_W + SLACK) * scale && Math.abs(a.z - b.z) < (CARD_H + SLACK) * scale;
  /** The card of a scopa lies crosswise. */
  const meets = (scopa: Point, x: number, z: number, room = 0) => Math.max(Math.abs(scopa.x - x), Math.abs(scopa.z - z)) < ((CARD_W + CARD_H) / 2 + room) * scale;
  /** Share of a card that one at x, z lies on. */
  const hidden = (card: Point, x: number, z: number) =>
    Math.max(0, 1 - Math.abs(card.x - x) / (CARD_W * scale)) * Math.max(0, 1 - Math.abs(card.z - z) / (CARD_H * scale));
  // What it comes to lie on in the end it may well go over
  const others = lying.filter((card) => !touches(card, target));
  const ease = Math.min(mix(target.x, EASE_X, 0.45) + 0.25 * vary, ACROSS);
  const at = { x: 0, z: 0 };
  for (const back of [1.75, 1.3, 0.6, 0]) {
    const z = Math.max(BACK, target.z - back);
    for (const x of [ease, mix(target.x, ease, 0.5), target.x + (target.x > EASE_X ? -1.2 : 1.2), target.x + 0.2 * vary]) {
      const length = Math.hypot(target.x - x, target.z - z);
      if (length < LEAST || length > MOST || (taking && lying.some((card) => hidden(card, x, z) > HIDDEN))) continue;
      if (across.some((scopa) => meets(scopa, x, z, ASKEW))) continue;
      let free = true;
      for (let i = 0; i < STEPS && free; i++) {
        at.x = mix(x, target.x, i / STEPS);
        at.z = mix(z, target.z, i / STEPS);
        free = !others.some((card) => touches(card, at)) && !across.some((scopa) => meets(scopa, at.x, at.z))
          && !(hand && at.x > ACROSS && at.z - (CARD_H / 2) * scale < HAND);
      }
      if (free) return { x, z };
    }
  }
  return null;
}
