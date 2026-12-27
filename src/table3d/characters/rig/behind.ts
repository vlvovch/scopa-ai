// A tail stays behind its owner. When he sits up again after a reach over the
// table, it is still in the air there, and swinging back it would go through his
// sleeve and come out of the waistcoat. So whatever is before it says how far to
// the front it may come.

import type { Vector3 } from 'three';
import type { RigBone } from './skeleton';

/** Something round between two joints. */
export interface Limb {
  from: RigBone;
  to: RigBone;
  r: number;
}

/** How far to the front (z, seat space) something as thick as `r` may be at a point, to be behind all of the limbs. */
export function behind(limbs: readonly Limb[], { x, y }: Vector3, r: number): number {
  let front = Infinity;
  for (const limb of limbs) {
    const a = limb.from.position, b = limb.to.position;
    const dx = b.x - a.x, dy = b.y - a.y;
    // The nearest place on the limb, as seen from the front
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const aside = (x - a.x - dx * t) ** 2 + (y - a.y - dy * t) ** 2, reach = r + limb.r;
    // A bowl that is open to the front, a little wider than both are round: what comes from the side is led behind the limb without a jerk
    front = Math.min(front, a.z + (b.z - a.z) * t - reach + aside / (2 * reach));
  }
  return front;
}
