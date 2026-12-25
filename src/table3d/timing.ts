// How long each step of a turn takes in the 3D view (milliseconds at normal
// speed). The games run their turn timers with these instead of the 2D
// ones, and the 3D view animates to the same numbers, so both stay in step.
// Everything is scaled by the player's animation speed (SPEED_MULTIPLIER).

import type { PlayManner } from './characters/Character';

export const TURN_MS_3D = {
  /** A bot takes a card out of its fan ... */
  reveal: 600,
  /** ... and brings it to the table: one gesture, usually. See moveMs(). */
  move: 600,
  /** Taken cards are gathered and carried to the pile (Scopa). */
  capture: 1400,
  /** The player's own card travels to the table before it takes cards (Scopa). */
  playerMove: 480,
  /** Briscola: both cards lie on the table before the winner takes them. */
  trickVisible: 1150,
  /** Briscola: new cards are drawn after the trick is carried off. */
  draw: 900,
  /** Round start: the table cards, a breath, then the hands. */
  dealTable: 1100,
  dealPause: 300,
  dealHands: 1500,
  /** From the last card of a round to its summary: time for the opponent to react. */
  roundEnd: 2600,
} as const;

/** A card that is held up to be seen, or pushed into place, takes longer than one that is just laid down. */
const LONGER_MS: Partial<Record<PlayManner, number>> = { slide: 150, show: 300 };

let manner: PlayManner = 'lay';

/** From the table, as a card leaves a hand: how it is brought down. Holds until the next one. */
export function playsIn(next: PlayManner): void {
  manner = next;
}

/** `TURN_MS_3D.move` for the card that is being played now. Ask when the step begins, not before. */
export const moveMs = (): number => TURN_MS_3D.move + (LONGER_MS[manner] ?? 0);
