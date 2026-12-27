// Furbo, the sly fox: flat cap, waistcoat, neckerchief, and one eyebrow that
// always knows better.

import { Mesh, Quaternion, Vector3 } from 'three';
import type { CharacterFactory } from '../Character';
import { SEATED, type BodyPlan } from '../rig/body';
import { createHumanoid, type HumanoidSpec } from '../rig/Humanoid';
import type { BoneDef } from '../rig/skeleton';
import { strands, SURFACES } from '../sculpt/materials';
import type { Vec3 } from '../sculpt/sdf';
import { bodyParts, TAIL, TAIL_BONES, THROAT } from './body';
import { CLIPS } from './clips';
import { alongLimb, away, comb, straight, wearCoat, type Combing } from './coat';
import { BROW, CAP, EAR, EYE, headParts, JAW } from './head';

const PLAN: BodyPlan = { ...SEATED, eye: EYE, jaw: JAW, brow: BROW, ear: EAR };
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

export const hairOf = (bone: string): Combing => {
  if (bone.startsWith('ear')) return EAR_HAIR;
  if (bone.startsWith('tail')) return TAIL_HAIR;
  return bone === 'neck' ? THROAT_HAIR : /^(fore|twist|hand|[LR][\dT])/.test(bone) ? ARM_HAIR : FACE_HAIR;
};

const X = new Vector3(1, 0, 0);
const tip = new Quaternion();

const SPEC: HumanoidSpec = {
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
  tail: { bones: TAIL_BONES.map((b) => b.name), swing: 9 },
  dangles: [
    { bone: 'earL', tip: ofHead(EAR.tip), frequency: 3.4, damping: 0.35 },
    { bone: 'earR', tip: ofHead([-EAR.tip[0], EAR.tip[1], EAR.tip[2]]), frequency: 3.4, damping: 0.35 },
    ...TAIL_BONES.slice(1).map((b) => ({ bone: b.name, tip: b.to!, frequency: 1.5, damping: 0.5 })),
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
  frame: (figure) => {
    figure.skeleton.get('cap').bend(tip.setFromAxisAngle(X, (-CAP_LIFT * figure.value('prop') * Math.PI) / 180));
  },
};

export const create: CharacterFactory = (options) => createHumanoid(SPEC, options);
