// GPT's head: a white face of clear planes on a skull that is flat on top and
// square at its corners, all of one piece like the body of a car. Along the
// middle of the skull lie the black keys of a piano, in twos and threes, from
// the forehead to the back. Bars across the head with white between them:
// one black field up there, whatever its outline, is hair as soon as he bows.

import { androidHead, type HeadLook } from '../android/AndroidHead';
import { faceSolid, plateRegion, type FaceShape } from '../android/faceForm';
import { box, halfSpace, slab, type Shape, type Vec3 } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { SurfaceProbe } from '../sculpt/place';
import { BLACK, JOINT, MINT, STEEL, WHITE } from './body';

const FEATURES: FaceShape = {
  width: 1.05, jaw: 1.32, square: 1.14, chin: 1.25, chinOut: 0.03, cheekbones: 1.25, cheeks: -0.05, browRidge: 1,
  nose: { out: 1.12, width: 1.05, tip: -0.01, bridge: 1.55 },
  lips: { width: 1, upper: 0.5, lower: 0.6 },
  eyes: { width: 0.9, height: 0.9, tilt: 0.5, peak: 0.2, lids: -0.01 },
};

/** The face mostly lies in the shade: a little warmer than the body, or it would look grey. */
const SKIN = { ...WHITE, color: 0xe5e3dc, scatter: 0.3 };

/** Planes cut from the skull: the light breaks along straight lines. Flat on top, at its corners, and above the forehead, where the keys begin. */
const FACETS = halfSpace([0, 1, -0.07], [0, 0.975, 0]).keep(0.05,
  halfSpace([0.72, 0.69, 0.03], [0.53, 0.77, -0.1]).mirrored(),
  halfSpace([0, 0.74, 0.67], [0, 0.835, 0.56]),
);
/** Face and skull have one form, so where the faceplate ends nothing shows but a fine line. An edge across the forehead would be a cap, even white on white. */
const skull = (shape: FaceShape): Shape => faceSolid(shape).keep(0.03, FACETS);
const PLATE = plateRegion();

/** Half the length of a key along the head, and the radius of its corners. */
export const KEY = { along: 0.057, round: 0.02 } as const;
/** Middle of each key, in units over the surface from the start of the row, and half its width: a little narrower towards the back. */
export const KEYS = [0.06, 0.245, 0.51, 0.695, 0.88, 1.145, 1.33, 1.595, 1.78].map((at) => ({ at, across: 0.4 - 0.09 * at }));
/** The row is measured by angles about this point, from this one on (radians above the horizon). */
export const PIVOT = { y: 0.1, z: -0.1, start: 0.63 } as const;

/** Polished sheet a hair above the skull; BlackGlass.ts draws the keys on it, for a mesh cannot cut edges as straight as his. */
const LIFT = 0.016;

/** The side window of a coupe, seen from the side (z, y): over the ear and on to the back, too far behind to nick his contour from the front. */
const WINDOW = slab([[-0.02, 0.41], [-0.26, 0.37], [-0.62, 0.27], [-0.94, 0.12], [-0.62, 0.11], [-0.32, 0.12], [-0.1, 0.16], [-0.03, 0.27]], 2, 0.005, 5).rotate(0, -90, 0);

function crown(shape: FaceShape): SculptPart[] {
  const shell = skull(shape).grow(-0.002).cut(0, PLATE.grow(-0.05)).cut(0.05, halfSpace([0, 1, 0.12], [0, 0.0, 0]));
  const row = box(KEYS[0].across + 0.05, 2, 2).keep(0, halfSpace([0, -1, 0.75], [0, 0.62, 0.74]), halfSpace([0, -1, 0], [0, 0.45, 0]));
  return [
    { name: 'crown', cell: 0.041, shape: shell.cut(0.05, WINDOW).skin(SKIN) },
    // Under the edge of the white: a gap round it would never be as even
    { name: 'window', cell: 0.045, shape: skull(shape).grow(-0.026).keep(0, WINDOW.grow(0.06)).cut(0, skull(shape).grow(-0.09)).skin(BLACK) },
    { name: 'glass', mesh: 'glass', cell: 0.05, shape: skull(shape).grow(LIFT).keep(0.01, row).skin(BLACK) },
  ];
}

const LOOK: HeadLook = {
  face: FEATURES,
  shell: {
    seam: { color: 0x0a0c0d, width: 0.0055, metal: 0 },
    light: { color: MINT, width: 0.008 },
    brow: { color: 0x14181a, metal: 0.2, glow: 0 },
    lash: 0x2b3234,
    lips: { color: 0xa88880, amount: 0.6 },
  },
  skin: SKIN,
  blush: { color: 0xeab8a4, amount: 0.22 },
  ring: false,
  skull: BLACK,
  mechanism: JOINT,
  trim: STEEL,
  ears: BLACK,
  brow: {
    line: [[0.15, 0.36, 0.015], [0.2, 0.367, 0.022], [0.32, 0.378, 0.022], [0.43, 0.371, 0.017], [0.505, 0.349, 0.01], [0.55, 0.327, 0.002]],
    bowed: 0,
  },
  eyes: { white: 0xd3dad6, iris: { inner: 0x9df5d6, outer: 0x178a6a }, rim: 0x04100c, size: 0.48, pupil: 0.49, power: 0.38 },
  plate: PLATE.keep(0.03, FACETS),
  crown,
};

export const HEAD = androidHead(LOOK);
/** What nobody sees of the solid sheet. */
export const BEHIND_GLASS = skull(FEATURES).grow(-0.05);

/** Length of the way along the middle of the skull, at even angles about PIVOT from `start` on, one entry every `step` radians. */
export function wayOverSkull(step: number): number[] {
  const probe = new SurfaceProbe(skull(FEATURES));
  const way = [0];
  let before: Vec3 | null = null;
  for (let angle = PIVOT.start; angle < Math.PI; angle += step) {
    const s = Math.sin(angle), c = Math.cos(angle);
    const { at } = probe.hit([0, PIVOT.y + 2 * s, PIVOT.z + 2 * c], [0, -s, -c]);
    if (before) way.push(way[way.length - 1] + Math.hypot(at[1] - before[1], at[2] - before[2]));
    before = at;
  }
  return way;
}
