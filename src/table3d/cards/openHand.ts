// Watch mode: the opponent's cards lie open, so in its fan they face the
// player and not their owner. The hand that plays one of them moves as ever;
// the half turn it would give the card is taken out of the movement bit by
// bit, so that nothing flips.

import { type Quaternion, Vector3 } from 'three';

const normal = new Vector3();
const top = new Vector3();

/** How far a card is turned about the vertical axis, 0..2 pi; pi = away from the player. It may also lie flat. */
export function turnOf(quaternion: Quaternion): number {
  normal.set(0, 0, 1).applyQuaternion(quaternion);
  // Lying, only its top edge tells
  top.set(0, 1, 0).applyQuaternion(quaternion);
  return Math.atan2(top.x - normal.x, top.z - normal.z) + Math.PI;
}

/** The turn about its own long axis an open card gets on top of the hand's; `from`: turnOf() in the fan, `share`: 0 = still there .. 1 = on the table. */
export const openTurn = (quaternion: Quaternion, from: number, yaw: number, share: number): number =>
  (from - Math.PI) * (1 - share) + yaw * share - turnOf(quaternion);
