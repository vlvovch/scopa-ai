// Where the hips of an android stop. To reach the far cards the rig gets it
// up from its chair and moves the hips towards the table, by more than there
// is room for. So the shell of the pelvis has a bone of its own below the
// hips: it goes along until it touches the edge of the table; from there on
// it stays behind it and sinks out of sight, while the waist bends over the
// edge. Chest, shoulders and the reach of the arm do not change.

import { Quaternion, Vector3 } from 'three';
import { CHARACTER } from '../../space';
import type { BodyPlan } from '../rig/body';
import type { BoneDef, RigSkeleton } from '../rig/skeleton';
import { halfSpace, type Vec3 } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';

export const PELVIS = 'pelvis';

/** The ellipsoid the shell of the pelvis is cut from. */
export interface PelvisForm {
  at: Vec3;
  radii: Vec3;
}

export const pelvisBone = (plan: BodyPlan): BoneDef => ({ name: PELVIS, parent: 'hips', at: plan.hips });

/** For whatever bends at the waist: up to the rim of the pelvis it goes with that shell, and where the chest begins no longer. */
export const WAIST_BONES = {
  bones: ['hips', 'spine', 'chest'],
  sharpness: 3,
  boneMasks: [{ bone: PELVIS, mask: halfSpace([0, 1, 0], [0, 0.2, 0]), soft: 0.27 }],
} satisfies Partial<SculptPart>;

/** As far as the shell may come, and the way over which it slows down before that. */
const STOP = CHARACTER.tableEdgeZ - 0.04, SOFT = 0.12;
/** For each unit it is held back it sinks by so much. */
const SINK = 0.8;

/** How far something has to go back that would be `over` beyond its stop: without a jolt when it gets there. */
export const heldBack = (over: number): number => (over <= -SOFT ? 0 : over >= SOFT ? over : (over + SOFT) ** 2 / (4 * SOFT));

/** Every frame, after the spine is posed. */
export function pelvisStop(skeleton: RigSkeleton, { at, radii }: PelvisForm): () => void {
  const hips = skeleton.get('hips'), pelvis = skeleton.get(PELVIS);
  const middle = new Vector3(...at), centre = new Vector3(), forward = new Vector3(), shift = new Vector3();
  const toHips = new Quaternion(), still = new Quaternion();
  return () => {
    hips.carry(middle, centre);
    toHips.copy(hips.rotation).invert();
    // Foremost point of the turned ellipsoid
    forward.set(0, 0, 1).applyQuaternion(toHips);
    const front = centre.z + Math.hypot(radii[0] * forward.x, radii[1] * forward.y, radii[2] * forward.z);
    const back = heldBack(front - STOP);
    pelvis.bend(still, shift.set(0, -SINK * back, -back).applyQuaternion(toHips));
  };
}
