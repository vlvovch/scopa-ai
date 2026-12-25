import { Euler, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { armPlan, bodyBones, SEATED } from './body';
import { RigSkeleton } from './skeleton';
import { stoop, upright } from './stoop';

const DEG = Math.PI / 180;

/** How long the arm would have to be for that wrist, in arm lengths, once the body has come along. */
function stretch(wrist: Vector3): number {
  const skeleton = new RigSkeleton(bodyBones(SEATED));
  const arm = armPlan(SEATED, 'R');
  const length = arm.upperLength + arm.foreLength;
  const { lean, twist, sway, push, forward, rise, across } = stoop(wrist, arm.shoulder, length, upright());
  // As Humanoid.moveSpine() shares it out
  const bend = (name: string, share: number, shift: Vector3) => skeleton.get(name).bend(
    new Quaternion().setFromEuler(new Euler(lean * share * DEG, twist * share * DEG, -sway * share * DEG, 'YXZ')), shift);
  bend('hips', 0.25, new Vector3(across, rise * 0.45, forward));
  bend('spine', 0.35, new Vector3(0, rise * 0.3, 0));
  bend('chest', 0.4, new Vector3(0, rise * 0.25, 0));
  skeleton.get('collarR').bend(new Quaternion().setFromEuler(new Euler(0, push * 1.1, 0)), new Vector3(0, 0, push * 0.4));
  const shoulder = skeleton.get('collarR').carry(arm.shoulder, new Vector3());
  return shoulder.distanceTo(wrist) / length;
}

describe('stoop', () => {
  it('leaves the body alone for what is near', () => {
    const { shoulder, upperLength, foreLength } = armPlan(SEATED, 'R');
    const { lean, twist, push, forward, rise } = stoop({ x: -0.9, y: 0.6, z: 1 }, shoulder, upperLength + foreLength, upright());
    expect([lean, twist, push, forward, rise]).toEqual([0, 0, 0, 0, 0]);
  });

  it('brings the hand to all of the table that cards lie on', () => {
    for (let x = -3.4; x <= 2.6; x += 0.5) {
      for (let z = 1.8; z <= 4; z += 0.4) {
        // Beyond this the arm stretches more than one would notice (Arm.ts)
        expect(stretch(new Vector3(x, 0.4, z)), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(1.16);
      }
    }
  });
});
