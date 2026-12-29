// The shoulders of an android: a ball in a bearing. The ball is the round end
// of the arm's shell and turns with it. The bearing, a lip of rubber that
// touches the ball inside a rim of metal, sits on the flat end of the chest
// shell; being round, it looks the same whichever way the arm points.
//
// Arms hang on the collar bones, which lift and push them. The ends of the
// chest go along (followShoulders), so that a ball never leaves its bearing.

import { BufferAttribute, LatheGeometry, Vector2, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BodyPlan } from '../rig/body';
import type { Humanoid } from '../rig/Humanoid';
import { dress } from '../sculpt/materials';
import { sphere, type Shape, type Vec3 } from '../sculpt/sdf';
import type { BoneMask } from '../sculpt/sculptor';
import { beyond, type AndroidLook, type Turned } from './bodyLook';

export const ballRadius = (plan: BodyPlan, look: AndroidLook): number => look.ball ?? plan.armRadius * (look.girth ?? 1) * 1.245;

/** Where the left end of the chest shell is cut off flat, across the x axis, and its radius there. */
export function shoulderEnd(plan: BodyPlan, look: AndroidLook): { at: Vec3; radius: number } {
  const ball = ballRadius(plan, look);
  const [x, y, z] = plan.shoulder;
  return { at: [x - ball * 0.75, y, z], radius: ball * 0.89 };
}

/** Cuts both ends of a chest shell off, for the bearings to sit on. */
export const cutShoulders = (chest: Shape, plan: BodyPlan, look: AndroidLook): Shape =>
  chest.cut(0.04, beyond([1, 0, 0], shoulderEnd(plan, look).at).mirrored());

/** Hands the ends of the chest, and whatever lies on them, over to the collar bones: all of it at the bearing, nothing in the middle. */
export function followShoulders(plan: BodyPlan, look: AndroidLook): BoneMask[] {
  const all = ballRadius(plan, look) * 1.3, none = plan.shoulder[0] * 0.78;
  const [x, y, z] = plan.shoulder;
  return ([['L', x], ['R', -x]] as const).map(([side, at]) =>
    ({ bone: `collar${side}`, mask: sphere((all + none) / 2).at(at, y, z), soft: (none - all) / 2 }));
}

/** The rim round the end of the shell, and the lip between it and the ball. */
const bearing = (look: AndroidLook): readonly Turned[] => [
  { outline: [[0.93, -0.05], [0.93, 0.05], [0.915, 0.08], [0.885, 0.095], [0.84, 0.095], [0.815, 0.08], [0.81, 0.03]], surface: look.trim },
  { outline: [[0.81, 0.06], [0.805, 0.1], [0.785, 0.115], [0.765, 0.11], [0.74, 0.08]], surface: look.joint },
];

const SIDES = 40;

/** Adds the bearings to the finished body. Turned, not sculpted: rings this thin would need far more vertices there. */
export function addBearings({ meshes: { body }, skeleton, spec: { plan } }: Humanoid, look: AndroidLook): void {
  const size = ballRadius(plan, look);
  const [x, y, z] = shoulderEnd(plan, look).at;
  const { geometry } = body;
  // One geometry has one kind of number for everybody's bones: in a figure with fewer triangles they are bytes
  const { normalized } = geometry.getAttribute('skinWeight');
  const rings = ([['L', 1], ['R', -1]] as const).flatMap(([side, sign]) => (look.bearing ?? bearing(look)).map(({ outline, surface }) => {
    const ring: BufferGeometry = new LatheGeometry(outline.map(([radius, height]) => new Vector2(radius * size, height * size)), SIDES);
    ring.deleteAttribute('uv');
    ring.rotateZ((-sign * Math.PI) / 2).translate(sign * x, y, z);
    const count = ring.getAttribute('position').count, bone = skeleton.indexOf(`collar${side}`);
    ring.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(count * 4).map((_, i) => (i % 4 ? 0 : bone)), 4));
    const shares = normalized ? new Uint8Array(count * 4).fill(255) : new Float32Array(count * 4).fill(1);
    ring.setAttribute('skinWeight', new BufferAttribute(shares.map((share, i) => (i % 4 ? 0 : share)), 4, normalized));
    return dress(ring, surface);
  }));
  body.geometry = mergeGeometries([geometry, ...rings]);
  [geometry, ...rings].forEach((part) => part.dispose());
}
