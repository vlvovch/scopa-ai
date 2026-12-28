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
/** And so does one that takes others, if it is not the player's own: it is seen first, then those (CardTable.claims), and only then it lies on them. */
const TAKING_MS: Record<PlayManner, number> = { lay: 250, slide: 400, toss: 250, snap: 250, show: 400 };

let longer = 0;

/** From the table, as a card leaves a hand: how it is brought down, and whether it is shown first and takes others. Holds until the next one. */
export function playsIn(manner: PlayManner, taking = false): void {
  longer = (taking ? TAKING_MS : LONGER_MS)[manner] ?? 0;
}

/** `TURN_MS_3D.move` for the card that is being played now. Ask when the step begins, not before. */
export const moveMs = (): number => TURN_MS_3D.move + longer;
