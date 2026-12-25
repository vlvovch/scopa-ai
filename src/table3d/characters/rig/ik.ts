// Two-bone arm: where the elbow goes when the shoulder and the wrist are given.

import { Matrix4, Quaternion, Vector3 } from 'three';

const axis = new Vector3();
const side = new Vector3();
const third = new Vector3();
const matrix = new Matrix4();

/**
 * Orientation of a limb segment: +y runs along `direction`, +x is the hinge
 * the joint turns about.
 */
export function limbRotation(direction: Vector3, hinge: Vector3, out: Quaternion): Quaternion {
  third.crossVectors(hinge, direction).normalize();
  side.crossVectors(direction, third);
  return out.setFromRotationMatrix(matrix.makeBasis(side, direction, third));
}

export interface ArmSolution {
  readonly elbow: Vector3;
  /** Unit directions of the upper arm and the forearm, and their common hinge. */
  readonly upper: Vector3;
  readonly fore: Vector3;
  readonly hinge: Vector3;
  /** The wrist after limiting the reach. */
  readonly wrist: Vector3;
  /** Both segments are this much longer than at rest (1 = not stretched). */
  stretch: number;
}

export const armSolution = (): ArmSolution => ({
  elbow: new Vector3(), upper: new Vector3(), fore: new Vector3(), hinge: new Vector3(), wrist: new Vector3(), stretch: 1,
});

/**
 * `pole` is the direction the elbow prefers. Beyond the reach of the arm it
 * stretches a little (up to `maxStretch`), then falls short of the target.
 */
export function solveArm(
  shoulder: Vector3, target: Vector3, a: number, b: number, pole: Vector3, maxStretch: number, out: ArmSolution,
): void {
  axis.subVectors(target, shoulder);
  let d = axis.length();
  if (d < 1e-6) axis.set(0, 0, 1);
  else axis.divideScalar(d);
  const full = (a + b) * 0.998;
  out.stretch = Math.min(maxStretch, Math.max(1, d / full));
  const la = a * out.stretch, lb = b * out.stretch;
  // Neither fully straight (the hinge would be undefined) nor folded flat
  d = Math.min((la + lb) * 0.998, Math.max(Math.abs(la - lb) + 0.15 * Math.min(la, lb), d));
  out.wrist.copy(shoulder).addScaledVector(axis, d);

  // The pole without its part along the arm
  side.copy(pole).addScaledVector(axis, -pole.dot(axis));
  if (side.lengthSq() < 1e-8) side.set(0, -1, 0).addScaledVector(axis, axis.y);
  side.normalize();
  const along = (la * la - lb * lb + d * d) / (2 * d);
  const away = Math.sqrt(Math.max(0, la * la - along * along));
  out.elbow.copy(shoulder).addScaledVector(axis, along).addScaledVector(side, away);
  out.upper.subVectors(out.elbow, shoulder).normalize();
  out.fore.subVectors(out.wrist, out.elbow).normalize();
  out.hinge.crossVectors(axis, side).normalize();
}
