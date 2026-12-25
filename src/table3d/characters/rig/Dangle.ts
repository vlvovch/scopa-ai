// Things that trail behind: ears, a tail, a scarf's ends, a feather. The tip
// hangs on a spring in space, and the bone points at it.

import { Quaternion, Vector3 } from 'three';
import type { RigBone } from './skeleton';
import { SpringVector } from './spring';

const tip = new Vector3();
const from = new Vector3();
const to = new Vector3();
const lag = new Quaternion();

export class Dangle {
  private readonly spring = new SpringVector();
  private readonly arm: Vector3;
  private started = false;

  /** `tipAt`: the free end at rest, seat space. */
  constructor(readonly bone: RigBone, tipAt: Vector3, frequency: number, damping: number, private readonly amount = 1) {
    this.arm = tipAt.clone().sub(bone.restPosition).applyQuaternion(bone.restRotation.clone().invert());
    this.spring.frequency = frequency;
    this.spring.damping = damping;
  }

  /** `pose`: the bone's own turn from rest, before trailing. */
  update(dt: number, haste: number, pose: Quaternion): void {
    const { bone, spring } = this;
    bone.bend(pose);
    tip.copy(this.arm).applyQuaternion(bone.rotation).add(bone.position);
    if (!this.started) {
      this.started = true;
      spring.settle(tip);
    }
    spring.step(tip, dt, haste);
    from.subVectors(tip, bone.position).normalize();
    to.subVectors(spring.value, bone.position).normalize();
    // Lag in seat space, applied before the bone's orientation
    lag.setFromUnitVectors(from, to).slerp(IDENTITY, 1 - this.amount).multiply(bone.rotation);
    bone.aim(lag);
  }
}

const IDENTITY = new Quaternion();
