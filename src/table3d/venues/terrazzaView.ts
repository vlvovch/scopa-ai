// The view from the terrace: where the moon, the sea and the strings of bulbs
// are. The set (photographed once) and the venue (live lights) both build on it.
//
// Only a low strip shows behind the table, so things are placed by where they
// appear in the picture: `u` is x / distance (the window's edge is near 0.57,
// a phone's near 0.21), `v` is height above the eye / distance (the horizon is
// at 0, the window's top edge near 0.16, the table's far edge near -0.2).

import type { FestoonString } from './kit/festoon';
import type { Random } from './kit/random';

export type Vec3 = [number, number, number];

/** Eye height of the viewer above the terrace, metres. */
export const TERRAZZA_EYE = 1.55;

/** How far below the eye the sea lies. The coast is a model, about a fifth of its real size, so that all of it fits in the set. */
export const SEA_DEPTH = 3.6;

/** The full moon, just risen, in the pink band opposite the sunset. */
export const MOON = { u: -0.176, v: 0.066 } as const;

export const seen = (u: number, v: number, z: number): Vec3 => [u * -z, TERRAZZA_EYE + v * -z, z];

/** A point of the sea's surface that is seen at (u, v), v < 0. Close to the horizon it stops at the end of the set. */
export function onSea(u: number, v: number): Vec3 {
  return seen(u, v, -Math.min(73, SEA_DEPTH / -v));
}

/** A point of the glittering path under the moon: dense and narrow at the horizon, loose and wide towards the shore. */
export function moonPath(random: Random): { u: number; v: number } {
  const v = -0.002 - 0.187 * Math.pow(random(), 1.35);
  const spread = random() + random() + random() - 1.5;
  return { u: MOON.u + spread * (0.011 + 0.32 * -v), v };
}

const WARM = [0xffbc66, 0xffc474, 0xffb65c];

/** Bulbs from pillar to pillar under the pergola, in two swags that hang lower at the sides. */
export const TERRAZZA_STRINGS: readonly FestoonString[] = [
  { from: [-2.3, 2.2, -4.3], to: [-0.1, 2.3, -4.1], sag: 0.24, hang: 'bulb', count: 9, size: 0.03, colors: WARM, strength: 2.4 },
  { from: [-0.1, 2.3, -4.1], to: [2.3, 2.2, -4.3], sag: 0.24, hang: 'bulb', count: 9, size: 0.03, colors: WARM, strength: 2.4 },
];
