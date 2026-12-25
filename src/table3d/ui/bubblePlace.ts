// Where the opponent's speech bubble hangs. Pure numbers.

import type { Point } from '../TableEngine';

export type BubbleSide = 'left' | 'right';

/**
 * Where the bubble's tail points: beside the mouth, in head radii from the
 * crown. Closer in an upright window, which has little room beside the head.
 */
const MOUTH = { x: 1.02, narrowX: 0.86, y: 1.25 };
/** A bubble with less room than this (px, its tail included) cannot be read. */
export const LEAST_ROOM = 124;
/** With less than this it would lie over the face: it changes sides, if there is room on the other one. */
const CRAMPED = 100;

/**
 * `side` is the one the line is on; null when it begins: on the right, unless
 * the opponent leans over there, to its pile, and leaves no room.
 */
export function bubblePlace(
  head: Point, radius: number, width: number, height: number, side: BubbleSide | null,
): Point & { side: BubbleSide; /** From the tail to the edge of the window. */ room: number } {
  const reach = radius * (width < height ? MOUTH.narrowX : MOUTH.x);
  const y = head.y + radius * MOUTH.y;
  const right = width - (head.x + reach);
  const left = head.x - reach;
  const [here, there] = side === 'left' ? [left, right] : [right, left];
  const changes = here < CRAMPED && there >= LEAST_ROOM;
  // If there is no room anywhere, it waits at the edge of the window
  if ((side === 'left') !== changes) {
    const room = Math.max(left, LEAST_ROOM);
    return { side: 'left', x: room, y, room };
  }
  const room = Math.max(right, LEAST_ROOM);
  return { side: 'right', x: width - room, y, room };
}

/** Something in the upper corners of the window. */
export interface Corner {
  left: number;
  right: number;
  bottom: number;
}

/** If nothing is in the way, the bubble's lower edge hangs this far below the mouth, and the tail's tip a little higher. */
const HANGS = 14;
const TIP = 12;
/** Between the bubble and what lies above it. */
const GAP = 5;
/** The tail as it is drawn: its height, and how far from its end the tip is. */
const TAIL = { height: 18, tip: 1 };

/**
 * How high the bubble hangs. The score and the buttons (`corners`) lie in the
 * upper corners: where the bubble would cover them it hangs lower, and its
 * tail points up to the mouth.
 */
export function bubbleHang(mouthY: number, bubble: { left: number; right: number; height: number }, corners: readonly Corner[]): {
  top: number;
  /** From the bubble's upper edge to the tail's. */
  tail: number;
  tailUp: boolean;
} {
  let top = Math.max(GAP, mouthY + HANGS - bubble.height);
  for (const corner of corners) {
    if (bubble.left < corner.right + GAP && bubble.right > corner.left - GAP) top = Math.max(top, corner.bottom + GAP);
  }
  const tip = mouthY + TIP - top;
  const tailUp = tip < bubble.height / 2;
  const tail = tailUp ? tip - TAIL.tip : tip + TAIL.tip - TAIL.height;
  return { top, tail: Math.max(1, Math.min(bubble.height - TAIL.height - 1, tail)), tailUp };
}
