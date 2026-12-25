// Scimmietta below the chin: a little pear in a gold-braided waistcoat,
// squatting on her cushions with her toes over the edge of the table. Seat space.

import { Quaternion, Vector3 } from 'three';
import { armPlan, SEATED, type BodyPlan } from '../rig/body';
import { handShape, type HandSpec } from '../rig/hand';
import { limbRotation } from '../rig/ik';
import type { BoneDef } from '../rig/skeleton';
import { SURFACES } from '../sculpt/materials';
import { SurfaceProbe } from '../sculpt/place';
import {
  blend, box, cylinder, ellipsoid, join, limb, slab, sphere, tube, type Shape, type Vec3,
} from '../sculpt/sdf';
import type { BoneMask, SculptPart } from '../sculpt/sculptor';
import { BRAID, BROW, EAR, enlarged, EYE, FELT_RED, FUR, FUR_CREAM, JAW, lock, SIZE, SKIN_DARK } from './head';

/** Long thin fingers, four of them. */
const NIMBLE_HAND: HandSpec = {
  palm: [0.22, 0.26, 0.1],
  fingers: [
    { base: [0.185, 0.45, 0], direction: [0.12, 1, 0], lengths: [0.29, 0.25], radii: [0.076, 0.062] },
    { base: [0.062, 0.49, 0], direction: [0.04, 1, 0], lengths: [0.33, 0.28], radii: [0.079, 0.064] },
    { base: [-0.062, 0.48, 0], direction: [-0.04, 1, 0], lengths: [0.31, 0.26], radii: [0.077, 0.062] },
    { base: [-0.18, 0.42, 0], direction: [-0.13, 1, 0], lengths: [0.25, 0.21], radii: [0.07, 0.056] },
  ],
  thumb: { base: [0.15, 0.1, 0.04], direction: [0.8, 0.58, 0.18], lengths: [0.26, 0.21], radii: [0.09, 0.068] },
};

/** Small, with narrow shoulders and arms that are too long for her. */
export const PLAN: BodyPlan = {
  ...SEATED,
  hips: [0, 0.42, -0.3],
  spine: [0, 0.82, -0.3],
  chest: [0, 1.22, -0.25],
  neck: [0, 1.76, -0.16],
  skull: [0, 2.08, -0.06],
  head: [0, 3.0, 0.12],
  collar: [0.24, 1.64, -0.14],
  shoulder: [0.7, 1.54, -0.12],
  elbow: [1.31, 0.38, 0.14],
  wrist: [1.2, 0.4, 1.55],
  armRadius: 0.18,
  hand: NIMBLE_HAND,
  eye: { at: enlarged(EYE.at), radius: EYE.radius * SIZE },
  jaw: enlarged(JAW),
  brow: enlarged(BROW),
  ear: { base: enlarged(EAR.base), tip: enlarged(EAR.tip) },
};

/** From the head as it is drawn (head.ts) to seat space. */
export const ofHead = (p: Vec3): Vec3 => {
  const [x, y, z] = enlarged(p);
  return [x + PLAN.head[0], y + PLAN.head[1], z + PLAN.head[2]];
};

const FUR_BACK = { color: 0x6e3b1c };
const VELVET = { ...SURFACES.felt, color: 0x2c5241, felt: 0.6 };
const TERRACOTTA = { ...SURFACES.cloth, color: 0xa4512c };

/** The trunk in its waistcoat, and all that is gold (which needs a finer mesh). */
function torso(): { cloth: Shape; gold: Shape } {
  const body = blend(0.3,
    ellipsoid(0.68, 0.6, 0.56).at(0, 1.24, -0.2),
    ellipsoid(0.8, 0.68, 0.7).at(0, 0.62, -0.14),
    limb([-0.44, 1.54, -0.16], [0.44, 1.54, -0.16], 0.27),
    ellipsoid(0.78, 0.6, 0.68).at(0, 0, -0.18),
  );
  const opening = slab([[-0.44, 2.42], [0.44, 2.42], [0.35, 1.67], [0.0, 1.12], [-0.35, 1.67]], 1, 0.02).at(0, 0, 1);
  // Round the shoulder joints, so that the arms turn in there
  const [sx, sy, sz] = PLAN.shoulder;
  const armholes = ellipsoid(0.3, 0.36, 0.35).at(sx + 0.06, sy - 0.05, sz).mirrored();
  // Cut away at the belly, like a bandsman's jacket
  const hem = slab([[-2, 0.54], [-0.5, 0.48], [-0.02, 0.32], [0.02, 0.32], [0.5, 0.48], [2, 0.54], [2, -2], [-2, -2]], 3, 0.02);
  const split = box(0.011, 2, 1, 0).at(0, 1, 1);
  const jacket = body.grow(0.07);
  const vest = jacket.cut(0.03, opening, armholes, hem).cut(0.02, split).skin(FELT_RED);
  const edging = body.grow(0.088).cut(0.012, opening, armholes, hem)
    .keep(0.012, join(opening.grow(0.075), armholes.grow(0.07), hem.grow(0.085)));

  const probe = new SurfaceProbe(jacket);
  const across = (y: number, x0: number, x1: number, drop: number) =>
    tube(Array.from({ length: 6 }, (_, i) => {
      const t = i / 5;
      const { at, normal } = probe.hit([x0 + (x1 - x0) * t, y - drop * Math.sin(Math.PI * t), 3], [0, 0, -1]);
      return [at[0] + normal[0] * 0.018, at[1] + normal[1] * 0.018, at[2] + normal[2] * 0.018, 0.027] as const;
    }), 3);
  const button = blend(0.02, cylinder(0.066, 0.026, 0.02), ellipsoid(0.045, 0.035, 0.045).at(0, 0.02, 0)).rotate(90, 0, 0);
  const rows: Shape[] = [], buttons: Shape[] = [];
  for (const [y, width] of [[1.02, 0.36], [0.8, 0.42], [0.58, 0.4]] as const) {
    for (const side of [1, -1]) {
      // A loop of braid from each button to the middle and back
      rows.push(across(y + 0.035, side * 0.05, side * width, -0.02), across(y - 0.035, side * 0.05, side * width, 0.02));
      buttons.push(probe.attach(button, [side * width, y, 3], [0, 0, -1], 0.03));
    }
    buttons.push(probe.attach(button, [0, y, 3], [0, 0, -1], 0.035));
  }
  return {
    cloth: join(
      blend(0.14, body, sphere(0.215).at(...PLAN.shoulder).mirrored()).skin(FUR)
        .paint(ellipsoid(0.55, 1.5, 1).at(0, 0.8, 0.75).fur({ amount: 0.1, width: 0.1, length: 0.3, along: [0, -1, 0], seed: 5 }), FUR_CREAM, 0.04)
        .fur({ amount: 0.035, width: 0.09, length: 0.35, along: [0, -1, 0], seed: 6 }),
      vest,
    ),
    gold: join(edging.ribs({ amount: 0.008, size: 0.06, along: [0.5, 0.8, 0.33] }), ...rows, ...buttons).skin(BRAID),
  };
}

/** The throat, with a shirt-front of pale fur that spills over the waistcoat. */
function bib(): Shape {
  // Two rows, the upper one over the gaps of the lower
  const row = (angles: number[], top: number, out: number, drop: (degrees: number) => number) => angles.map((degrees) => {
    const a = (degrees * Math.PI) / 180, x = Math.sin(a), z = Math.cos(a), low = top - drop(degrees);
    return lock([x * 0.3, top, z * 0.3 - 0.04], [x * out, (top + low) / 2 + 0.06, z * out - 0.04], [x * (out + 0.04), low, z * (out + 0.08) - 0.03], 0.16);
  });
  const lower = row([-75, -50, -25, 0, 25, 50, 75], 1.86, 0.5, (d) => 0.62 - Math.abs(d) * 0.004);
  const upper = row([-88, -63, -38, -13, 13, 38, 63, 88], 2.02, 0.56, () => 0.42);
  return join(blend(0.05, limb([0, 1.5, -0.18], [0, 1.98, -0.08], 0.4, 0.42), ...lower), blend(0.05, ...upper))
    .skin(FUR)
    .paint(ellipsoid(0.8, 1, 0.8).at(0, 1.8, 0.5), FUR_CREAM, 0.08);
}

function arms(plan: BodyPlan): Shape {
  const arm = armPlan(plan, 'L');
  const fore = arm.wrist.clone().sub(arm.elbow);
  const on = (t: number): Vec3 => arm.elbow.clone().addScaledVector(fore, t).toArray();
  const shoulder = arm.shoulder.toArray(), elbow = arm.elbow.toArray();
  // Rows of the hand's frame; the left hand is the mirror image of the modelled one
  const q: Quaternion = arm.hand;
  const x = new Vector3(1, 0, 0).applyQuaternion(q), y = new Vector3(0, 1, 0).applyQuaternion(q), z = new Vector3(0, 0, 1).applyQuaternion(q);
  const hand = handShape(plan.hand).flipped().place([x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z], arm.wrist.toArray());
  const sleeve = blend(0.12,
    // Its round end stays in the armhole however the arm turns
    sphere(0.25).at(...arm.shoulder.toArray()),
    limb(shoulder, elbow, 0.22, 0.165),
    limb(elbow, on(0.45), 0.17, 0.165),
    limb(on(0.45), on(1), 0.16, 0.105),
  );
  // Combed towards the elbow from both ends, with a fringe along the underside of the forearm
  const fringe = blend(0.04, ...[0.02, 0.2, 0.38, 0.56].map((t) => {
    const [ax, ay, az] = on(t + 0.12), [bx, by, bz] = on(t - 0.12);
    return lock([ax, ay, az], [(ax + bx) / 2 + 0.05, (ay + by) / 2 - 0.13, (az + bz) / 2], [bx + 0.07, by - 0.23, bz - 0.02], 0.12);
  }));
  const furry = blend(0.07, sleeve, fringe).skin(FUR).fur({ amount: 0.028, width: 0.1, length: 0.34, along: [0.3, -0.35, -0.88], seed: 21 });
  const gloved = join(hand.grow(0.05), limb(on(0.93), on(1.2), 0.2)).fur({ amount: 0.1, width: 0.06, length: 0.22, along: [-0.2, -0.1, 0.97], seed: 12 });
  return blend(0.06, furry, hand.skin(FUR)).paint(gloved, SKIN_DARK, 0.02).mirrored();
}

// -- legs ---------------------------------------------------------------------

export const LEG: { hip: Vec3; knee: Vec3; ankle: Vec3; upper: number; lower: number } = (() => {
  const hip: Vec3 = [0.42, 0.48, 0.05], knee: Vec3 = [0.88, 0.96, 0.6], ankle: Vec3 = [0.6, 0.16, 0.98];
  const length = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  return { hip, knee, ankle, upper: length(hip, knee), lower: length(knee, ankle) };
})();

function legs(): Shape {
  const { hip, knee, ankle } = LEG;
  const limbs = blend(0.1, limb(hip, knee, 0.27, 0.2), limb(knee, ankle, 0.2, 0.115))
    .skin(FUR).fur({ amount: 0.03, width: 0.08, length: 0.3, along: [0, -0.8, 0.5], seed: 17 });
  // A foot that can hold on as well as a hand: toes over the rim, and a thumb
  const toe = (x: number, turn: number, reach: number) =>
    tube([[ankle[0] + x * 0.6, 0.11, 1.12, 0.085], [ankle[0] + x + turn * 0.4, 0.13, 1.3, 0.078], [ankle[0] + x + turn, 0.065, 1.3 + reach, 0.062]], 5);
  const foot = blend(0.05,
    limb([ankle[0], 0.13, 0.9], [ankle[0] + 0.01, 0.1, 1.14], 0.115, 0.13),
    blend(0.02, toe(-0.11, -0.03, 0.2), toe(0, 0.01, 0.24), toe(0.11, 0.05, 0.21)),
    tube([[ankle[0] - 0.05, 0.1, 1.0, 0.09], [ankle[0] - 0.22, 0.1, 1.08, 0.075], [ankle[0] - 0.3, 0.07, 1.22, 0.058]], 5),
  ).skin(FUR);
  return blend(0.07, limbs, foot)
    .paint(foot.grow(0.03).fur({ amount: 0.09, width: 0.06, length: 0.2, along: [0, 0, 1], seed: 14 }), SKIN_DARK, 0.02)
    .mirrored();
}

/** The leg's bones for the left and the right side, bent like the arms (rig/ik.ts). */
const legBones = (side: 'L' | 'R'): BoneDef[] => {
  const m = side === 'L' ? 1 : -1;
  const of = ([x, y, z]: Vec3) => new Vector3(x * m, y, z);
  const hip = of(LEG.hip), knee = of(LEG.knee), ankle = of(LEG.ankle);
  const upper = knee.clone().sub(hip).normalize(), lower = ankle.clone().sub(knee).normalize();
  const hinge = ankle.clone().sub(hip).normalize().cross(upper).normalize();
  return [
    { name: `thigh${side}`, parent: 'hips', at: hip.toArray(), to: knee.toArray(), r: 0.24, rest: limbRotation(upper, hinge, new Quaternion()) },
    { name: `shin${side}`, parent: `thigh${side}`, at: knee.toArray(), to: ankle.toArray(), r: 0.17, rest: limbRotation(lower, hinge, new Quaternion()) },
    { name: `foot${side}`, parent: `shin${side}`, at: ankle.toArray(), to: [ankle.x, 0.1, 1.4], r: 0.17 },
  ];
};

// -- tail ---------------------------------------------------------------------

/** From the root outwards; seen by the player it ends in the hook of a question mark. */
const TAIL: (readonly [number, number, number, number])[] = [
  [-0.2, 0.2, -0.75, 0.15], [-0.85, 0.0, -1.05, 0.15], [-1.5, 0.12, -1.2, 0.145], [-1.92, 0.58, -1.25, 0.14], [-1.98, 1.1, -1.25, 0.135],
  [-1.8, 1.52, -1.22, 0.13], [-1.58, 1.94, -1.2, 0.125], [-1.62, 2.44, -1.18, 0.12], [-1.98, 2.8, -1.16, 0.115], [-2.45, 2.78, -1.14, 0.11],
  [-2.76, 2.42, -1.12, 0.105], [-2.66, 2.0, -1.1, 0.1], [-2.3, 1.94, -1.08, 0.07],
];

const tail = (): Shape =>
  tube(TAIL, 6)
    .skin(FUR)
    .paint(join(tube(TAIL.slice(-5), 6).grow(0.1)), FUR_BACK, 0.12)
    .fur({ amount: 0.045, width: 0.09, length: 0.34, from: [-0.6, -1.4, -1.2], seed: 31 });

export const TAIL_BONES: BoneDef[] = TAIL.slice(0, -1).map(([x, y, z, r], i) => ({
  name: `tail${i}`, parent: i === 0 ? 'hips' : `tail${i - 1}`, at: [x, y, z], to: TAIL[i + 1].slice(0, 3) as unknown as Vec3, r,
}));

// -- cushions -----------------------------------------------------------------

export const CUSHION: Vec3 = [0, -0.55, -0.15];

/** Two cushions bring her up to the table; only the edge of the upper one shows. */
function cushions(): { cloth: Shape; piping: Shape } {
  const pillow = (w: number, h: number, d: number) =>
    blend(0.25, box(w, h * 0.45, d, 0.12), ellipsoid(w * 0.8, h, d * 0.8)).noise({ amount: 0.03, size: 0.5, seed: 3 });
  const rim = (w: number, d: number): Shape => {
    const points = [[-w, -d], [0, -d * 1.02], [w, -d], [w * 1.02, 0], [w, d], [0, d * 1.02], [-w, d], [-w * 1.02, 0], [-w, -d]] as const;
    return tube(points.map(([x, z]) => [x, 0, z, 0.045] as const), 5);
  };
  const knot = blend(0.03, sphere(0.09), limb([0, -0.05, 0], [0, -0.32, 0], 0.07, 0.1));
  const upper = (s: Shape) => s.rotate(0, 6, 0).at(0, 0.0, -0.18);
  return {
    cloth: join(
      upper(pillow(1.24, 0.34, 0.9)).skin(VELVET),
      pillow(1.36, 0.36, 0.95).rotate(0, -7, 0).at(0.04, -0.62, -0.2).skin(TERRACOTTA),
    ),
    piping: upper(join(rim(1.24, 0.9), knot.at(1.28, 0, 0.92).mirrored())).skin(BRAID),
  };
}

export const extraBones = (): BoneDef[] => [
  ...legBones('L'), ...legBones('R'), ...TAIL_BONES,
  { name: 'cushion', parent: 'hips', at: CUSHION, r: 1 },
];

const TRUNK = ['hips', 'spine', 'chest', 'collarL', 'collarR'];

/** The waistcoat's shoulders go with the joints that the arms turn about. */
const SHOULDERS: BoneMask[] = (['L', 'R'] as const).map((side) => (
  { bone: `collar${side}`, mask: sphere(0.4).at(side === 'L' ? PLAN.shoulder[0] : -PLAN.shoulder[0], PLAN.shoulder[1], PLAN.shoulder[2]), soft: 0.22 }
));

const digits = (side: 'L' | 'R', plan: BodyPlan) =>
  [...plan.hand.fingers.map((_, i) => i), 'T'].flatMap((d) => [`${side}${d}a`, `${side}${d}b`]);

export function bodyParts(plan: BodyPlan): SculptPart[] {
  const { cloth, gold } = torso();
  const seat = cushions();
  const limbs = (names: string[]) => names.flatMap((n) => [`${n}L`, `${n}R`]);
  return [
    { name: 'torso', shape: cloth, cell: 0.058, bones: TRUNK, sharpness: 3, boneMasks: SHOULDERS, shadedBy: ['bib', 'legs'] },
    { name: 'gold', shape: gold, cell: 0.029, bones: TRUNK, sharpness: 3, boneMasks: SHOULDERS },
    { name: 'bib', shape: bib(), cell: 0.05, bones: ['chest', 'neck', 'head'], sharpness: 1.5, shadedBy: ['torso'] },
    {
      name: 'arms', shape: arms(plan), cell: 0.041, sharpness: 5,
      bones: (['L', 'R'] as const).flatMap((s) => [`upper${s}`, `fore${s}`, `twist${s}`, `hand${s}`, ...digits(s, plan)]),
    },
    { name: 'legs', shape: legs(), cell: 0.047, bones: ['hips', ...limbs(['thigh', 'shin', 'foot'])], sharpness: 5, shadedBy: ['torso'] },
    { name: 'tail', shape: tail(), cell: 0.062, bones: TAIL_BONES.map((b) => b.name), sharpness: 5 },
    { name: 'cushions', shape: seat.cloth, cell: 0.105, bones: 'cushion', shadedBy: ['torso', 'legs'] },
    { name: 'piping', shape: seat.piping, cell: 0.05, bones: 'cushion' },
  ];
}
