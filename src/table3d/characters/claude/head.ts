// Claude's head: a warm ivory face with soft features that runs on over the
// skull between two dark slits, and a shell of the same ivory on either side
// above the ear. At the bottom of the slits glows a thread of the ember.

import { androidHead, type HeadLook } from '../android/AndroidHead';
import { headForm, plateRegion, type FaceShape } from '../android/faceForm';
import { blend, halfSpace, join, type Shape, type Vec3 } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { COPPER, GRAPHITE, IVORY } from './body';

const FACE: FaceShape = { jaw: 1.05, cheeks: 1.35, cheekbones: 0.42, browRidge: 0.7, nose: { out: 0.88, width: 0.86, tip: 0.045 }, eyes: { height: 1.04 } };

/** The face mostly lies in the shade of the brow: a little rosier than the body, or it would look grey. */
const SKIN = { ...IVORY, color: 0xead3bc, scatter: 0.35 };

/**
 * The slits: cut straight into the skull along a line that goes on from the border of the face mask. They open towards
 * the back, so that the mechanism shows when he bends over the cards.
 */
const SLIT = { normal: [0.9, -0.42, 0.06] as Vec3, at: [0.4, 0.78, 0.44] as Vec3, half: 0.026, opening: 0.07 };
/** What lies between the two slits; `by` from the middle of the slit, `opening` more towards the back. */
function between(by: number, opening = 0): Shape {
  const { normal: [x, y, z], at } = SLIT;
  return halfSpace([x, y, z + opening], [at[0] + by * x, at[1] + by * y, at[2] + by * z]).mirrored();
}

/** The face runs on over the skull between the slits: an edge across the forehead would read as a cap. */
const FACE_AND_BAND = blend(0.1, plateRegion(), between(-SLIT.half));
/** Behind the top of the head the band is a plate of its own, under the end of the first: nothing moves there any more. */
const behind = (by: number) => halfSpace([0, 0.35, 1], [0, 0.9, -0.42 + by]);
const PLATE = FACE_AND_BAND.cut(0.02, behind(0));

function crown(face: FaceShape): SculptPart[] {
  const sides = headForm(face).cut(0.028, between(SLIT.half, SLIT.opening), FACE_AND_BAND.grow(0.026))
    // Open below: from above the ear down to the nape
    .cut(0.05, halfSpace([0, 1, 0.12], [0, 0.02, 0]));
  const back = headForm(face).grow(-0.007).keep(0.02, between(-SLIT.half), behind(0.05));
  return [{ name: 'crown', cell: 0.034, shape: join(sides.skin(IVORY), back.skin(SKIN)) }];
}

const LOOK: HeadLook = {
  face: FACE,
  shell: {
    seam: { color: 0xb06a42, width: 0.0055, metal: 0.9 },
    light: { color: 0xff8226, width: 0.0095 },
    brow: { color: 0x8a4a2c, metal: 0.55, glow: 0 },
    lash: 0x2a1610,
    lips: { color: 0xb86d58, amount: 0.68 },
  },
  skin: SKIN,
  blush: { color: 0xea9a7c, amount: 0.34 },
  skull: IVORY,
  mechanism: GRAPHITE,
  trim: COPPER,
  ears: COPPER,
  brow: { line: [[0.15, 0.348, 0.011], [0.195, 0.359, 0.019], [0.28, 0.371, 0.0215], [0.39, 0.37, 0.0185], [0.5, 0.345, 0.0115], [0.575, 0.309, 0.002]] },
  eyes: { white: 0xe9e4dc, iris: { inner: 0xffae42, outer: 0x923e0e }, rim: 0x240d05, size: 0.525, pupil: 0.42, power: 0.44 },
  plate: PLATE,
  crown,
  // A little of the ember at the bottom of each slit
  crownLights: [{ border: between(0, SLIT.opening / 2), within: headForm(FACE).grow(-0.05).cut(0, halfSpace([0, 1, 0], [0, 0.2, 0])) }],
};

export const HEAD = androidHead(LOOK);
