// Furbo's head, modelled around its centre: +z forward, +y up, +x to his left.

import { SURFACES } from '../sculpt/materials';
import type { Morph } from '../sculpt/morph';
import {
  blend, box, cylinder, ellipsoid, halfSpace, join, limb, slab, sphere, tube, type Shape, type Vec3,
} from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import type { BodyPlan } from '../rig/body';
import { COLOURS, TONE } from './coat';

export const FUR = { ...SURFACES.fur, color: COLOURS.orange, felt: 1, ...TONE.orange };
const FUR_DEEP = { color: 0x98400f };
const FUR_DARK = { ...SURFACES.fur, color: COLOURS.dark, felt: 1, scatter: 0.1, ...TONE.dark };
const LINER = { ...SURFACES.fur, color: 0x24130f, fuzz: 0.2, felt: 0.2 };
const TWEED = { ...SURFACES.tweed, color: 0x7a654a };
const MOUTH = { ...SURFACES.skin, color: 0x5c1a17, roughness: 0.4, ...TONE.orange };

export const EYE: { at: Vec3; radius: number } = { at: [0.47, 0.14, 0.72], radius: 0.345 };
export const JAW: Vec3 = [0, -0.36, 0.12];
/** The sculpted locks of the head run away from here. */
const MUZZLE: Vec3 = [0, -0.05, 1.5];
export const BROW: Vec3 = [0.47, 0.545, 0.975];
/** `turn` in degrees, as in Shape.rotate(). */
export const EAR: { base: Vec3; tip: Vec3; turn: Vec3 } = { base: [0.72, 0.85, -0.2], tip: [1.2, 1.95, -0.3], turn: [-8, 16, -22] };

/** The cap tips up about its back edge. */
export const CAP: { hinge: Vec3; peak: Vec3 } = { hinge: [0, 0.75, -1.05], peak: [0, 0.95, 1.2] };

/** One lock of fur: wide under the skin, ending in a point. */
export const lock = (from: Vec3, mid: Vec3, tip: Vec3, r: number, steps = 4) => tube([[...from, r], [...mid, r * 0.7], [...tip, 0.012]], steps);

const eyeSpace = (shape: Shape): Shape => shape.rotate(0, 6, 13).at(EYE.at[0], EYE.at[1], EYE.at[2]);

/** A slimmer lock with a belly, drawn out to a long point like a wet brush. */
export const tuft = (from: Vec3, belly: Vec3, bend: Vec3, tip: Vec3, r: number) =>
  tube([[...from, r * 0.75], [...belly, r], [...bend, r * 0.55], [...tip, 0.01]], 3);

/** Side whiskers: locks laid over each other from the ear down to the jaw, and thinner ones that show between them. */
function cheekRuff(): Shape {
  return blend(0.08,
    lock([0.78, 0.18, -0.12], [1.1, 0.12, -0.2], [1.36, -0.04, -0.28], 0.2),
    lock([0.74, 0.0, 0.02], [1.16, -0.12, -0.06], [1.5, -0.36, -0.16], 0.26),
    lock([0.72, -0.2, 0.12], [1.14, -0.42, 0.04], [1.42, -0.76, -0.06], 0.27),
    lock([0.62, -0.38, 0.2], [0.98, -0.7, 0.12], [1.16, -1.08, 0.04], 0.25),
    lock([0.46, -0.5, 0.26], [0.68, -0.86, 0.2], [0.8, -1.2, 0.13], 0.2),
    lock([0.8, 0.1, -0.2], [1.12, 0.02, -0.28], [1.42, -0.2, -0.36], 0.17),
    lock([0.8, -0.16, -0.06], [1.16, -0.32, -0.12], [1.46, -0.58, -0.18], 0.18),
    lock([0.72, -0.4, 0.06], [1.04, -0.62, 0.0], [1.28, -0.94, -0.06], 0.18),
  ).mirrored();
}

function skin(): Shape {
  const skull = blend(0.38,
    ellipsoid(1.06, 0.95, 0.96).at(0, 0.1, -0.12),
    ellipsoid(0.5, 0.45, 0.5).at(0.62, -0.3, 0.25).mirrored(),
    // muzzle, slightly turned up
    limb([0, -0.2, 0.6], [0, -0.2, 1.24], 0.46, 0.24),
    limb([0, 0.16, 0.75], [0, -0.05, 1.32], 0.25, 0.17),
  );
  const pads = ellipsoid(0.22, 0.17, 0.27).at(0.15, -0.27, 1.2).mirrored();
  const brows = ellipsoid(0.34, 0.16, 0.2).rotate(0, 0, 14).at(0.46, 0.54, 0.78).mirrored();
  const lids = eyeSpace(sphere(EYE.radius + 0.085)).mirrored();
  const upper = blend(0.16, blend(0.2, skull, brows, cheekRuff()), blend(0.05, pads), lids);
  const jaw = blend(0.24,
    limb([0, -0.58, 0.4], [0, -0.6, 1.04], 0.24, 0.14),
    // Fur under the chin, out to the whiskers on both sides
    ellipsoid(0.56, 0.24, 0.42).at(0, -0.72, 0.36),
    ellipsoid(0.3, 0.16, 0.34).at(0, -0.72, 0.72),
    lock([0, -0.66, 0.92], [0.01, -0.84, 0.86], [0.03, -1.02, 0.72], 0.13),
    lock([0.14, -0.66, 0.8], [0.22, -0.84, 0.74], [0.27, -0.98, 0.62], 0.12).mirrored(),
  );

  const mask = blend(0.1,
    ellipsoid(0.42, 0.42, 1.3).at(0, -0.56, 0.95),
    ellipsoid(0.62, 0.42, 1).at(0, -1.02, 0.6),
    ellipsoid(0.72, 0.52, 1).rotate(0, 0, -30).at(0.92, -0.7, 0.1).mirrored(),
  );
  // Dark rims, drawn out a little at the outer corners, and only on the lids themselves
  const liner = eyeSpace(
    blend(0.04, ellipsoid(0.345, 0.23, 0.7).at(0, 0, 0.3), limb([0.2, 0.06, 0.3], [0.45, 0.12, 0.1], 0.09, 0.02)).keep(0, sphere(EYE.radius + 0.1)),
  ).mirrored();
  const browSpot = ellipsoid(0.17, 0.09, 0.5).rotate(0, 0, 16).at(0.42, 0.5, 0.9).mirrored();

  // The mouth: a slit along the lips, with a hollow behind it. Modelled a
  // little open, so that the jaw has two lips to close.
  const lips = tube([
    [-0.4, -0.42, 0.95, 0.012], [-0.32, -0.45, 1.08, 0.042], [0, -0.48, 1.45, 0.055], [0.32, -0.45, 1.08, 0.042], [0.4, -0.42, 0.95, 0.012],
  ], 8);
  const hollow = ellipsoid(0.3, 0.11, 0.5).rotate(7, 0, 0).at(0, -0.42, 0.88);

  return blend(0.1, upper, jaw)
    .skin(FUR)
    .paint(ellipsoid(0.2, 0.9, 1).at(0, 0.62, 1.0), FUR_DEEP, 0.18, 0.75)
    .paint(browSpot, TONE.cream, 0.09)
    // Short as velvet around the nose
    .paint(ellipsoid(0.5, 0.42, 0.5).at(0, -0.2, 1.32), { felt: 0.5 }, 0.2)
    .paint(mask, TONE.cream, 0.14)
    .paint(liner, LINER, 0.018)
    .fur({ amount: 0.04, width: 0.1, length: 0.9, from: MUZZLE, where: sphere(4).cut(0, ellipsoid(0.95, 1.05, 1.1).at(0, -0.05, 1.25)), soft: 0.3 })
    .cut(0.03, eyeSpace(ellipsoid(0.32, 0.205, 0.7).at(0, 0, 0.3)).mirrored())
    // A drawn line of the lips: white on white would not show across the table
    .paint(lips.grow(0.02).keep(0, box(0.33, 1, 3)), { color: 0x5a2c20, felt: 0.2, ...TONE.orange }, 0.02, 0.85)
    .cut(0.035, blend(0.06, lips, hollow).skin(MOUTH));
}

function nose(): Shape {
  return blend(0.07,
    ellipsoid(0.18, 0.12, 0.13),
    ellipsoid(0.08, 0.13, 0.08).at(0, -0.07, 0.02),
  ).cut(0.03, sphere(0.04).at(0.105, -0.03, 0.115).mirrored())
    .at(0, -0.03, 1.5)
    .skin({ ...SURFACES.leather, color: 0x1c1110, roughness: 0.24, felt: 0.25 });
}

/** Without the hair in them, which needs a finer mesh. */
function ears(): Shape {
  const outline = [[-0.38, -0.25], [-0.34, 0.42], [-0.05, 1.12], [0.03, 1.14], [0.33, 0.42], [0.4, -0.25]] as const;
  const outer = blend(0.12, slab(outline, 0.13, 0.12, 5), ellipsoid(0.38, 0.45, 0.24).at(0, 0, -0.05));
  const inner = slab([[-0.25, -0.2], [-0.22, 0.4], [-0.02, 0.93], [0.02, 0.93], [0.23, 0.38], [0.28, -0.2]], 0.2, 0.12, 5).at(0, 0, 0.23);
  // The point, and hair that grows from the head up the edges
  const fringe = [
    tuft([-0.01, 0.8, 0], [0, 0.96, 0], [0.0, 1.14, 0], [0.03, 1.36, -0.03], 0.1),
    tuft([0.28, -0.3, 0.02], [0.37, -0.08, 0.03], [0.41, 0.14, 0.03], [0.37, 0.42, 0.0], 0.1),
    tuft([-0.28, -0.3, 0.02], [-0.37, -0.05, 0.03], [-0.4, 0.16, 0.03], [-0.36, 0.44, 0.0], 0.1),
  ];
  const ear = blend(0.05, outer, ...fringe).skin(FUR)
    .paint(halfSpace([0, -1, 0], [0, 0.72, 0]), TONE.dark, 0.16)
    .cut(0.05, inner.skin({ ...FUR, color: 0xd9a582, scatter: 0.6 }));
  return inPlace(ear);
}

const inPlace = (ear: Shape): Shape => ear.rotate(...EAR.turn).at(...EAR.base).mirrored();

/** Long pale hair in the ears, a loose bunch that sweeps up from the inner edge. */
const earHair = (): Shape => inPlace(blend(0.09,
  lock([-0.24, -0.1, 0.03], [-0.2, 0.16, 0.1], [-0.05, 0.42, 0.13], 0.12),
  lock([-0.1, -0.12, 0.03], [-0.04, 0.26, 0.14], [0.1, 0.72, 0.12], 0.13),
  lock([0.06, -0.12, 0.03], [0.1, 0.18, 0.13], [0.2, 0.5, 0.12], 0.12),
  lock([0.2, -0.12, 0.02], [0.22, 0.08, 0.1], [0.27, 0.29, 0.1], 0.1),
).skin({ ...FUR, color: 0xcfae84 }));

/** How the cap sits: worn askew. */
const worn = (part: Shape): Shape => part.rotate(-11, 0, 8).at(0, 0.1, -0.02).skin(TWEED);
/** The seams are furrows of this depth. Cut right through, a coarse mesh left holes in them, and one looked into the cap. */
const SEAM = 0.045;

/** An ear with some air around it, and all that lies outside of it: the cap curves in there. */
function earRoom(): Shape {
  const outline = [[-0.38, -0.5], [-0.34, 0.42], [-0.05, 1.12], [0.03, 1.5], [1.6, 1.5], [1.6, -0.9]] as const;
  return inPlace(blend(0.1, slab(outline, 0.13, 0.12, 5), ellipsoid(0.38, 0.45, 0.24).at(0, 0, -0.05)).grow(0.07));
}

/** The coppola: a flat crown pulled forward over a short peak. It sits between the ears, and neither goes through the other. */
function cap(): Shape {
  const crown = blend(0.18,
    ellipsoid(0.963, 0.34, 1.08).rotate(9, 0, 0).at(0, 1.02, -0.14),
    ellipsoid(0.843, 0.26, 0.9).at(0, 0.88, 0.02),
    ellipsoid(0.62, 0.22, 0.5).rotate(12, 0, 0).at(0, 0.96, 0.62),
  ).noise({ amount: 0.035, size: 0.42, seed: 4 });
  // Eight panels meet under the button
  const seams = join(...[0, 45, 90, 135].map((a) => box(0.008, 1, 2).rotate(0, a, 0))).at(0, 1.2, -0.16).cut(0, crown.grow(-SEAM));
  return worn(blend(0.05, crown.cut(0.03, seams), ellipsoid(0.09, 0.05, 0.09).at(0, 1.37, -0.19))).cut(0.12, earRoom());
}

/** In a finer mesh than the crown, and with a round rim: a thin edge would come out with teeth. */
const peak = (): Shape => worn(cylinder(0.68, 0.038, 0.036).stretch(1, 1, 0.65).rotate(20, 0, 0).at(0, 0.8, 0.9));

/** Half a ball: the eyeball hides that it is solid. The lower one is short, it must not come through the cheek. */
const lid = (side: 1 | -1): Shape =>
  sphere(EYE.radius + 0.04)
    .keep(0.012, halfSpace([0, -side, 0]), side > 0 ? halfSpace([0, 0, -1], [0, 0, -0.12]) : halfSpace([0, -0.57, -0.82]))
    .skin({ ...FUR, felt: 0.3 })
    .paint(halfSpace([0, side, 0], [0, side * 0.05, 0]), LINER, 0.03)
    .at(...EYE.at).mirrored();

const brow = (): Shape =>
  blend(0.03,
    tube([[-0.25, -0.03, 0.0, 0.05], [-0.08, 0.035, 0.04, 0.066], [0.14, 0.05, -0.02, 0.05], [0.34, -0.02, -0.18, 0.012]], 6),
    lock([-0.16, 0.0, 0.03], [-0.23, 0.05, 0.04], [-0.27, 0.1, 0.03], 0.045, 6),
    lock([0.06, 0.05, 0.0], [0.18, 0.095, -0.05], [0.29, 0.1, -0.13], 0.04, 6),
  ).skin(FUR_DARK).at(...BROW).mirrored();

function teeth(): Shape {
  const fang = tube([[0, 0, 0, 0.034], [0, -0.06, 0.01, 0.022], [0, -0.1, 0.0, 0.005]], 3);
  return fang.at(0.25, -0.335, 1.13).mirrored().skin({ ...SURFACES.ceramic, color: 0xf7efdf });
}

const tongue = (): Shape =>
  blend(0.05, ellipsoid(0.18, 0.05, 0.38).rotate(9, 0, 0).at(0, -0.5, 0.86))
    .cut(0.05, box(0.006, 0.1, 0.4).at(0, -0.42, 0.9))
    .skin({ ...SURFACES.skin, color: 0xc25a55, roughness: 0.35 });

const CORNER: Vec3 = [0.43, -0.41, 0.92];
const other = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
const smile = (name: 'smileL' | 'smileR', side: (v: Vec3) => Vec3): Morph => ({
  name,
  brushes: [
    { at: side(CORNER), size: 0.36, move: side([0.09, 0.15, 0]) },
    // The cheek has to bulge, or the lower lid would come through it
    { at: side([0.54, -0.16, 0.92]), size: 0.4, puff: 0.08 },
  ],
});

const MORPHS: Morph[] = [
  smile('smileL', (v) => v),
  smile('smileR', other),
  {
    name: 'frown',
    brushes: [
      { at: CORNER, size: 0.38, move: [0, -0.12, 0.01], mirrored: true },
      { at: [0, -0.6, 1.15], size: 0.3, move: [0, 0.05, 0.03] },
    ],
  },
  {
    name: 'pucker',
    brushes: [
      { at: CORNER, size: 0.5, move: [-0.17, 0.0, 0.14], mirrored: true },
      { at: [0, -0.45, 1.3], size: [0.35, 0.3, 0.4], move: [0, 0, 0.07] },
    ],
  },
  { name: 'sneer', brushes: [{ at: [0.24, -0.28, 1.2], size: 0.34, move: [0.02, 0.1, -0.03], mirrored: true }] },
  { name: 'squint', brushes: [{ at: [0.56, -0.18, 0.82], size: [0.46, 0.34, 0.5], move: [0, 0.1, 0.06], mirrored: true }] },
  { name: 'puff', brushes: [{ at: [0.58, -0.36, 0.62], size: 0.52, puff: 0.15, mirrored: true }] },
  { name: 'browL', brushes: [{ at: [0.46, 0.56, 0.9], size: 0.42, move: [0, 0.09, 0] }] },
  { name: 'browR', brushes: [{ at: [-0.46, 0.56, 0.9], size: 0.42, move: [0, 0.09, 0] }] },
];

export function headParts(plan: BodyPlan): SculptPart[] {
  // Everything below the line of the lips goes with the jaw
  const belowLips = halfSpace([0, 1, 0.24], [0, -0.3, 0.68]).keep(0, ellipsoid(0.62, 0.75, 1.1).at(0, -0.62, 0.85));
  const shared = { mesh: 'head', origin: plan.head };
  return [
    {
      ...shared, name: 'face', shape: skin(), cell: 0.037, bones: 'head', morphs: MORPHS, shadedBy: ['cap', 'ears'],
      boneMasks: [{ bone: 'jaw', mask: belowLips, soft: 0.1 }],
    },
    { ...shared, name: 'nose', shape: nose(), cell: 0.02, bones: 'head' },
    { ...shared, name: 'ears', shape: ears(), cell: 0.04, bones: ['earL', 'earR'], sharpness: 20, shadedBy: ['cap', 'face'] },
    { ...shared, name: 'earHair', shape: earHair(), cell: 0.034, bones: ['earL', 'earR'], sharpness: 20 },
    { ...shared, name: 'cap', shape: cap(), cell: 0.05, bones: 'cap' },
    { ...shared, name: 'peak', shape: peak(), cell: 0.027, bones: 'cap', shadedBy: ['cap'] },
    { ...shared, name: 'lidsUp', shape: lid(1), cell: 0.031, bones: ['lidUpL', 'lidUpR'], sharpness: 24 },
    { ...shared, name: 'lidsLow', shape: lid(-1), cell: 0.031, bones: ['lidLowL', 'lidLowR'], sharpness: 24 },
    { ...shared, name: 'brows', shape: brow(), cell: 0.024, bones: ['browL', 'browR'], sharpness: 20 },
    { ...shared, name: 'teeth', shape: teeth(), cell: 0.014, bones: 'head' },
    { ...shared, name: 'tongue', shape: tongue(), cell: 0.026, bones: 'jaw' },
  ];
}
