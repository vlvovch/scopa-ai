// Esperto's head, modelled around its centre: +z forward, +y up, +x to his
// left. The skin parts go into the mesh 'face', which wears the scales.

import { SURFACES } from '../sculpt/materials';
import type { Morph } from '../sculpt/morph';
import { blend, ellipsoid, halfSpace, join, limb, slab, sphere, tube, type Shape, type Vec3 } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { BROW, EYE, HEAD, TONGUE } from './plan';
import { SKIN } from './scales';

const GREEN = { color: SKIN.emerald, roughness: 0.42, fuzz: 0.14, scatter: 0.28 };
const DEEP = { color: SKIN.deep };
const CREAM = { color: SKIN.cream, scatter: 0.3 };
const LINER = { color: 0x0a1f16, roughness: 0.4, fuzz: 0 };
const MOUTH = { ...SURFACES.skin, color: 0x6a1420, roughness: 0.38 };

const eyeSpace = (shape: Shape): Shape => shape.rotate(0, 10, 0).at(...EYE.at);

/** The line of the lips, from one corner around the snout to the other. */
const LIPS: (readonly [number, number, number])[] = [
  [0.86, -0.2, 0.1], [0.74, -0.36, 0.5], [0.52, -0.42, 0.95], [0.27, -0.42, 1.3], [0, -0.41, 1.42],
];
const lipLine = (r: number): Shape => tube([
  ...LIPS.map(([x, y, z], i) => [x, y, z, i === 0 ? r * 0.35 : r] as const),
  ...LIPS.slice(0, -1).reverse().map(([x, y, z], i, a) => [-x, y, z, i === a.length - 1 ? r * 0.35 : r] as const),
], 6);

const LIP_GAP = 0.034;
/** The lips seen from the side, as (-z, y), and on past the tip of the snout. */
const LIP_HEIGHT = [...LIPS.map(([, y, z]) => [-z, y] as const), [-1.8, -0.41] as const];
/** A leaf that follows the line of the lips across the whole head, `half` thick each way. */
const besideLips = (half: number): Shape => slab([
  ...LIP_HEIGHT.map(([x, y], i) => [x, y + (i === 0 ? 0 : half)] as const),
  ...LIP_HEIGHT.slice(1).reverse().map(([x, y]) => [x, y - half] as const),
], 1.4, 0).rotate(0, 90, 0);

function skin(): Shape {
  const skull = blend(0.32,
    ellipsoid(0.92, 0.68, 0.92).at(0, 0.14, -0.14),
    // The jaw muscles make a snake's head widest behind the eyes
    ellipsoid(0.46, 0.44, 0.62).rotate(0, 10, 0).at(0.56, -0.16, -0.08).mirrored(),
    // A long, flat snout with a blunt end
    ellipsoid(0.58, 0.36, 0.8).at(0, -0.13, 0.62),
    ellipsoid(0.43, 0.22, 0.33).at(0, -0.18, 1.11),
  );
  const ridge = limb([0.2, 0.4, 0.84], [0.72, 0.48, 0.46], 0.13, 0.16).mirrored();
  const lids = eyeSpace(sphere(EYE.radius + 0.075)).mirrored();
  const upper = blend(0.12, blend(0.3, skull, ridge), lids);
  const jaw = blend(0.24,
    ellipsoid(0.64, 0.2, 0.82).at(0, -0.5, 0.36),
    ellipsoid(0.36, 0.14, 0.42).at(0, -0.5, 0.98),
    ellipsoid(0.56, 0.36, 0.5).at(0, -0.46, -0.18),
  );
  // One slot right through, so that the jaw comes away cleanly; wider inside
  const gape = join(besideLips(LIP_GAP), ellipsoid(0.5, 0.1, 0.5).at(0, -0.39, 0.62));
  // Light upper lip that rises towards the corner of the mouth, light chin and throat
  const light = blend(0.05,
    halfSpace([0, 1, 0], [0, -0.44, 0]),
    tube(LIPS.map(([x, y, z]) => [x * 1.04, y + 0.02, z, 0.12] as const), 6).mirrored(),
  );
  // From the eye back over the cheek, as many snakes have it
  const streak = limb([0.7, 0.16, 0.62], [1.05, -0.06, -0.3], 0.07, 0.17).mirrored();
  const liner = eyeSpace(ellipsoid(0.33, 0.265, 0.7).at(0, 0, 0.3).keep(0, sphere(EYE.radius + 0.1))).mirrored();

  return blend(0.07, upper, jaw)
    .skin(GREEN)
    .paint(ellipsoid(0.34, 1, 1.3).at(0, 0.7, 0.2), DEEP, 0.2, 0.6)
    .paint(light, CREAM, 0.022)
    .paint(streak, DEEP, 0.03, 0.9)
    .paint(ridge.grow(0.03), { color: 0x3f9a4a }, 0.06, 0.6)
    .paint(liner, LINER, 0.04)
    .cut(0.05, eyeSpace(ellipsoid(0.305, 0.24, 0.7).at(0, 0, 0.3)).mirrored())
    .paint(lipLine(0.066), { color: 0x24100e, roughness: 0.6 }, 0.022)
    .cut(0.02, gape.skin(MOUTH));
}

/** Half a ball: the eyeball hides that it is solid. */
const lid = (side: 1 | -1): Shape =>
  sphere(EYE.radius + 0.036)
    .keep(0.012, halfSpace([0, -side, 0]), side > 0 ? halfSpace([0, 0, -1], [0, 0, -0.12]) : halfSpace([0, -0.57, -0.82]))
    .skin({ ...GREEN, color: 0x2a9152 })
    .paint(halfSpace([0, side, 0], [0, side * 0.045, 0]), LINER, 0.025)
    .at(...EYE.at).mirrored();

const lock = (from: Vec3, mid: Vec3, tip: Vec3, r: number) => tube([[...from, r], [...mid, r * 0.75], [...tip, 0.01]], 6);

/** Bushy and silver: the one thing age has given him. */
const brow = (): Shape =>
  blend(0.03,
    // Arched, and drooping at the outer ends
    lock([-0.3, -0.06, 0.06], [-0.12, 0.06, 0.08], [0.14, 0.11, 0.02], 0.082),
    lock([-0.2, -0.03, 0.07], [0.05, 0.05, 0.04], [0.36, 0.03, -0.09], 0.1),
    lock([-0.04, -0.01, 0.03], [0.24, 0.0, -0.05], [0.52, -0.1, -0.2], 0.1),
    lock([0.06, -0.04, 0.0], [0.3, -0.08, -0.1], [0.5, -0.24, -0.2], 0.075),
  )
    .skin({ ...SURFACES.fur, color: 0xcfcabb, felt: 0.18, fuzz: 0.5 })
    .at(...BROW).mirrored();

const fangs = (): Shape =>
  tube([[0, 0, 0, 0.05], [0, -0.15, 0.0, 0.034], [0, -0.27, -0.05, 0.004]], 3)
    .at(0.26, -0.26, 1.12).mirrored().skin({ ...SURFACES.ceramic, color: 0xf7efdf });

/** Two slits, a little sunk into the snout. */
const nostrils = (): Shape =>
  limb([0.105, -0.095, 1.472], [0.17, -0.055, 1.44], 0.028, 0.04).mirrored().skin(LINER);

function tongue(): Shape {
  const [, y, z] = TONGUE;
  const fork = tube([[0, y, z + 0.5, 0.032], [0.045, y + 0.005, z + 0.68, 0.028], [0.13, y + 0.03, z + 0.92, 0.008]], 6).mirrored(0.01);
  return blend(0.02, tube([[0, y, z - 0.55, 0.055], [0, y, z + 0.1, 0.05], [0, y, z + 0.55, 0.038]], 4), fork)
    .skin({ ...SURFACES.skin, color: 0xa3202e, roughness: 0.3 });
}

const CORNER: Vec3 = [0.8, -0.28, 0.32];
const other = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
const smile = (name: 'smileL' | 'smileR', side: (v: Vec3) => Vec3): Morph => ({
  name,
  brushes: [
    { at: side(CORNER), size: 0.55, move: side([0.05, 0.2, 0.02]) },
    // The corners are round the side of the head: from the front this is what curves
    { at: side([0.56, -0.42, 0.88]), size: 0.4, move: side([0.02, 0.2, 0]) },
    { at: side([0.06, -0.44, 1.38]), size: 0.34, move: [0, -0.05, 0] },
    { at: side([0.62, -0.1, 0.62]), size: 0.4, puff: 0.05 },
  ],
});

const MORPHS: Morph[] = [
  smile('smileL', (v) => v),
  smile('smileR', other),
  {
    name: 'frown',
    brushes: [
      { at: [0.74, -0.34, 0.5], size: 0.5, move: [0, -0.15, 0], mirrored: true },
      { at: [0.5, -0.42, 0.95], size: 0.3, move: [0, -0.06, 0], mirrored: true },
      { at: [0, -0.45, 1.3], size: 0.42, move: [0, 0.08, 0] },
    ],
  },
  { name: 'sneer', brushes: [{ at: [0.3, -0.3, 1.15], size: 0.36, move: [0.02, 0.09, -0.03], mirrored: true }] },
  { name: 'squint', brushes: [{ at: [0.58, -0.08, 0.8], size: [0.46, 0.34, 0.5], move: [0, 0.09, 0.05], mirrored: true }] },
  { name: 'browL', brushes: [{ at: [0.5, 0.52, 0.72], size: 0.42, move: [0, 0.08, 0] }] },
  { name: 'browR', brushes: [{ at: [-0.5, 0.52, 0.72], size: 0.42, move: [0, 0.08, 0] }] },
];

/** How strongly the scales show: not around the eyes, on the lips or on the tip of the snout. */
export function headScaleStrength(x: number, y: number, z: number): number {
  const fade = (d: number, from: number, to: number) => Math.min(1, Math.max(0, (d - from) / (to - from)));
  const eye = fade(Math.hypot(Math.abs(x) - EYE.at[0], y - EYE.at[1], z - EYE.at[2] - 0.1), 0.42, 0.62);
  const snout = 1 - fade(z, 0.7, 1.15);
  const throat = fade(y, -0.5, -0.2);
  return eye * snout * (0.35 + 0.65 * throat);
}

export function headParts(): SculptPart[] {
  // Everything below the line of the lips goes with the jaw: cleanly at the
  // lips, over a soft fold of the cheek behind the corners of the mouth
  const [corner] = LIP_HEIGHT, [tip] = LIP_HEIGHT.slice(-1);
  const below = slab([...LIP_HEIGHT, [tip[0], -1.6], [corner[0], -1.6]], 1.4, 0).rotate(0, 90, 0);
  const cheek = slab([corner, [corner[0], -1.6], [0.45, -1.6], [0.45, -0.3]], 1.4, 0).rotate(0, 90, 0);
  const face = { mesh: 'face', origin: HEAD };
  const wear = { mesh: 'wear', origin: HEAD };
  return [
    {
      ...face, name: 'skin', shape: skin(), cell: 0.031, bones: 'head', morphs: MORPHS, shadedBy: ['hat'],
      boneMasks: [
        { bone: 'jaw', mask: below, soft: LIP_GAP },
        { bone: 'jaw', mask: cheek, soft: 0.16 },
      ],
    },
    { ...face, name: 'lidsUp', shape: lid(1), cell: 0.031, bones: ['lidUpL', 'lidUpR'], sharpness: 24 },
    { ...face, name: 'lidsLow', shape: lid(-1), cell: 0.031, bones: ['lidLowL', 'lidLowR'], sharpness: 24 },
    { ...wear, name: 'brows', shape: brow(), cell: 0.022, bones: ['browL', 'browR'], sharpness: 20 },
    { ...wear, name: 'nostrils', shape: nostrils(), cell: 0.013, bones: 'head' },
    { ...wear, name: 'fangs', shape: join(fangs()), cell: 0.014, bones: 'head' },
    { ...wear, name: 'tongue', shape: tongue(), cell: 0.017, bones: ['tongue0', 'tongue1', 'tongue2'], sharpness: 3 },
  ];
}
