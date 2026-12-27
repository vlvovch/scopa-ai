// Furbo below the chin: waistcoat over a shirt with rolled sleeves, a dotted
// neckerchief, dark paws, and the tail. Seat space.

import { Quaternion, Vector3, Vector4 } from 'three';
import { handShape } from '../rig/hand';
import { armPlan, type BodyPlan } from '../rig/body';
import { SURFACES } from '../sculpt/materials';
import { alongY, SurfaceProbe } from '../sculpt/place';
import {
  blend, cylinder, ellipsoid, halfSpace, join, limb, slab, sphere, torus, tube, type Shape, type Vec3,
} from '../sculpt/sdf';
import type { BoneMask, SculptPart } from '../sculpt/sculptor';
import type { BoneDef } from '../rig/skeleton';
import { TONE } from './coat';
import { FUR, lock, tuft } from './head';

const LINEN = { ...SURFACES.cloth, color: 0xd6c8aa, weave: 0.35 };
const WOOL = { ...SURFACES.tweed, color: 0x2f4a38, weave: 0.8, fleck: 0.35 };
const BINDING = { ...SURFACES.silk, color: 0x274031, weave: 0.3, roughness: 0.65 };
const SCARF = { ...SURFACES.silk, color: 0x9e1f22, weave: 0.35, roughness: 0.6 };

/** An armhole goes round the head of the sleeve, a ball about the shoulder joint, and lets it turn in there. */
const armhole = ([x, y, z]: Vec3): Shape => ellipsoid(0.41, 0.45, 0.43).at(x + 0.01, y - 0.03, z).mirrored();

/** The clothed trunk, the binding of its edges, and its brass (which need finer meshes). */
function torso(plan: BodyPlan): { cloth: Shape; binding: Shape; brass: Shape } {
  const body = blend(0.35,
    ellipsoid(0.98, 0.8, 0.68).at(0, 1.12, -0.2),
    ellipsoid(1.0, 0.85, 0.75).at(0, 0.28, -0.12),
    limb([-0.7, 1.58, -0.14], [0.7, 1.58, -0.14], 0.36),
    // Down to the lap: when he jumps up, the table must not show an end
    ellipsoid(0.98, 0.8, 0.74).at(0, -0.65, -0.16),
  );
  const opening = slab([[-0.5, 2.6], [0.5, 2.6], [0.4, 1.75], [0.0, 0.88], [-0.4, 1.75]], 1, 0.02).at(0, 0, 1);
  const wool = body.grow(0.07), armholes = armhole(plan.shoulder);
  // Fills the armholes, wherever the sleeves are
  const shirt = blend(0.14, body, sphere(0.29).at(...plan.shoulder).mirrored()).noise({ amount: 0.02, size: 0.3 });
  const vest = wool
    .cut(0.03, opening, armholes)
    .cut(0.02, slab([[-0.012, -2], [0.012, -2], [0.012, 1], [-0.012, 1]], 1, 0).at(0, 0, 1))
    .skin(WOOL);
  const probe = new SurfaceProbe(wool);
  const button = cylinder(0.08, 0.03, 0.025).rotate(90, 0, 0);
  const buttons = [0.66, 0.36, 0.06, -0.24].map((y) => probe.attach(button, [0.09, y, 3], [0, 0, -1], 0.02));
  // The watch chain hangs from the middle button to the pocket
  const chain = tube(Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const { at, normal } = probe.hit([0.1 + 0.46 * t, 0.36 + 0.06 * t - 0.16 * Math.sin(Math.PI * t), 3], [0, 0, -1]);
    return [at[0] + normal[0] * 0.025, at[1], at[2] + normal[2] * 0.025, 0.024] as const;
  }), 3);
  const pocket = probe.attach(slab([[-0.17, -0.035], [0.17, -0.02], [0.17, 0.035], [-0.17, 0.02]], 0.03, 0.02), [0.58, 0.44, 3], [0, 0, -1])
    .skin(WOOL);
  return {
    cloth: join(shirt.skin(LINEN), vest, pocket),
    // Along the edge itself, where both forms meet
    binding: wool.shell(0.07).keep(0.03, join(armholes, opening).shell(0.07)).skin(BINDING),
    brass: join(...buttons, chain).skin(SURFACES.brass),
  };
}

function sleevesAndPaws(plan: BodyPlan): { sleeves: Shape; cuffs: BoneMask[]; paws: Shape } {
  const arm = armPlan(plan, 'L');
  const fore = arm.wrist.clone().sub(arm.elbow);
  const on = (t: number): Vec3 => arm.elbow.clone().addScaledVector(fore, t).toArray();
  const shoulder = arm.shoulder.toArray(), elbow = arm.elbow.toArray();
  const axis = alongY(fore.toArray());
  const cuff = (t: number, r: number, h: number) => cylinder(r, h, 0.055).place(axis, on(t));
  const sleeve = blend(0.12,
    // Its round end stays in the armhole however the arm turns
    limb(shoulder, elbow, 0.36, 0.3),
    ellipsoid(0.34, 0.3, 0.34).at(elbow[0] + 0.02, elbow[1] + 0.05, elbow[2]),
    limb(elbow, on(0.24), 0.3, 0.26),
  ).noise({ amount: 0.05, size: 0.34, seed: 8 });
  const sleeves = blend(0.02, sleeve, blend(0.02, cuff(0.25, 0.3, 0.1), cuff(0.33, 0.295, 0.075)))
    .cut(0.02, limb(on(0.42), on(0.6), 0.22))
    .skin(LINEN);

  // Rows of the hand's frame; the left hand is the mirror image of the modelled one
  const q: Quaternion = arm.hand;
  const x = new Vector3(1, 0, 0).applyQuaternion(q), y = new Vector3(0, 1, 0).applyQuaternion(q), z = new Vector3(0, 0, 1).applyQuaternion(q);
  const hand = handShape(plan.hand).flipped().place([x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z], arm.wrist.toArray());
  const glove = limb(on(0.5), [on(1)[0] - 0.3, on(1)[1], on(1)[2] + 0.6], 0.42, 0.42);
  // Slimmer where it ends in the cuff, or it comes through when the elbow bends
  const paws = blend(0.1, limb(on(0.3), on(0.48), 0.13, 0.194), limb(on(0.48), arm.wrist.toArray(), 0.194, 0.165), hand)
    .skin(FUR)
    .paint(join(glove, hand.grow(0.08)), TONE.dark, 0.1);
  // Stiff, so that the arm stays in the middle of them when the elbow bends
  const [x0, y0, z0] = on(0.52);
  const cuffs = (['L', 'R'] as const).map((side) => ({ bone: `fore${side}`, mask: sphere(0.46).at(side === 'L' ? x0 : -x0, y0, z0), soft: 0.12 }));
  return { sleeves: sleeves.mirrored(), cuffs, paws: paws.mirrored() };
}

function scarf(): Shape {
  const ring = torus(0.52, 0.2).stretch(1, 0.95, 0.94).rotate(14, 0, 0).at(0, 2.12, -0.02);
  const knotAt: Vec3 = [0.03, 1.8, 0.66];
  const knot = ellipsoid(0.15, 0.12, 0.12).at(...knotAt);
  const tail = (tip: Vec3, turn: number) => {
    const d: Vec3 = [tip[0] - knotAt[0], tip[1] - knotAt[1], tip[2] - knotAt[2]];
    const length = Math.hypot(...d);
    return slab([[-0.05, 0], [0.05, 0], [0.19, length * 0.72], [0.02, length], [-0.17, length * 0.76]], 0.035, 0.03, 4)
      .rotate(0, turn, 0).place(alongY(d), knotAt);
  };
  const cloth = blend(0.07, ring.noise({ amount: 0.05, size: 0.28, seed: 2 }), knot, tail([0.34, 1.24, 0.78], 14), tail([-0.2, 1.17, 0.76], -8))
    .cut(0.05, torus(0.7, 0.035).rotate(14, 0, 0).at(0, 2.13, -0.02));
  const dots: Shape[] = [];
  const probe = new SurfaceProbe(cloth);
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    for (const [height, shift] of [[0.14, 0], [-0.06, 0.5]] as const) {
      const b = a + (shift * Math.PI * 2) / 15;
      const { at } = probe.hit([Math.sin(b) * 1.4, 2.12 + height - Math.cos(b) * 0.13, Math.cos(b) * 1.4], [-Math.sin(b), -0.05, -Math.cos(b)]);
      dots.push(sphere(0.058).at(...at));
    }
  }
  for (const [px, py] of [[0.17, 1.56], [0.33, 1.42], [0.2, 1.36], [-0.1, 1.5], [-0.22, 1.33], [-0.04, 1.3]]) {
    dots.push(sphere(0.058).at(...probe.hit([px, py, 3], [0, 0, -1]).at));
  }
  return cloth.skin(SCARF).paint(join(...dots), { color: 0xf2e4c4 }, 0.008);
}

/** The hair of the throat runs down from here. */
export const THROAT: Vec3 = [0, 3.6, -0.2];

/** Angle in degrees, height of the point, how far it is swept to the middle, thickness: longest in front, and no two alike. */
const BIB = [
  [-80, 2.3, 6, 0.2], [-58, 2.19, 9, 0.22], [-38, 2.14, 10, 0.2], [-20, 2.01, 9, 0.22], [-2, 1.95, 5, 0.22], [17, 2.06, -8, 0.21], [36, 2.1, -12, 0.22],
  [57, 2.21, -9, 0.21], [80, 2.28, -6, 0.2],
] as const;

/** The throat, with a bib of fur that falls over the neckerchief. */
function neck(): Shape {
  const locks = BIB.map(([degrees, low, sway, r]) => {
    const on = (turn: number, y: number, out: number): Vec3 => {
      const a = ((degrees + turn) * Math.PI) / 180;
      return [Math.sin(a) * out, y, Math.cos(a) * out];
    };
    return lock(on(0, 2.52, 0.3), on(sway * 0.3, (low + 2.52) / 2 + 0.05, 0.57), on(sway, low, 0.77), r);
  });
  // No higher and no rougher at the top, or it comes through the floor of the open mouth
  return blend(0.05, limb([0, 1.7, -0.16], [0, 2.52, -0.04], 0.46, 0.54), ...locks)
    .skin(FUR)
    .paint(ellipsoid(0.8, 1, 0.8).at(0, 2.2, 0.5), TONE.cream, 0.14)
    .fur({ amount: 0.028, width: 0.09, length: 0.6, from: THROAT, seed: 6, where: halfSpace([0, 1, 0], [0, 2.45, 0]), soft: 0.15 });
}

export const TAIL: (readonly [number, number, number, number])[] = [
  [-0.35, 0.0, -0.85, 0.2], [-1.25, 0.12, -1.25, 0.34], [-1.95, 0.85, -1.4, 0.5], [-2.2, 1.8, -1.35, 0.52], [-2.04, 2.55, -1.27, 0.36], [-1.82, 3.05, -1.18, 0.18], [-1.62, 3.38, -1.1, 0.012],
];

/** Wisps that stand out from the tail: where they begin and end (in joints from the root), and the angle about the tail. */
const WISPS = [
  [1.3, 2.3, 10], [2.0, 3.0, 100], [2.6, 3.7, 60], [2.9, 4.1, 195],
] as const;

/** A lock that follows the curve of the tail. */
function wisp([from, to, degrees]: (typeof WISPS)[number]): Shape {
  const turn = (degrees * Math.PI) / 180;
  const on = (share: number, height: number): Vec3 => {
    const t = from + (to - from) * share, joint = Math.min(TAIL.length - 2, Math.floor(t));
    const [a, b] = [TAIL[joint], TAIL[joint + 1]].map(([x, y, z, r]) => new Vector4(x, y, z, r));
    const { x, y, z, w: r } = a.clone().lerp(b, t - joint);
    const along = new Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
    const right = new Vector3(0, 0, 1).cross(along).normalize(), front = right.clone().cross(along);
    return new Vector3(x, y, z).addScaledVector(right, Math.cos(turn) * height * r).addScaledVector(front, Math.sin(turn) * height * r).toArray();
  };
  return tuft(on(0, 0.6), on(0.3, 0.86), on(0.65, 1.03), on(1, 1.18), 0.13);
}

function tail(): Shape {
  // Drawn out to a point like a wet brush
  const brush: (typeof TAIL)[number][] = [...TAIL.slice(0, -2), [-1.83, 3.04, -1.18, 0.19], [-1.7, 3.3, -1.13, 0.09], [-1.64, 3.42, -1.1, 0.04]];
  return blend(0.09, tube(brush, 6), ...WISPS.map(wisp))
    .skin(FUR)
    .paint(sphere(0.95).at(-1.85, 3.1, -1.2), TONE.cream, 0.22)
    .fur({ amount: 0.05, width: 0.16, length: 0.62, from: [-0.6, -1.2, -1.2], seed: 31 });
}

/** Bones along the tail, for Furbo's plan. */
export const TAIL_BONES: BoneDef[] = TAIL.slice(0, -1).map(([x, y, z, r], i) => ({
  name: `tail${i}`, parent: i === 0 ? 'hips' : `tail${i - 1}`, at: [x, y, z], to: TAIL[i + 1].slice(0, 3) as unknown as Vec3, r,
}));

const TRUNK = ['hips', 'spine', 'chest', 'collarL', 'collarR'];

/** The waistcoat's shoulders go with the joints that the sleeves turn about. */
const shoulderMasks = ([x, y, z]: Vec3): BoneMask[] => (['L', 'R'] as const).map((side) => (
  { bone: `collar${side}`, mask: sphere(0.5).at(side === 'L' ? x : -x, y, z), soft: 0.25 }
));

const digits = (side: 'L' | 'R', plan: BodyPlan) =>
  [...plan.hand.fingers.map((_, i) => i), 'T'].flatMap((d) => [`${side}${d}a`, `${side}${d}b`]);

export function bodyParts(plan: BodyPlan): SculptPart[] {
  const { sleeves, cuffs, paws } = sleevesAndPaws(plan);
  const { cloth, binding, brass } = torso(plan);
  const boneMasks = shoulderMasks(plan.shoulder);
  return [
    { name: 'torso', shape: cloth, cell: 0.052, bones: TRUNK, sharpness: 3, boneMasks, shadedBy: ['scarf', 'neck'] },
    { name: 'binding', shape: binding, cell: 0.024, bones: TRUNK, sharpness: 3, boneMasks },
    { name: 'brass', shape: brass, cell: 0.018, bones: TRUNK, sharpness: 3 },
    { name: 'neck', shape: neck(), cell: 0.045, bones: ['neck', 'head'], sharpness: 1.5 },
    { name: 'scarf', shape: scarf(), cell: 0.029, bones: 'chest', shadedBy: ['neck'] },
    {
      name: 'sleeves', shape: sleeves, cell: 0.05, bones: ['L', 'R'].flatMap((s) => [`upper${s}`, `fore${s}`]), boneMasks: cuffs,
    },
    {
      name: 'paws', shape: paws, cell: 0.034,
      bones: (['L', 'R'] as const).flatMap((s) => [`fore${s}`, `twist${s}`, `hand${s}`, ...digits(s, plan)]), sharpness: 5,
    },
    { name: 'tail', shape: tail(), cell: 0.056, bones: TAIL_BONES.map((b) => b.name) },
  ];
}
