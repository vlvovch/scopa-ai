// La Maschera around and below the mask: the black silk hood, the cape with
// its lining, the coat, lace at the throat and the wrists, white gloves.
// Seat space.

import { Quaternion, Vector3 } from 'three';
import { armPlan, SEATED, type BodyPlan } from '../rig/body';
import { handShape, type HandSpec } from '../rig/hand';
import type { BoneDef } from '../rig/skeleton';
import { alongY, SurfaceProbe } from '../sculpt/place';
import {
  blend, box, cylinder, ellipsoid, halfSpace, join, lathe, limb, slab, sphere, tube, type Shape, type Vec3,
} from '../sculpt/sdf';
import type { BoneMask, SculptPart } from '../sculpt/sculptor';
import { EYE, FACE_OPENING } from './head';
import { GOLD, KID, LACE, LINING, MIDNIGHT, RUBY, SILK, VELVET } from './materials';

/** Slender, with long fingers: the hands have to do the talking. */
const GLOVED_HAND: HandSpec = {
  palm: [0.225, 0.27, 0.1],
  fingers: [
    { base: [0.185, 0.46, 0], direction: [0.13, 1, 0], lengths: [0.31, 0.27], radii: [0.086, 0.066] },
    { base: [0.062, 0.5, 0], direction: [0.045, 1, 0], lengths: [0.34, 0.29], radii: [0.089, 0.068] },
    { base: [-0.064, 0.49, 0], direction: [-0.045, 1, 0], lengths: [0.32, 0.27], radii: [0.086, 0.066] },
    { base: [-0.182, 0.43, 0], direction: [-0.15, 1, 0], lengths: [0.26, 0.22], radii: [0.078, 0.06] },
  ],
  thumb: { base: [0.15, 0.11, 0.04], direction: [0.8, 0.58, 0.18], lengths: [0.28, 0.23], radii: [0.1, 0.072] },
};

/** Sits upright, long in the neck, the shoulders low. */
export const PLAN: BodyPlan = {
  ...SEATED,
  neck: [0, 1.98, -0.18],
  skull: [0, 2.44, -0.1],
  head: [0, 3.24, 0.08],
  collar: [0.3, 1.78, -0.14],
  shoulder: [0.98, 1.6, -0.12],
  elbow: [1.56, 0.46, 0.22],
  wrist: [1.24, 0.42, 1.58],
  armRadius: 0.25,
  hand: GLOVED_HAND,
  eye: EYE,
};

const [, HEAD_Y, HEAD_Z] = PLAN.head;

// -- hood ---------------------------------------------------------------------

/** The covered head; over the brow the silk comes forward over the edge of the mask. */
const skull = (): Shape[] => [
  ellipsoid(1.02, 1.04, 1.02).at(0, HEAD_Y + 0.12, HEAD_Z - 0.14),
  ellipsoid(0.62, 0.3, 0.42).at(0, HEAD_Y + 0.8, HEAD_Z + 0.56),
];

/** The zendale: drawn close around the mask, falling in folds onto the shoulders. */
function hood(): Shape {
  const head = blend(0.25,
    ...skull(),
    limb([0, HEAD_Y - 0.6, -0.02], [0, 1.9, -0.12], 0.8, 0.62),
  );
  // It widens from the cheeks to the shoulders without a neck in between
  const mantle = blend(0.3,
    ellipsoid(1.42, 0.62, 0.86).at(0, 1.55, -0.12),
    ellipsoid(0.86, 0.75, 0.72).at(0, 2.02, -0.1),
  );
  // Broad soft folds, uneven, that open towards the shoulders
  const folds = [[-104, 0.1], [-72, 0.15], [-44, 0.1], [36, 0.12], [62, 0.16], [96, 0.12]].map(([degrees, wide]) => {
    const a = (degrees * Math.PI) / 180, x = Math.sin(a), z = Math.cos(a);
    return tube([
      [x * 0.84, HEAD_Y - 0.35, z * 0.7 - 0.1, 0.05], [x * 0.84, 2.42, z * 0.7 - 0.1, wide], [x * 1.12, 1.9, z * 0.76 - 0.12, wide * 1.3], [x * 1.5, 1.34, z * 0.86 - 0.14, wide * 1.5],
    ], 3);
  });
  const cloth = blend(0.24, blend(0.34, head, mantle), ...folds);
  // Low on the forehead, with a slight peak: seen when the hat comes off
  const face = slab(FACE_OPENING, 1, 0.05).at(0, HEAD_Y, HEAD_Z + 0.95);
  const hem = slab([[-2.4, 1.36], [-1.2, 1.46], [-0.62, 1.42], [-0.16, 1.86], [0.16, 1.86], [0.62, 1.42], [1.2, 1.46], [2.4, 1.36], [2.4, -2], [-2.4, -2]], 3, 0.02);
  return cloth.skin(SILK)
    // Hollow only where the mantle hangs free
    .cut(0.05, face, hem, cloth.grow(-0.15).keep(0.1, halfSpace([0, 1, 0], [0, 1.95, 0])))
    .noise({ amount: 0.02, size: 0.42, seed: 2 });
}

/** The rolled hem around the mask, and a line of gold thread along the mantle. */
function hoodHem(): Shape {
  const probe = new SurfaceProbe(blend(0.25, ...skull()));
  const roll = [...FACE_OPENING, FACE_OPENING[0]].map(([x, y]) => {
    const { at } = probe.hit([x * 1.03, HEAD_Y + y * 1.02, 4], [0, 0, -1]);
    return [at[0], at[1], Math.max(at[2], HEAD_Z + 0.1), 0.06] as const;
  });
  return tube(roll, 2).skin(SILK);
}

// -- cape ---------------------------------------------------------------------

/** Outline of the cape's opening on the figure's left, from the throat down; the other side mirrors it. */
const FRONT = [[0.1, 1.96], [0.5, 1.5], [0.95, 1.0], [1.34, 0.66], [1.62, 0.36], [1.7, -0.1], [1.72, -1.3]] as const;

function capeForm(): Shape {
  const arm = armPlan(PLAN, 'L');
  const trunk = lathe([[0, 2.0], [0.55, 1.9], [1.05, 1.62], [1.45, 1.22], [1.72, 0.6], [1.86, -0.2], [1.98, -1.3], [0, -1.3]], 0.08, 4)
    .stretch(1, 1, 0.56).at(0, 0, -0.2);
  const shoulder = blend(0.2,
    limb([1.0, 1.49, -0.11], arm.elbow.toArray(), 0.4, 0.44),
    limb([0.5, 1.62, -0.12], [1.0, 1.49, -0.11], 0.3, 0.4),
  ).mirrored();
  // Folds fall from the shoulder: deep ones at the side, shallow ones in front
  const folds = [[0.62, 0.42], [0.92, 0.5], [1.2, 0.5], [1.42, 0.34], [1.55, 0.05], [1.5, -0.35]].map(([x, z], i) =>
    tube([[x * 0.6, 1.72, z * 0.5 - 0.1, 0.05], [x * 0.92, 1.3, z * 0.75, 0.09], [x * 1.12, 0.5, z * 0.7, 0.13], [x * 1.22, -1.2, z * 0.6 - 0.05 * i, 0.15]], 3)).map((f) => f.mirrored());
  return blend(0.16, blend(0.28, trunk, shoulder), ...folds);
}

const openingOf = (outline: readonly (readonly [number, number])[], shift = 0): Shape =>
  slab([...outline.map(([x, y]) => [x - shift, y] as const), ...[...outline].reverse().map(([x, y]) => [-x + shift, y] as const)], 2, 0.02).at(0, 0, 2.0);

function cape(): { cloth: Shape; gold: Shape } {
  const form = capeForm();
  const opening = openingOf(FRONT);
  const cloth = form.grow(-0.075).shell(0.15).skin(MIDNIGHT).paint(form.grow(-0.075), LINING, 0.012)
    .cut(0.02, opening, halfSpace([0, 1, 0], [0, -1.05, 0]), ellipsoid(0.55, 1, 0.5).at(0, 2.4, -0.12),
      // Behind the coat nobody will ever see it
      box(0.72, 2, 1, 0.1).at(0, -1.0, -1.1));

  // The border: a cord along the edge, a running scroll beside it, a second cord
  const probe = new SurfaceProbe(form);
  const smooth = Array.from({ length: 49 }, (_, i) => {
    const s = (i / 48) * (FRONT.length - 2.001), n = Math.floor(s), f = s - n;
    const p = [FRONT[Math.max(0, n - 1)], FRONT[n], FRONT[n + 1], FRONT[Math.min(FRONT.length - 1, n + 2)]];
    const mix = (d: 0 | 1) => 0.5 * (2 * p[1][d] + (p[2][d] - p[0][d]) * f + (2 * p[0][d] - 5 * p[1][d] + 4 * p[2][d] - p[3][d]) * f * f + (3 * p[1][d] - p[0][d] - 3 * p[2][d] + p[3][d]) * f ** 3);
    return [mix(0), mix(1)] as const;
  });
  const edge = smooth.map(([x, y]) => probe.hit([x, y, 4], [0, 0, -1]));
  /** On the cloth, `out` beside the edge and `lift` above it. */
  const beside = (i: number, out: number, lift: number): Vec3 => {
    const a = edge[Math.max(0, i - 1)].at, b = edge[Math.min(48, i + 1)].at, { at, normal: n } = edge[i];
    const along = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const across = [n[1] * along[2] - n[2] * along[1], n[2] * along[0] - n[0] * along[2], n[0] * along[1] - n[1] * along[0]];
    const step = -out / Math.hypot(...across);
    const beside = probe.hit([0, 1, 2].map((d) => at[d] + across[d] * step + n[d] * 0.3) as unknown as Vec3, [-n[0], -n[1], -n[2]]);
    return [0, 1, 2].map((d) => beside.at[d] + beside.normal[d] * lift) as unknown as Vec3;
  };
  const cord = (out: number, r: number) => tube(smooth.map((_, i) => [...beside(i, out, r * 0.4), r] as const), 1);
  const wave = tube(smooth.map((_, i) => [...beside(i, 0.15 + 0.052 * Math.sin(i * 0.92), 0.016), 0.019] as const), 2);
  const leaves = smooth.flatMap((_, i) => {
    if (i % 3 !== 1 || i > 45) return [];
    const side = Math.sin(i * 0.92) > 0 ? -1 : 1;
    const a = beside(i, 0.15 + side * 0.02, 0.016), b = beside(Math.min(48, i + 1), 0.15 + side * 0.062, 0.016);
    return [limb(a, b, 0.012, 0.03)];
  });
  // Both cords end in a crosspiece with tassels, seen when the arms open the cape
  const corner = [0.02, 0.143, 0.265].map((out) => beside(48, out, 0.02));
  const tassels = corner.map(([x, y, z]) => limb([x, y - 0.03, z], [x + 0.02, y - 0.17, z], 0.026, 0.044));
  const gold = join(cord(0.02, 0.04), cord(0.265, 0.02), wave, ...leaves, limb(corner[0], corner[2], 0.034), ...tassels).mirrored().skin(GOLD);
  return { cloth, gold };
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
    limb([-0.6, 1.55, -0.14], [0.6, 1.55, -0.14], 0.33),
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
  return { cloth: body.skin(VELVET).cut(0.02, box(0.008, 2, 1, 0).at(0, 0, 1.2)), gold: join(...buttons, ...frogs).skin(GOLD) };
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

interface ArmShapes { sleeve: Shape; gold: Shape; lace: Shape; glove: Shape }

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
  const sleeve = blend(0.1,
    // Its round end stays under the cape however the arm turns
    limb(shoulder, elbow, 0.26, 0.25),
    limb(elbow, on(0.6), 0.25, 0.215),
  ).noise({ amount: 0.035, size: 0.3, seed: 8 });
  const ring = (radius: number, t: number, r: number) =>
    tube(Array.from({ length: 21 }, (_, i) => {
      const a = (i / 20) * 2 * Math.PI;
      return [Math.cos(a) * radius, t * length, Math.sin(a) * radius, r] as const;
    }), 1);
  const studs = [0, 1, 2].map((i) => sphere(0.05).stretch(1, 1, 0.7).at(0.355, (0.47 + 0.075 * i) * length, 0));
  const gold = onFore(join(ring(0.375, CUFF[0], 0.03), ring(0.335, CUFF[1], 0.026), ...[0, 110, 180, 250].flatMap((a) => studs.map((s) => s.rotate(0, a, 0))))).skin(GOLD);

  // Two rows of lace fall over the hand: a flared band each, edged with open loops
  const frill = (from: number, radius: number, long: number, flare: number, loops: number, turn: number): Shape => {
    /** A point of the frill: turns of a loop around the wrist, and the way down it (1 = the edge of the band). */
    const at = (loop: number, down: number, r: number) => {
      const a = ((loop + turn) / loops) * 2 * Math.PI, out = radius + flare * down + 0.02 * Math.sin(loop * Math.PI);
      return [Math.sin(a) * out, from * length + long * down, Math.cos(a) * out, r] as const;
    };
    const y = from * length;
    return blend(0.012,
      lathe([[radius - 0.03, y], [radius + 0.03, y], [radius + flare + 0.028, y + long], [radius + flare - 0.028, y + long]], 0.01),
      ...Array.from({ length: loops }, (_, i) => blend(0.01,
        tube([at(i, 0.9, 0.027), at(i + 0.06, 1.35, 0.028), at(i + 0.5, 1.72, 0.03), at(i + 0.94, 1.35, 0.028), at(i + 1, 0.9, 0.027)], 2),
        tube([at(i + 0.5, 0.9, 0.024), at(i + 0.5, 1.7, 0.028)]),
      )),
    );
  };
  const lace = onFore(join(frill(0.66, 0.25, 0.2, 0.08, 10, 0), frill(0.62, 0.3, 0.13, 0.07, 10, 0.5))).skin(LACE);

  // Rows of the hand's frame; the left hand is the mirror image of the modelled one
  const q: Quaternion = arm.hand;
  const x = new Vector3(1, 0, 0).applyQuaternion(q), y = new Vector3(0, 1, 0).applyQuaternion(q), z = new Vector3(0, 0, 1).applyQuaternion(q);
  // Three seams on the back, as on every good pair of gloves
  const points = [0.1, 0, -0.105].map((px) => tube([[px * 0.75, 0.2, -0.13, 0.012], [px, 0.44, -0.125, 0.012]], 2));
  const hand = handShape(PLAN.hand).cut(0.012, ...points)
    .flipped().place([x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z], arm.wrist.toArray());
  const glove = blend(0.08, limb(on(0.6), arm.wrist.toArray(), 0.17, 0.135), hand).skin(KID);
  return {
    sleeve: join(sleeve, onFore(cuffForm)).skin(VELVET).mirrored(),
    gold: gold.mirrored(), lace: lace.mirrored(), glove: glove.mirrored(),
  };
}

// -- bones --------------------------------------------------------------------

/**
 * The sides of the cape: when an arm goes up, they open like wings; and what
 * lies over the upper arm and goes with it, cape and hem of the hood (loose.ts).
 */
export const capeBones = (): BoneDef[] => (['L', 'R'] as const).flatMap((side) => {
  const m = side === 'L' ? 1 : -1;
  return [
    { name: `wing${side}`, parent: `collar${side}`, at: [1.62 * m, 0.95, 0], to: [1.95 * m, -1, -0.2], r: 0.42 },
    { name: `drape${side}`, parent: `collar${side}`, at: armPlan(PLAN, side).shoulder.toArray() },
    { name: `hem${side}`, parent: `collar${side}`, at: armPlan(PLAN, side).shoulder.toArray() },
  ] satisfies BoneDef[];
});

/** The cloth around the upper arm, from one part of its length to another. */
const drapes = (bone: 'drape' | 'hem', from: number, to: number, radius: number, soft: number, forward = 0): BoneMask[] => (['L', 'R'] as const).map((side) => {
  const { shoulder, elbow } = armPlan(PLAN, side);
  const on = (t: number) => shoulder.clone().lerp(elbow, t).add(new Vector3(0, 0, forward)).toArray();
  return { bone: `${bone}${side}`, mask: limb(on(from), on(to), radius), soft };
});

const TRUNK = ['hips', 'spine', 'chest', 'collarL', 'collarR'];
const both = (...names: string[]) => names.flatMap((n) => [`${n}L`, `${n}R`]);
const digits = (side: 'L' | 'R') => [...GLOVED_HAND.fingers.map((_, i) => i), 'T'].flatMap((d) => [`${side}${d}a`, `${side}${d}b`]);

export function bodyParts(): SculptPart[] {
  const { cloth: capeCloth, gold: capeGold } = cape();
  const { cloth: coatCloth, gold: coatGold } = coat();
  const { sleeve, gold: cuffGold, lace, glove } = arms();
  // Not the upper arms: the edge would run up along them and fold sharply at the elbow
  const trailing = [...TRUNK, ...both('wing')], overArms = drapes('drape', 0.38, 0.8, 0.6, 0.3);
  return [
    {
      name: 'hood', shape: hood(), cell: 0.068, bones: ['head', 'neck', 'chest', ...both('collar')], sharpness: 2.6, occlusionReach: 0.6,
      // Around the mask it must not lag behind the head, or a gap opens
      boneMasks: [
        // The hem rides up on an arm that reaches forward
        ...drapes('hem', 0, 0.4, 0.66, 0.28, 0.14),
        { bone: 'head', mask: ellipsoid(1.4, 1.05, 1.5).at(0, HEAD_Y + 0.15, HEAD_Z + 0.1), soft: 0.3 },
      ],
    },
    { name: 'hoodHem', shape: hoodHem(), cell: 0.036, bones: 'head' },
    { name: 'cape', shape: capeCloth, cell: 0.066, bones: trailing, sharpness: 1.5, boneMasks: overArms, shadedBy: ['hood'] },
    { name: 'capeGold', shape: capeGold, cell: 0.026, bones: trailing, sharpness: 1.5, boneMasks: overArms, occlusionReach: 0.15 },
    { name: 'clasp', shape: clasp(), cell: 0.022, bones: 'chest', occlusionReach: 0.15 },
    { name: 'coat', shape: coatCloth, cell: 0.07, bones: TRUNK, sharpness: 3, shadedBy: ['jabot'] },
    { name: 'coatGold', shape: coatGold, cell: 0.022, bones: TRUNK, sharpness: 3, occlusionReach: 0.15 },
    { name: 'jabot', shape: jabot(), cell: 0.027, bones: ['chest', 'spine'], sharpness: 3, shadedBy: ['clasp'], occlusionReach: 0.3 },
    { name: 'sleeves', shape: sleeve, cell: 0.055, bones: both('upper', 'fore') },
    { name: 'cuffGold', shape: cuffGold, cell: 0.028, bones: both('fore'), occlusionReach: 0.15 },
    { name: 'lace', shape: lace, cell: 0.031, bones: both('fore', 'twist'), occlusionReach: 0.25 },
    {
      name: 'gloves', shape: glove, cell: 0.033, sharpness: 5,
      bones: (['L', 'R'] as const).flatMap((s) => [`fore${s}`, `twist${s}`, `hand${s}`, ...digits(s)]),
    },
  ];
}
