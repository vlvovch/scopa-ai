// Furbo, the sly fox: flat cap, waistcoat, neckerchief, and one eyebrow that
// always knows better.

import { Euler, Line3, Mesh, Quaternion, Vector3 } from 'three';
import type { CharacterFactory } from '../Character';
import { SEATED, type BodyPlan } from '../rig/body';
import { createHumanoid, type HumanoidSpec } from '../rig/Humanoid';
import type { BoneDef } from '../rig/skeleton';
import { strands, SURFACES } from '../sculpt/materials';
import { noise3 } from '../sculpt/noise';
import type { Vec3 } from '../sculpt/sdf';
import { bodyParts, TAIL, TAIL_BONES, THROAT } from './body';
import { CLIPS } from './clips';
import { alongLimb, away, comb, straight, wearCoat, type Combing } from './coat';
import { BROW, CAP, EAR, EYE, headParts, JAW } from './head';
import { growPelt, type HairLength } from './pelt';

export const PLAN: BodyPlan = { ...SEATED, eye: EYE, jaw: JAW, brow: BROW, ear: EAR };
const ofHead = (p: Vec3): Vec3 => [p[0] + PLAN.head[0], p[1] + PLAN.head[1], p[2] + PLAN.head[2]];

const CAP_BONE: BoneDef = { name: 'cap', parent: 'head', at: ofHead(CAP.hinge), to: ofHead(CAP.peak), r: 1 };
const CAP_LIFT = 15;

const WHISKERS: Vec3[][] = [
  [[0.27, -0.2, 1.28], [0.62, -0.1, 1.34], [1.02, -0.12, 1.18]],
  [[0.29, -0.26, 1.24], [0.66, -0.24, 1.3], [1.08, -0.36, 1.12]],
  [[0.27, -0.32, 1.22], [0.6, -0.38, 1.26], [0.94, -0.58, 1.1]],
];

// Which way his hair runs
const EAR_AXIS = new Vector3(...EAR.tip).sub(new Vector3(...EAR.base)).normalize().toArray();
const FACE_HAIR = away(ofHead([0, -0.02, 1.7]), 0.04, 0.5, 0.5);
const EAR_HAIR = straight(EAR_AXIS, 0.055, 0.4);
const THROAT_HAIR = away(THROAT, 0.026, 0.5);
const TAIL_HAIR = alongLimb(TAIL, 7, 0.36);
const ARM_HAIR = straight([-0.2, -0.17, 0.965], 0.05, 0.3);
const BROW_HAIR = straight([0.93, 0.3, -0.21], 0.05, 0.3);

export const hairOf = (bone: string): Combing => {
  if (bone.startsWith('ear')) return EAR_HAIR;
  if (bone.startsWith('tail')) return TAIL_HAIR;
  return bone === 'neck' ? THROAT_HAIR : /^(fore|twist|hand|[LR][\dT])/.test(bone) ? ARM_HAIR : FACE_HAIR;
};

const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const NOSE = ofHead([0, -0.05, 1.5]), EYE_L = ofHead(EYE.at), TAIL_END = TAIL[TAIL.length - 1];

/** Asked for at tens of thousands of points, where Math.hypot() would be felt. */
const span = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);

/** Distance from his left brow, near which the hair is shorter. */
const toBrow = (() => {
  const from = new Vector3(...ofHead([BROW[0] - 0.2, BROW[1] + 0.02, BROW[2]])), to = new Vector3(...ofHead([BROW[0] + 0.32, BROW[1] - 0.01, BROW[2] - 0.17]));
  const line = new Line3(from, to), p = new Vector3(), near = new Vector3();
  return (x: number, y: number, z: number) => (Math.abs(y - from.y) > 0.5 ? 0.5 : line.closestPointToPoint(p.set(x, y, z), true, near).distanceTo(p));
})();

/** 0..1: how far inside of his ear a point is, where the hair is long and pale. */
const inEar = (() => {
  const [turnX, turnY, turnZ] = EAR.turn.map((deg) => (deg * Math.PI) / 180), base = new Vector3(...ofHead(EAR.base));
  const back = new Quaternion().setFromEuler(new Euler(turnX, turnY, turnZ)).invert(), p = new Vector3();
  return (x: number, y: number, z: number) => {
    p.set(Math.abs(x), y, z).sub(base).applyQuaternion(back);
    const wide = 0.3 * (1 - step(0.3, 1, p.y));
    return step(-0.02, 0.05, p.z) * step(wide + 0.05, wide - 0.05, Math.abs(p.x - 0.02));
  };
})();

type Growth = (x: number, y: number, z: number, felt: number, open: number) => number;
const bald: Growth = () => -1;
const uneven = (x: number, y: number, z: number) => 1 + 0.4 * noise3(x * 5, y * 5, z * 5, 12);

const onHead: Growth = (x, y, z, felt, open) => {
  const eye = span(Math.abs(x) - EYE_L[0], y - EYE_L[1], z - EYE_L[2]);
  // None on the lips, on the rims of the eyes and under the cap
  const face = step(0.85, 0.65, eye) * step(PLAN.head[1] + 0.62, PLAN.head[1] + 0.5, y);
  const some = step(0.2, 0.45, felt) * step(0.41, 0.45, eye) * Math.max(face, step(0.08, 0.2, open));
  if (some === 0) return 0;
  // The brow lies on short hair
  const brow = toBrow(Math.abs(x), y, z), muzzle = span(x - NOSE[0], y - NOSE[1], z - NOSE[2]);
  const short = (0.012 + 0.033 * step(0.06, 0.16, brow)) * some;
  // Between the brows it would stand up before the cap
  const forehead = step(0.5, 0.2, Math.abs(x)) * step(PLAN.head[1] + 0.3, PLAN.head[1] + 0.6, y);
  const long = 0.17 * step(0.65, 1.55, muzzle) * step(0.43, 0.8, eye) * step(0.08, 0.32, brow) * step(0.6, 1, felt) * step(0.15, 0.45, open) * (1 - 0.7 * forehead);
  return long > 0 ? short + long * uneven(x, y, z) : short;
};

function growth(bone: string): Growth {
  // The paws hold the cards, and are to be seen clearly
  if (/^(lid|fore|twist|hand|[LR][\dT])/.test(bone)) return bald;
  // Its outer end is too thin for any
  if (bone.startsWith('brow')) return (x) => 0.085 * step(0.3, 0.12, Math.abs(x) - BROW[0]);
  if (bone.startsWith('ear')) return (x, y, z) => 0.05 + 0.07 * uneven(x, y, z) * inEar(x, y, z);
  // Shorter towards its end, which is a point; but if it were velvet there, the end would be bare whenever the tail swings
  if (bone.startsWith('tail')) return (x, y, z) => 0.1 + 0.13 * uneven(x, y, z) * step(0, 0.5, span(x - TAIL_END[0], y - TAIL_END[1], z - TAIL_END[2]));
  return bone === 'neck' ? (x, y, z, felt) => 0.15 * uneven(x, y, z) * step(0.3, 1, felt) : onHead;
}

/** How long his hair is where: velvet round the eyes and on the muzzle, long on the cheeks, the chest and the tail. */
export const lengthFor = (names: string[]): HairLength => {
  const of = names.map(growth);
  return (x, y, z, bone, felt, open) => of[bone](x, y, z, felt, open);
};

/** The hair of the tail stands so far out from it. */
const HAIR_LIES = 0.1;

const X = new Vector3(1, 0, 0);
const tip = new Quaternion();

export const SPEC: HumanoidSpec = {
  id: 'furbo',
  plan: PLAN,
  parts: (plan) => [...headParts(plan), ...bodyParts(plan)],
  temper: {
    energy: 1, bounce: 0.55, tempo: 1.05, curiosity: 1, blinkEvery: 3.6, headShare: 0.72, restless: 0.7, thinking: 'chin',
  },
  // One corner of the mouth up, one brow raised
  resting: { smileR: 0.5, smileL: 0.12, browR: 0.42, browL: -0.12, lidL: -0.2, lidR: -0.12, lidLow: 0.12, tilt: 2.5, wag: 0.15 },
  eyes: {
    radius: EYE.radius, iris: 0.62, pupil: 0.46, slit: 0.62, white: 0xf4ead6, inner: 0xf0b428, outer: 0xb85a10, ring: 0x3a1606,
  },
  jaw: { closed: 8, open: 20 },
  brows: { tilt: 20, rise: 0.17 },
  extraBones: [CAP_BONE, ...TAIL_BONES],
  tail: { bones: TAIL_BONES.map((b) => b.name), swing: 9, thick: TAIL.slice(1).map(([, , , r]) => r + HAIR_LIES) },
  dangles: [
    { bone: 'earL', tip: ofHead(EAR.tip), frequency: 3.4, damping: 0.35 },
    { bone: 'earR', tip: ofHead([-EAR.tip[0], EAR.tip[1], EAR.tip[2]]), frequency: 3.4, damping: 0.35 },
    // The last one is so short that it would fold over like a hook
    ...TAIL_BONES.slice(1).map((b, i, { length }) => ({ bone: b.name, tip: b.to!, frequency: 1.5, damping: 0.5, amount: i < length - 1 ? 1 : 0.5 })),
  ],
  clips: CLIPS,
  build: (figure) => {
    const both = WHISKERS.flatMap((w) => [w, w.map(([x, y, z]): Vec3 => [-x, y, z])]);
    const whiskers = new Mesh(strands(both, 0.011, { ...SURFACES.horn, color: 0x2a1812 }), figure.material);
    figure.addToHead(whiskers);
    const hair = figure.skeleton.bones.map(({ name }) => hairOf(name));
    comb(figure.meshes.head.geometry, hair);
    comb(figure.meshes.body.geometry, hair.map((of) => (of === FACE_HAIR ? THROAT_HAIR : of)));
    const takeOff = wearCoat(figure.material);
    return () => {
      whiskers.geometry.dispose();
      takeOff();
    };
  },
  grow: (skeleton, quality) => {
    const names = skeleton.bones.map(({ name }) => name), hair = names.map((name) => (name.startsWith('brow') ? BROW_HAIR : hairOf(name)));
    return growPelt(skeleton, [
      // Brows and chin are small
      { mesh: 'head', comb: hair, bone: 'head', at: PLAN.head, coarser: 1.4 },
      { mesh: 'body', comb: hair.map((of) => (of === FACE_HAIR ? THROAT_HAIR : of)), bone: 'tail3', at: TAIL_BONES[4].at, coarser: 2 },
    ], lengthFor(names), quality);
  },
  frame: (figure) => {
    figure.skeleton.get('cap').bend(tip.setFromAxisAngle(X, (-CAP_LIFT * figure.value('prop') * Math.PI) / 180));
  },
};

export const create: CharacterFactory = (options) => createHumanoid(SPEC, options);
