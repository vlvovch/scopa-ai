import { Euler, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTER } from '../../space';
import { armPlan, bodyBones } from '../rig/body';
import { RigSkeleton } from '../rig/skeleton';
import { stoop, upright } from '../rig/stoop';
import { heldBack, PELVIS, pelvisBone, pelvisStop, type PelvisForm } from './pelvis';
import { ANDROID_PLAN } from './plan';

const DEG = Math.PI / 180;
const FORM: PelvisForm = { at: [0, -0.42, -0.24], radii: [0.85, 0.82, 0.48] };

const skeleton = new RigSkeleton(bodyBones(ANDROID_PLAN, [pelvisBone(ANDROID_PLAN)]));
const stop = pelvisStop(skeleton, FORM);

/** Bends the hips to reach that wrist, as Humanoid.moveSpine() does. */
function reach(wrist: { x: number; y: number; z: number }): void {
  const arm = armPlan(ANDROID_PLAN, 'R');
  const { lean, twist, sway, forward, rise, across } = stoop(wrist, arm.shoulder, arm.upperLength + arm.foreLength, upright());
  skeleton.get('hips').bend(
    new Quaternion().setFromEuler(new Euler(lean * 0.25 * DEG, twist * 0.25 * DEG, -sway * 0.25 * DEG, 'YXZ')), new Vector3(across, rise * 0.45, forward));
  stop();
}

/** Foremost point of the shell. */
function front(): number {
  const out = new Vector3();
  let z = -Infinity;
  for (let a = 0; a < 48; a++) {
    for (let b = 0; b <= 24; b++) {
      out.setFromSphericalCoords(1, (b / 24) * Math.PI, (a / 24) * Math.PI);
      z = Math.max(z, skeleton.get(PELVIS).carry(out.set(out.x * FORM.radii[0] + FORM.at[0], out.y * FORM.radii[1] + FORM.at[1], out.z * FORM.radii[2] + FORM.at[2]), out).z);
    }
  }
  return z;
}

describe('the pelvis', () => {
  it('goes with the hips as long as there is room', () => {
    reach({ x: -0.9, y: 0.6, z: 1 });
    expect(skeleton.get(PELVIS).position.distanceTo(skeleton.get('hips').position)).toBe(0);
  });

  it('stays behind the edge of the table however far the hand has to go', () => {
    for (let x = -3.4; x <= 2.6; x += 0.5) {
      for (let z = 1.8; z <= 4.2; z += 0.4) {
        reach({ x, y: 0.4, z });
        expect(front(), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(CHARACTER.tableEdgeZ);
      }
    }
  });

  it('stops without a jolt', () => {
    let last = heldBack(-0.5), slope = 0;
    for (let over = -0.5; over < 0.5; over += 0.01) {
      const now = heldBack(over);
      expect(now - last).toBeGreaterThanOrEqual(0);
      expect(Math.abs((now - last) / 0.01 - slope)).toBeLessThan(0.1);
      slope = (now - last) / 0.01;
      last = now;
    }
  });
});
