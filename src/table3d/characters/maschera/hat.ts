// The tricorn and its plume, modelled around the centre of the head.
//
// A tricorn is a round brim folded up on three sides: where it is not
// folded it stays out flat and makes a corner. So the rim runs low and far
// out at the corners (one of them in front), high and close to the crown in
// between, and the brim is stretched between that line and the crown.

import type { BoneDef } from '../rig/skeleton';
import {
  blend, cylinder, ellipsoid, join, limb, rotationXYZ, sphere, tube, type Shape, type Vec3,
} from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import type { BodyPlan } from '../rig/body';
import { FELT, GOLD, LINING, RUBY } from './materials';

/** Middle of the hat band; the hat turns about it. Worn a little back and askew. */
export const BAND: Vec3 = [0, 0.74, -0.1];
const TILT = rotationXYZ(-7, 0, -5);

const worn = (shape: Shape): Shape => shape.place(TILT, BAND);
/** A point of the hat as it is worn, in head coordinates. */
const wornPoint = ([x, y, z]: Vec3): Vec3 => [
  TILT[0] * x + TILT[1] * y + TILT[2] * z + BAND[0],
  TILT[3] * x + TILT[4] * y + TILT[5] * z + BAND[1],
  TILT[6] * x + TILT[7] * y + TILT[8] * z + BAND[2],
];

const CROWN = 0.92;

/** The edge of the brim in the direction `a` (radians, 0 = front corner), around the band. */
function rimAt(a: number): Vec3 {
  const fold = 0.5 - 0.5 * Math.cos(3 * a);
  // 1 in the corners, 0 in the middle of a fold; corners are narrow, folds long
  const corner = (1 - fold) ** 1.7;
  const front = Math.cos(a);
  const radius = 1.06 + (front > 0.5 ? 0.42 : 0.72) * corner;
  const height = 0.72 * fold ** 0.8 + 0.16 * corner;
  return [Math.sin(a) * radius, height, Math.cos(a) * radius];
}

/** Directions (0..360 degrees) that divide the rim into `n` pieces of the same length. */
function evenly(n: number): number[] {
  const fine = 1440;
  const lengths = [0];
  for (let i = 1; i <= fine; i++) {
    const p = rimAt(((i - 1) / fine) * 2 * Math.PI), q = rimAt((i / fine) * 2 * Math.PI);
    lengths.push(lengths[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
  }
  return Array.from({ length: n + 1 }, (_, k) => {
    const i = lengths.findIndex((l) => l >= (lengths[fine] * k) / n - 1e-9);
    return (i / fine) * 2 * Math.PI;
  });
}

function hat(): { felt: Shape; trim: Shape } {
  // Spokes from the crown to the rim, equally close to each other all along it
  const spokes = 72;
  const angles = evenly(spokes);
  const brim = blend(0.15, ...angles.slice(0, -1).map((a) => {
    const [x, y, z] = rimAt(a);
    const root: Vec3 = [Math.sin(a) * CROWN, 0.0, Math.cos(a) * CROWN];
    // Out first, then up
    const mid: Vec3 = [root[0] + (x - root[0]) * 0.62, y * 0.3 - 0.03, root[2] + (z - root[2]) * 0.62];
    return tube([[...root, 0.048], [...mid, 0.053], [x, y, z, 0.047]], 2);
  }));
  const crown = blend(0.14,
    cylinder(CROWN, 0.3, 0.12).at(0, 0.2, 0),
    ellipsoid(CROWN * 0.98, 0.32, CROWN * 0.98).at(0, 0.42, 0),
  ).noise({ amount: 0.02, size: 0.5, seed: 6 });
  const edge = angles.map((a) => {
    const [x, y, z] = rimAt(a);
    return [x, y + 0.012, z, 0.052] as const;
  });
  return {
    felt: worn(join(brim, crown).skin(FELT).cut(0.03, blend(0.1, cylinder(0.84, 0.34, 0.1), ellipsoid(0.84, 0.22, 0.84).at(0, 0.32, 0)).skin(LINING))),
    // Twisted braid, so that it glitters
    trim: worn(tube(edge, 1).ribs({ amount: 0.014, size: 0.085, along: [0.62, 0.45, 0.64] })).skin(GOLD),
  };
}

/** Where the plume is pinned to the fold on the figure's right, and how it falls. */
const QUILL: readonly Vec3[] = [
  [-0.7, 0.3, 0.84], [-1.02, 0.74, 0.62], [-1.45, 0.9, 0.22], [-1.88, 0.72, -0.18], [-2.18, 0.26, -0.42], [-2.26, -0.3, -0.5],
];

const PLUME = { root: 0x1a2148, tip: 0x5462a8 } as const;

function plume(): Shape {
  const quill = QUILL.map(wornPoint);
  /** Place and heading at a share of the way along the quill. */
  const along = (t: number): { p: Vec3; d: Vec3 } => {
    const s = Math.min(quill.length - 1.0001, t * (quill.length - 1)), i = Math.floor(s), f = s - i;
    const [p, q] = [quill[i], quill[i + 1]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    return { p: [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * f) as unknown as Vec3, d: [0, 1, 2].map((k) => (q[k] - p[k]) / l) as unknown as Vec3 };
  };
  const count = 30;
  const barbs = Array.from({ length: count * 2 }, (_, n) => {
    const side = n % 2 ? 1 : -1, i = n >> 1;
    const t = 0.08 + (0.92 * i) / (count - 1);
    const { p, d } = along(t);
    // Full in the middle, and hanging lower on the outer side
    const long = (side > 0 ? 0.36 : 0.46) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.8)));
    const out: Vec3 = [-d[1] * side, d[0] * side, (i % 3 - 1) * 0.3];
    const point = (away: number, ahead: number, drop: number): Vec3 =>
      [0, 1, 2].map((k) => p[k] + (out[k] * away + d[k] * ahead) * long - (k === 1 ? drop * long : 0)) as unknown as Vec3;
    return tube([[...p, 0.07], [...point(0.55, 0.28, 0), 0.058], [...point(0.88, 0.8, 0.12), 0.034], [...point(0.86, 1.18, 0.4), 0.01]], 2);
  });
  const core = tube(quill.map((p, i) => [...p, i === quill.length - 1 ? 0.03 : 0.07] as const), 3);
  const heart = tube(quill.map((p, i) => [...p, i < 1 ? 0.05 : 0.17] as const), 5);
  return blend(0.035, core, ...barbs)
    .skin({ ...FELT, color: PLUME.tip, fuzz: 1, felt: 0.6, scatter: 0.5 })
    .paint(heart, { color: PLUME.root }, 0.2);
}

/** A knot of ribbon with a jewel holds the plume. */
function cockade(): Shape {
  const [x, y, z] = wornPoint(QUILL[0]);
  const petals = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * 2 * Math.PI;
    return limb([0, 0, 0], [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.0], 0.03, 0.05);
  });
  return join(blend(0.02, ...petals).skin(GOLD), sphere(0.075).stretch(1, 1, 0.8).at(0, 0, 0.05).skin(RUBY))
    .rotate(-14, -38, 0).at(x, y, z + 0.08);
}

export function hatParts(plan: BodyPlan): SculptPart[] {
  const { felt, trim } = hat();
  const shared = { mesh: 'head', origin: plan.head, bones: 'hat' };
  return [
    { ...shared, name: 'brim', shape: felt, cell: 0.06 },
    { ...shared, name: 'trim', shape: join(trim, cockade()), cell: 0.033 },
    { ...shared, name: 'plume', shape: plume(), cell: 0.039, bones: PLUME_BONES, sharpness: 5 },
  ];
}

export const PLUME_BONES = QUILL.slice(0, -1).map((_, i) => `plume${i}`);
const LAST = QUILL.length - 1;

export function hatBones(plan: BodyPlan): BoneDef[] {
  const ofHead = (p: Vec3): Vec3 => [p[0] + plan.head[0], p[1] + plan.head[1], p[2] + plan.head[2]];
  const quill = QUILL.map((p) => ofHead(wornPoint(p)));
  return [
    { name: 'hat', parent: 'head', at: ofHead(BAND), r: 1 },
    ...PLUME_BONES.map((name, i): BoneDef => ({
      name, parent: i === 0 ? 'hat' : PLUME_BONES[i - 1], at: quill[i], to: quill[Math.min(LAST, i + 1)], r: 0.25,
    })),
  ];
}
