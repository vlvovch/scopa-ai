// La Maschera's standing collar, cape, coat, lace and white gloves.
// Seat space.

import { Quaternion, Vector3 } from 'three';
import { armPlan, SEATED, type BodyPlan } from '../rig/body';
import { handShape, type HandSpec } from '../rig/hand';
import type { BoneDef } from '../rig/skeleton';
import { alongY, SurfaceProbe } from '../sculpt/place';
import {
  blend, box, cylinder, ellipsoid, halfSpace, join, lathe, limb, slab, sphere, torus, tube, type Shape, type Vec3,
} from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { EYE } from './head';
import { GOLD, KID, LACE, LINING, MIDNIGHT, RUBY, SILK, SKIN, VELVET } from './materials';

/** Slender, with long fingers: the hands have to do the talking. */
const GLOVED_HAND: HandSpec = {
  palm: [0.225, 0.27, 0.1],
  fingers: [
    { base: [0.216, 0.46, 0], direction: [0.385, 1, 0], lengths: [0.31, 0.27], radii: [0.079, 0.062] },
    { base: [0.072, 0.5, 0], direction: [0.123, 1, 0], lengths: [0.34, 0.29], radii: [0.081, 0.064] },
    { base: [-0.072, 0.49, 0], direction: [-0.125, 1, 0], lengths: [0.32, 0.27], radii: [0.079, 0.062] },
    { base: [-0.211, 0.43, 0], direction: [-0.398, 1, 0], lengths: [0.26, 0.22], radii: [0.074, 0.057] },
  ],
  thumb: { base: [0.15, 0.11, 0.04], direction: [0.8, 0.58, 0.18], lengths: [0.28, 0.23], radii: [0.1, 0.072] },
};

/** Sits upright, long in the neck, the shoulders low. */
export const PLAN: BodyPlan = {
  ...SEATED,
  neck: [0, 1.98, -0.18],
  skull: [0, 2.6, -0.1],
  head: [0, 3.345, 0.08],
  collar: [0.3, 1.78, -0.14],
  shoulder: [0.98, 1.6, -0.12],
  elbow: [1.56, 0.46, 0.22],
  wrist: [1.24, 0.42, 1.58],
  armRadius: 0.25,
  hand: GLOVED_HAND,
  eye: EYE,
};

/** The open neck, folded linen and the velvet collar are separate pieces. */
const neck = () => blend(0.09, limb([0, 1.63, -0.13], [0, 2.84, -0.02], 0.404, 0.341), ellipsoid(0.41, 0.34, 0.43).at(0, 2.77, -0.02)).skin(SKIN);

function cravat(): Shape {
  const folds = [-12, 12, -10].map((a, i) =>
    ellipsoid(0.53 - i * 0.04, 0.158, 0.49 - i * 0.035)
      .rotate(-6, 0, a)
      .at(0, 1.834 + 0.125 * i, -0.036),
  );
  return blend(
    0.043,
    ...folds,
    tube([[0, 1.68, 0.6, 0.16], [0.225, 1.87, 0.385, 0.117], [0.412, 2.08, 0.089, 0.064]], 5).mirrored(),
    ellipsoid(0.235, 0.176, 0.225).at(0, 1.78, 0.502),
  ).skin(LACE);
}

function collar(): Shape {
  const outer = lathe([[0.4, 1.7], [0.65, 1.73], [0.71, 2.0], [0.79, 2.32], [0.7, 2.33], [0.52, 2.04], [0.39, 1.85]], 0.037, 3)
    .stretch(1, 1, 0.94)
    .rotate(-14, 0, 0)
    .at(0, 0.04, 0.32)
    .cut(
      0.045,
      slab([[-0.1, 1.45], [0.1, 1.45], [0.79, 2.85], [-0.79, 2.85]], 1.3).at(0, 0, 1.38),
    );
  const lip = tube([[0.128, 1.69, 0.62, 0.054], [0.391, 1.92, 0.52, 0.051], [0.518, 2.041, 0.42, 0.054], [0.63, 2.18, 0.223, 0.05], [0.731, 2.233, -0.018, 0.04]], 6).mirrored();
  return join(outer.skin(SILK).paint(ellipsoid(0.8, 1, 0.68).at(0, 2.31, -0.22), LINING, 0.045), lip.skin(GOLD));
}

// -- cape ---------------------------------------------------------------------

/** The cape hangs from the back of the collar. Keep its front edge behind
 * both shoulder joints, including when the arms reach across the chest. */
function cape(): { cloth: Shape; gold: Shape } {
  const edge = [[0, 1.87], [0.73, 1.79], [1.18, 1.62], [1.49, 1.22], [1.7, 0.65], [1.88, -0.19], [2.0, -1.18]] as const;
  const hem = [...edge, [0, -1.24] as const, ...edge.slice(1).reverse().map(([x, y]) => [-x, y] as const)];
  const back = slab(hem, 0.105, 0.065, 4).at(0, 0, -1.03);
  // Folds from the collar fan out towards the hem.
  const folds = [0.49, 0.94, 1.39, 1.79].map((x) => tube([
    [x * 0.26, 1.76, -0.84, 0.09], [x * 0.63, 1.32, -0.86, 0.12],
    [x * 0.92, 0.36, -0.84, 0.135], [x, -1.1, -0.91, 0.16],
  ], 4).mirrored());
  const selvedge = tube(edge.map(([x, y]) => [x, y, -0.94, 0.116] as const), 5).mirrored();
  const cloth = blend(0.08, back, selvedge, ...folds).skin(MIDNIGHT);
  const cord = tube(edge.map(([x, y]) => [x, y, -0.815, 0.037] as const), 5);
  return { cloth, gold: cord.mirrored().skin(GOLD) };
}

/** A brooch with a chain: it holds the cape together over the lace. */
function clasp(): Shape {
  const oval = blend(0.015,
    cylinder(0.17, 0.035, 0.03).rotate(90, 0, 0),
    ...Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * 2 * Math.PI;
      return sphere(0.036).at(Math.cos(a) * 0.175, Math.sin(a) * 0.175, 0.01);
    }),
  );
  const stone = sphere(0.12).stretch(1, 1, 0.62).at(0, 0, 0.035).skin(RUBY);
  const drop = blend(0.01, limb([0, -0.17, 0], [0, -0.25, 0], 0.018), sphere(0.045).stretch(1, 1.35, 1).at(0, -0.31, 0.01));
  return join(join(oval, drop).skin(GOLD).paint(sphere(0.062).at(0, -0.31, 0.01), RUBY, 0.008), stone)
    .rotate(-14, 0, 0).at(0, 1.74, 0.78);
}

// -- coat ---------------------------------------------------------------------

function coat(): { cloth: Shape; gold: Shape } {
  const body = blend(0.35,
    ellipsoid(0.86, 0.82, 0.62).at(0, 1.1, -0.18),
    ellipsoid(0.84, 0.85, 0.66).at(0, 0.25, -0.14),
    // The shoulder seam stays inside the gathered sleeve when the arm rises.
    limb([0.36, 1.64, -0.17], [0.886, 1.54, -0.12], 0.343, 0.305).mirrored(),
    ellipsoid(0.9, 0.8, 0.7).at(0, -0.65, -0.16),
  );
  const probe = new SurfaceProbe(body);
  const button = blend(0.015, cylinder(0.062, 0.022, 0.018), ellipsoid(0.04, 0.03, 0.04).at(0, 0.02, 0)).rotate(90, 0, 0);
  const row = [0.95, 0.7, 0.45, 0.2, -0.05, -0.3];
  const buttons = row.map((y) => probe.attach(button, [0.0, y, 3], [0, 0, -1], 0.02));
  /** Braid beside the buttons, and a loop to each of them. */
  const frogs = row.flatMap((y) => [1, -1].map((side) =>
    tube(Array.from({ length: 5 }, (_, i) => {
      const { at, normal } = probe.hit([side * (0.05 + 0.075 * i), y + 0.03 * Math.sin((i / 4) * Math.PI), 3], [0, 0, -1]);
      return [at[0] + normal[0] * 0.012, at[1] + normal[1] * 0.012, at[2] + normal[2] * 0.012, 0.02] as const;
    }), 3)));
  // The braid goes from the clasp to each armhole along the fitted yoke.
  const slope = 0.92, height = 1.82;
  const yoke = halfSpace([-slope, -1, 0], [0, height, 0]).mirrored();
  const cord = (offset: number, radius: number, wave = 0) => tube(Array.from({ length: 25 }, (_, i) => {
    const x = 0.14 + 0.028 * i, y = height - slope * x + offset + wave * Math.sin(i * Math.PI / 3);
    const { at, normal } = probe.hit([x, y, 3], [0, 0, -1]);
    return [x + normal[0] * 0.014, y + normal[1] * 0.014, at[2] + normal[2] * 0.014, radius] as const;
  }), 2).mirrored();
  const cloth = body.skin(VELVET).paint(yoke, MIDNIGHT, 0.042).cut(0.02, box(0.008, 2, 1, 0).at(0, 0, 1.2));
  const gold = join(...buttons, ...frogs, cord(0, 0.034), cord(0.248, 0.021), cord(0.125, 0.018, 0.066)).skin(GOLD);
  return { cloth, gold };
}

/** Three falls of lace under the brooch. */
function jabot(): Shape {
  /** One fall, lying in the xy plane: gathered at the top, spreading into scallops. */
  const fall = (width: number, length: number, lobes: number, lean: number): Shape => {
    const lobe = (i: number) => {
      const u = ((i + 0.5) / lobes) * 2 - 1;
      return [u * width, -length * (1 - 0.2 * u * u)] as const;
    };
    const ends = Array.from({ length: lobes }, (_, i) => lobe(i));
    const outline = [[-0.1, 0], [-width * 0.62, -length * 0.45], ...ends.flatMap(([x, y], i) => {
      const half = width / lobes;
      return i === 0 ? [[x - half, y + 0.1], [x, y - 0.03]] : [[x - half, y + 0.075], [x, y - 0.03]];
    }), [ends[lobes - 1][0] + width / lobes, ends[lobes - 1][1] + 0.1], [width * 0.62, -length * 0.45], [0.1, 0]] as [number, number][];
    // Pleats fan out from the gathering, every scallop on top of one
    const pleats = ends.map(([x, y]) => tube([[x * 0.2, 0, 0.0, 0.03], [x * 0.75, y * 0.55, 0.045, 0.05], [x, y + 0.05, 0.02, 0.055]], 4));
    const eyelets = ends.flatMap(([x, y]) => [[-0.032, 0.06], [0.032, 0.06]].map(([dx, dy]) => cylinder(0.0165, 0.15, 0).rotate(90, 0, 0).at(x + dx, y + dy, 0)));
    return blend(0.05, slab(outline, 0.032, 0.02, 3), ...pleats).cut(0.006, ...eyelets).rotate(lean, 0, 0);
  };
  return join(
    fall(0.46, 0.98, 7, 4).at(0, 1.6, 0.5),
    fall(0.38, 0.68, 6, 2).at(0, 1.62, 0.59),
    fall(0.29, 0.4, 5, -4).at(0, 1.64, 0.68),
  ).skin(LACE);
}

// -- arms ---------------------------------------------------------------------

interface ArmShapes { braid: Shape; sleeve: Shape; gold: Shape; lace: Shape; glove: Shape }

function arms(): ArmShapes {
  const arm = armPlan(PLAN, 'L');
  const fore = arm.wrist.clone().sub(arm.elbow);
  const on = (t: number): Vec3 => arm.elbow.clone().addScaledVector(fore, t).toArray();
  const shoulder = arm.shoulder.toArray(), elbow = arm.elbow.toArray();
  const axis = alongY(fore.toArray());
  const length = fore.length();
  /** Modelled along +y with the origin at the elbow. */
  const onFore = (shape: Shape): Shape => shape.place(axis, elbow);

  // The cuff is turned back as wide as the fashion wants it
  const CUFF = [0.4, 0.68] as const;
  const cuffForm = lathe([[0.235, CUFF[1] * length], [0.33, CUFF[1] * length + 0.01], [0.375, CUFF[0] * length], [0.27, CUFF[0] * length - 0.02]], 0.03);
  const upper = arm.elbow.clone().sub(arm.shoulder);
  const top = (s: Shape) => s.place(alongY(upper.toArray()), shoulder);
  const gather = top(lathe([[0, -0.25], [0.2, -0.21], [0.32, -0.05], [0.341, 0.25], [0.334, 0.47], [0.35, 0.612], [0.25, 0.64], [0, 0.63]], 0.035, 3));
  const sleeve = blend(0.1,
    gather,
    limb(shoulder, elbow, 0.245, 0.25),
    limb(elbow, on(0.6), 0.25, 0.215),
  ).noise({ amount: 0.035, size: 0.3, seed: 8, where: top(halfSpace([0, -1, 0], [0, 0.74, 0])) });
  const ring = (radius: number, t: number, r: number) =>
    tube(Array.from({ length: 21 }, (_, i) => {
      const a = (i / 20) * 2 * Math.PI;
      return [Math.cos(a) * radius, t * length, Math.sin(a) * radius, r] as const;
    }), 1);
  const studs = [0, 1, 2].map((i) => sphere(0.05).stretch(1, 1, 0.7).at(0.355, (0.47 + 0.075 * i) * length, 0));
  // A fitted shoulder cap carries the colour and gold edge of the cape.
  // It follows the sleeve, leaving the whole arm free of the hanging cloth.
  const cap = top(halfSpace([0, 1, 0], [0, 0.624, 0]));
  const trim = top(join(torus(0.38, 0.036).at(0, 0.606, 0), torus(0.379, 0.028).at(0, 0.455, 0)));
  const gold = onFore(join(ring(0.375, CUFF[0], 0.03), ring(0.335, CUFF[1], 0.026), ...[0, 110, 180, 250].flatMap((a) => studs.map((s) => s.rotate(0, a, 0))))).skin(GOLD);

  // A single row of scalloped lace keeps the open loops distinct on small screens.
  const frill = (): Shape => {
    const loops = 10, long = 0.2, radius = 0.25, y = 0.66 * length, flare = 0.08;
    /** A point of the frill: turns of a loop around the wrist, and the way down it (1 = the edge of the band). */
    const at = (loop: number, down: number, r: number) => {
      const a = (loop / loops) * 2 * Math.PI, out = radius + flare * down + 0.02 * Math.sin(loop * Math.PI);
      return [Math.sin(a) * out, y + long * down, Math.cos(a) * out, r] as const;
    };
    return blend(0.012,
      lathe([[radius - 0.03, y], [radius + 0.03, y], [radius + flare + 0.028, y + long], [radius + flare - 0.028, y + long]], 0.01),
      ...Array.from({ length: loops }, (_, i) => blend(0.01,
        tube([at(i, 0.9, 0.027), at(i + 0.06, 1.35, 0.028), at(i + 0.5, 1.72, 0.03), at(i + 0.94, 1.35, 0.028), at(i + 1, 0.9, 0.027)], 2),
        tube([at(i + 0.5, 0.9, 0.024), at(i + 0.5, 1.7, 0.028)]),
      )),
    );
  };
  const lace = onFore(frill()).skin(LACE);

  // Rows of the hand's frame; the left hand is the mirror image of the modelled one
  const q: Quaternion = arm.hand;
  const x = new Vector3(1, 0, 0).applyQuaternion(q), y = new Vector3(0, 1, 0).applyQuaternion(q), z = new Vector3(0, 0, 1).applyQuaternion(q);
  // Three seams on the back, as on every good pair of gloves
  const points = [0.1, 0, -0.105].map((px) => tube([[px * 0.75, 0.2, -0.13, 0.012], [px, 0.44, -0.125, 0.012]], 2));
  const hand = handShape(PLAN.hand).cut(0.012, ...points)
    .flipped().place([x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z], arm.wrist.toArray());
  const glove = blend(0.08, limb(on(0.6), arm.wrist.toArray(), 0.17, 0.135), hand).skin(KID);
  return {
    sleeve: join(sleeve.skin(VELVET).paint(cap, MIDNIGHT, 0.032), onFore(cuffForm).skin(VELVET)).mirrored(),
    braid: trim.skin(GOLD).mirrored(),
    gold: gold.mirrored(), lace: lace.mirrored(), glove: glove.mirrored(),
  };
}

// -- bones --------------------------------------------------------------------

/** The two edges can swing out independently behind the shoulders. */
export const capeBones = (): BoneDef[] => (['L', 'R'] as const).map((side) => {
  const m = side === 'L' ? 1 : -1;
  return { name: `wing${side}`, parent: 'chest', at: [0.75 * m, 1.65, -0.96], to: [1.7 * m, -0.8, -0.96], r: 0.55 };
});

const TRUNK = ['hips', 'spine', 'chest', 'collarL', 'collarR'];
const both = (...names: string[]) => names.flatMap((n) => [`${n}L`, `${n}R`]);
const digits = (side: 'L' | 'R') => [...GLOVED_HAND.fingers.map((_, i) => i), 'T'].flatMap((d) => [`${side}${d}a`, `${side}${d}b`]);

export function bodyParts(): SculptPart[] {
  const { cloth: capeCloth, gold: capeGold } = cape();
  const { cloth: coatCloth, gold: coatGold } = coat();
  const { sleeve, braid, gold: cuffGold, lace, glove } = arms();
  // The collar holds the centre of the cape. Its sides give way independently
  // to the elbows, and the hem stays down at the seat when the guest leans.
  const trailing = {
    bones: 'chest',
    boneMasks: [
      { bone: 'wingL', mask: halfSpace([-1, 0, 0], [0.58, 0, 0]), soft: 0.44 },
      { bone: 'wingR', mask: halfSpace([1, 0, 0], [-0.58, 0, 0]), soft: 0.44 },
      { bone: 'hips', mask: halfSpace([0, 1, 0], [0, 0.03, 0]), soft: 0.86 },
    ],
  };
  return [
    { name: 'neck', shape: neck(), cell: 0.068, bones: ['head', 'neck', 'chest'], sharpness: 2.2, shadedBy: ['cravat'], occlusionReach: 0.25 },
    { name: 'cravat', shape: cravat(), cell: 0.047, bones: ['neck', 'chest'], sharpness: 2.4, occlusionReach: 0.2 },
    { name: 'collar', shape: collar(), cell: 0.05, bones: ['chest', ...both('collar')], sharpness: 2, occlusionReach: 0.24 },
    { name: 'cape', shape: capeCloth, cell: 0.079, ...trailing, shadedBy: ['collar'] },
    { name: 'capeGold', shape: capeGold, cell: 0.028, ...trailing, occlusionReach: 0.15 },
    { name: 'clasp', shape: clasp(), cell: 0.026, bones: 'chest', occlusionReach: 0.15 },
    { name: 'coat', shape: coatCloth, cell: 0.082, bones: TRUNK, sharpness: 3, shadedBy: ['jabot'] },
    { name: 'coatGold', shape: coatGold, cell: 0.022, bones: TRUNK, sharpness: 3, occlusionReach: 0.15 },
    { name: 'jabot', shape: jabot(), cell: 0.03, bones: ['chest', 'spine'], sharpness: 3, shadedBy: ['clasp'], occlusionReach: 0.3 },
    { name: 'sleeves', shape: sleeve, cell: 0.063, bones: both('upper', 'fore') },
    { name: 'shoulderGold', shape: braid, cell: 0.033, bones: both('upper', 'fore'), occlusionReach: 0.08 },
    { name: 'cuffGold', shape: cuffGold, cell: 0.033, bones: both('fore'), occlusionReach: 0.15 },
    { name: 'lace', shape: lace, cell: 0.035, bones: both('fore', 'twist'), occlusionReach: 0.25 },
    {
      name: 'gloves', shape: glove, cell: 0.028, sharpness: 6,
      bones: (['L', 'R'] as const).flatMap((s) => [`fore${s}`, `twist${s}`, `hand${s}`, ...digits(s)]),
    },
  ];
}
