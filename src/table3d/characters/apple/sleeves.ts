// Where the small one bends: finely ribbed sleeves of a smoky satin, one
// language for shoulder, elbow, wrist and waist. They give like bellows, so
// no joint ever stands open. Between the ribs of the waist, the largest of
// them, light comes through (pearl.ts). The one of the shoulder is a bearing
// of the kit (body.ts).
//
// The kit's own mechanism stays underneath; each sleeve is wide enough to
// hide it.

import { Vector3 } from 'three';
import type { Humanoid } from '../rig/Humanoid';
import { armPlan } from '../rig/body';
import { loft, tube, type Shape, type Surface } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { both, RIGID } from '../android/bodyLook';
import { trimHidden } from '../android/headTrim';
import { WAIST_BONES } from '../android/pelvis';
import { PLAN } from './plan';

export const SLEEVE = { color: 0x5a5178, roughness: 0.42, metal: 0.2, scatter: 0.2 } as const satisfies Partial<Surface>;

const ARM = armPlan(PLAN, 'L');

/** Bellows along a bow from a over c to b: ridges and grooves take turns. */
function bellows(a: Vector3, c: Vector3, b: Vector3, ribs: number, radius: number, depth: number): Shape {
  return tube(Array.from({ length: ribs * 2 + 1 }, (_, i) => {
    const t = i / (ribs * 2), u = 1 - t;
    const at = (k: 'x' | 'y' | 'z') => u * u * a[k] + 2 * u * t * c[k] + t * t * b[k];
    return [at('x'), at('y'), at('z'), i % 2 ? radius - depth : radius] as const;
  }), 2).skin(SLEEVE);
}

/** Height of the waist, and the width of its ribs. */
export const WAIST = { at: 0.32, rib: 0.082 } as const;
/** Slim, and nearly flat in front, where chest and hips go on in one line. */
const waist = loft(0.78, [
  [-0.7, 0.46, 0.2, -0.56, -0.2],
  [-0.4, 0.44, 0.225, -0.56, -0.2],
  [-0.1, 0.43, 0.235, -0.56, -0.2],
  [0.2, 0.47, 0.245, -0.56, -0.2],
  [0.5, 0.53, 0.24, -0.53, -0.2],
  [0.7, 0.5, 0.2, -0.5, -0.2],
], 2.3);

function elbow(): Shape {
  const { shoulder, elbow: at, wrist } = ARM;
  const reach = 0.25;
  const above = shoulder.clone().sub(at).setLength(reach).add(at), below = wrist.clone().sub(at).setLength(reach).add(at);
  return bellows(above, at, below, 6, PLAN.armRadius * 0.72, 0.022).mirrored();
}

function wrist(): Shape {
  const { elbow: from, wrist: at } = ARM;
  const start = from.clone().lerp(at, 0.8), end = from.clone().lerp(at, 0.99);
  return bellows(start, start.clone().lerp(end, 0.5), end, 4, PLAN.armRadius * 0.53, 0.016).mirrored();
}

export const sleeveParts = (): SculptPart[] => [
  { name: 'waistSleeve', shape: waist.ribs({ amount: 0.017, size: WAIST.rib, along: [0, 1, 0] }).at(0, WAIST.at, 0).skin({ ...SLEEVE, glow: 1 }), cell: 0.03, ...WAIST_BONES, occlusionReach: 0.2, shadedBy: ['chest'] },
  { name: 'elbowSleeves', shape: elbow(), cell: 0.024, bones: [...both('upper'), ...both('fore')], sharpness: 5, occlusionReach: 0.15 },
  { name: 'wristSleeves', shape: wrist(), cell: 0.022, bones: both('twist'), sharpness: RIGID, occlusionReach: 0.12 },
];

/** Takes the kit's waist out of the finished body: nobody can see it any more. */
export function clearWaist({ meshes }: Humanoid): void {
  trimHidden(meshes.body.geometry, waist.grow(-0.03), [0, WAIST.at, 0]);
}
