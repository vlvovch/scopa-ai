// The proportions of a seated figure and the bones that follow from them.
// Seat space, given for the figure's left (+x); the right side is mirrored.

import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../sculpt/sdf';
import { handBones, PUPPET_HAND, type HandSpec, type Side } from './hand';
import { limbRotation } from './ik';
import type { BoneDef } from './skeleton';

export interface BodyPlan {
  hips: Vec3;
  spine: Vec3;
  chest: Vec3;
  /** Base of the neck. */
  neck: Vec3;
  /** Where the skull sits on the neck: the head turns about this point. */
  skull: Vec3;
  /** Centre of the head: its parts are modelled around it. */
  head: Vec3;
  collar: Vec3;
  shoulder: Vec3;
  elbow: Vec3;
  wrist: Vec3;
  /** Resting hand: where the fingers point and where the palm faces. */
  fingers: Vec3;
  palm: Vec3;
  /** Radius of the upper arm and the forearm (for the skin weights). */
  armRadius: number;
  hand: HandSpec;
  /** In head coordinates; left out by figures without a moving jaw. */
  jaw?: Vec3;
  eye?: EyePlan;
  ear?: { base: Vec3; tip: Vec3 };
  brow?: Vec3;
}

/** The left eye, in head coordinates. */
export interface EyePlan {
  at: Vec3;
  radius: number;
}

export const SEATED: BodyPlan = {
  hips: [0, -0.2, -0.35],
  spine: [0, 0.5, -0.32],
  chest: [0, 1.15, -0.25],
  neck: [0, 1.98, -0.16],
  skull: [0, 2.52, -0.08],
  head: [0, 3.36, 0.08],
  collar: [0.34, 1.8, -0.12],
  shoulder: [1.08, 1.62, -0.1],
  elbow: [1.58, 0.56, 0.3],
  wrist: [1.32, 0.42, 1.55],
  fingers: [-0.22, -0.08, 1],
  palm: [0, -1, -0.08],
  armRadius: 0.3,
  hand: PUPPET_HAND,
};

const matrix = new Matrix4();
const across = new Vector3();
const along = new Vector3();
const outward = new Vector3();

/** Orientation of a hand from the direction of its fingers and of its palm. */
export function handRotation(fingers: Vector3, palm: Vector3, out: Quaternion): Quaternion {
  along.copy(fingers).normalize();
  across.crossVectors(along, palm).normalize();
  return out.setFromRotationMatrix(matrix.makeBasis(across, along, outward.crossVectors(across, along)));
}

const sideOf = (v: Vec3, side: Side): Vector3 => new Vector3(side === 'L' ? v[0] : -v[0], v[1], v[2]);

export interface ArmPlan {
  shoulder: Vector3;
  elbow: Vector3;
  wrist: Vector3;
  upperLength: number;
  foreLength: number;
  hand: Quaternion;
}

export function armPlan(plan: BodyPlan, side: Side): ArmPlan {
  const shoulder = sideOf(plan.shoulder, side), elbow = sideOf(plan.elbow, side), wrist = sideOf(plan.wrist, side);
  return {
    shoulder, elbow, wrist,
    upperLength: shoulder.distanceTo(elbow),
    foreLength: elbow.distanceTo(wrist),
    hand: handRotation(sideOf(plan.fingers, side), sideOf(plan.palm, side), new Quaternion()),
  };
}

function armBones(plan: BodyPlan, side: Side): BoneDef[] {
  const arm = armPlan(plan, side);
  const upper = arm.elbow.clone().sub(arm.shoulder).normalize();
  const fore = arm.wrist.clone().sub(arm.elbow).normalize();
  // Same construction as solveArm(): the hinge is square to shoulder-wrist and the elbow's side
  const across = arm.wrist.clone().sub(arm.shoulder).normalize();
  const hinge = across.clone().cross(upper).normalize();
  const middle = arm.elbow.clone().lerp(arm.wrist, 0.5);
  const upperRest = limbRotation(upper, hinge, new Quaternion());
  const foreRest = limbRotation(fore, hinge, new Quaternion());
  const collar = sideOf(plan.collar, side);
  return [
    { name: `collar${side}`, parent: 'chest', at: collar.toArray(), to: collar.clone().lerp(arm.shoulder, 0.85).toArray(), r: 0.36 },
    { name: `upper${side}`, parent: `collar${side}`, at: arm.shoulder.toArray(), to: arm.elbow.toArray(), r: plan.armRadius, rest: upperRest },
    { name: `fore${side}`, parent: `upper${side}`, at: arm.elbow.toArray(), to: middle.toArray(), r: plan.armRadius * 0.9, rest: foreRest },
    // Takes half of the hand's twist, so the wrist does not wring like a towel
    { name: `twist${side}`, parent: `fore${side}`, at: middle.toArray(), to: arm.wrist.toArray(), r: plan.armRadius * 0.8, rest: foreRest },
    ...handBones(plan.hand, side, arm.wrist, arm.hand),
  ];
}

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** All bones of a seated figure; `extra` ones (tail, tie, antenna) hang from any of them. */
export function bodyBones(plan: BodyPlan, extra: BoneDef[] = []): BoneDef[] {
  const inHead = (p: Vec3): Vec3 => add(plan.head, p);
  const face: BoneDef[] = [];
  for (const side of ['L', 'R'] as const) {
    const at = (p: Vec3): Vec3 => inHead([side === 'L' ? p[0] : -p[0], p[1], p[2]]);
    if (plan.eye) {
      face.push(
        { name: `lidUp${side}`, parent: 'head', at: at(plan.eye.at), r: 0.1 },
        { name: `lidLow${side}`, parent: 'head', at: at(plan.eye.at), r: 0.1 },
      );
    }
    if (plan.brow) face.push({ name: `brow${side}`, parent: 'head', at: at(plan.brow), r: 0.1 });
    if (plan.ear) face.push({ name: `ear${side}`, parent: 'head', at: at(plan.ear.base), to: at(plan.ear.tip), r: 0.35 });
  }
  if (plan.jaw) face.push({ name: 'jaw', parent: 'head', at: inHead(plan.jaw), r: 0.3 });
  return [
    { name: 'hips', parent: null, at: plan.hips, to: plan.spine, r: 0.9 },
    { name: 'spine', parent: 'hips', at: plan.spine, to: plan.chest, r: 0.9 },
    { name: 'chest', parent: 'spine', at: plan.chest, to: plan.neck, r: 0.9 },
    { name: 'neck', parent: 'chest', at: plan.neck, to: plan.skull, r: 0.4 },
    { name: 'head', parent: 'neck', at: plan.skull, to: plan.head, r: 1 },
    ...face,
    ...armBones(plan, 'L'),
    ...armBones(plan, 'R'),
    ...extra,
  ];
}
