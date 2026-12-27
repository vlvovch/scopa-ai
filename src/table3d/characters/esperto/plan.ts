// Esperto's measurements and bones. Seat space, except where noted.
//
// The body and the tail are modelled as straight tubes hanging down from
// their leading end (the head, the tip); SnakeSpine lays their bones along a
// curve every frame. The coil on the chair is modelled where it lies.

import type { Vec3 } from '../sculpt/sdf';
import type { BoneDef } from '../rig/skeleton';

/** Centre of the head at rest. Everything on the head is modelled around it. */
export const HEAD: Vec3 = [0, 3.14, 0.32];
/** The head bone enlarges all that hangs on it. */
export const HEAD_SIZE = 1.12;
/** Where the neck carries the head, from its centre. */
export const JOINT: Vec3 = [0, -0.3, -0.42];

export const EYE: { at: Vec3; radius: number } = { at: [0.5, 0.27, 0.68], radius: 0.325 };
const JAW: Vec3 = [0, -0.3, -0.28];
export const BROW: Vec3 = [0.5, 0.62, 0.9];
/** The glasses' bridge, and how far they can slide down the snout. */
export const GLASSES: { at: Vec3; slip: Vec3; ring: number; apart: number } = {
  at: [0, 0.01, 1.41], slip: [0, -0.17, 0.2], ring: 0.3, apart: 0.47,
};
/** The hat tips back about the rear of its brim; `brim` is where the tail takes hold of it. */
export const HAT: { hinge: Vec3; brim: Vec3 } = { hinge: [0.1, 0.62, -1.05], brim: [-1.18, 0.86, 0.3] };
export const TONGUE: Vec3 = [0, -0.4, 0.62];

/** How far down the neck the bow tie sits. */
export const TIE_AT = 0.62;

/** Distances of the bones from the leading end; the first lies just beyond it. */
export const BODY_AT = Array.from({ length: 19 }, (_, i) => (i - 1) * 0.3);
/** Long enough to go around the cards right before the player and still end out of sight, behind the table. */
export const TAIL_AT = Array.from({ length: 45 }, (_, i) => {
  const close = Math.min(i - 1, 25);
  return close * 0.12 + 0.0065 * Math.max(0, close) ** 2 + (i - 1 - close) * 0.55;
});
/** Where the straight tubes hang while they are modelled (their leading end). */
export const BODY_BIND: Vec3 = [0, 0, 0];
export const TAIL_BIND: Vec3 = [12, 0, 0];

export const COIL_BONES = 14;
/** The coil, from the end that disappears behind the body, once around and down. */
export function coilPoint(t: number): Vec3 {
  const turn = -0.75 + t * 8.1;
  const inward = Math.max(0, 1 - t * 7);
  const ring = 1.27 + 0.22 * t - 0.75 * inward * inward;
  // Higher on his right, so that the loop reads as a loop
  return [-0.05 + ring * Math.sin(turn), 0.2 - 0.55 * inward ** 2 - 1.05 * t ** 2.2 - 0.1 * Math.sin(turn), -0.98 - ring * Math.cos(turn)];
}

const ofHead = (p: Vec3): Vec3 => [p[0] + HEAD[0], p[1] + HEAD[1], p[2] + HEAD[2]];
const other = (p: Vec3): Vec3 => [-p[0], p[1], p[2]];
const onHead = (name: string, at: Vec3, parent = 'head', r = 0.3): BoneDef => ({ name, parent, at: ofHead(at), r });
const chain = (name: string, at: number[], bind: Vec3): BoneDef[] =>
  at.map((d, i) => ({ name: `${name}${i}`, parent: 'root', at: [bind[0], bind[1] - d, bind[2]] }));

export const BONES: BoneDef[] = [
  { name: 'root', parent: null, at: [0, 0, 0] },
  ...chain('body', BODY_AT, BODY_BIND),
  ...chain('tail', TAIL_AT, TAIL_BIND),
  ...Array.from({ length: COIL_BONES }, (_, i): BoneDef => ({ name: `coil${i}`, parent: 'root', at: coilPoint(i / (COIL_BONES - 1)) })),
  { name: 'tie', parent: 'root', at: [BODY_BIND[0], BODY_BIND[1] - TIE_AT, BODY_BIND[2]] },
  onHead('head', JOINT, 'root'),
  onHead('jaw', JAW),
  onHead('lidUpL', EYE.at), onHead('lidUpR', other(EYE.at)),
  onHead('lidLowL', EYE.at), onHead('lidLowR', other(EYE.at)),
  onHead('browL', BROW), onHead('browR', other(BROW)),
  onHead('glasses', GLASSES.at),
  onHead('hat', HAT.hinge),
  onHead('tongue0', TONGUE), onHead('tongue1', [0, TONGUE[1], TONGUE[2] + 0.3], 'tongue0', 0.1), onHead('tongue2', [0, TONGUE[1], TONGUE[2] + 0.6], 'tongue1', 0.1),
];
