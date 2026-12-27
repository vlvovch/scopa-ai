// Things that trail behind: ears, a tail, a scarf's ends, a feather. The tip
// hangs on a spring in space, and the bone points at it.

import { type Matrix4, Quaternion, Vector3 } from 'three';
import type { RigBone } from './skeleton';
import { SpringVector } from './spring';

const tip = new Vector3();
const from = new Vector3();
const to = new Vector3();
const lag = new Quaternion();

/** It begins to give way so long before the limit it is kept behind, and is not stopped short there. */
const SOFT = 0.5;
/** How fast it gives way, and comes forward again (per second): an arm may be there from one frame to the next. */
const GIVES = 20;
const RETURNS = 8;

export class Dangle {
  private readonly spring = new SpringVector();
  private readonly arm: Vector3;
  private started = false;
  /** How far its end is held back by keepBack(). */
  private held = 0;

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
    this.end(tip);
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

  /** Where its free end is now, seat space. */
  end(out: Vector3): Vector3 {
    return out.copy(this.arm).applyQuaternion(this.bone.rotation).add(this.bone.position);
  }

  /** Before update(): carries the spring along, by a share (0..1) of the way that something else has moved. */
  goAlong(way: Matrix4, share: number): void {
    const { value } = this.spring;
    value.lerp(tip.copy(value).applyMatrix4(way), share);
  }

  /** After update(): turns the bone back until its free end is no further to the front than `z`. */
  keepBack(z: number, dt: number): void {
    const { bone } = this;
    this.end(tip).sub(bone.position);
    const over = tip.z + bone.position.z - z + SOFT;
    const back = over <= 0 ? 0 : over < 2 * SOFT ? (over * over) / (4 * SOFT) : over - SOFT;
    this.held += (back - this.held) * (1 - Math.exp(-(back > this.held ? GIVES : RETURNS) * dt));
    if (this.held < 1e-3) return;
    // As long as before: what it does not reach to the front it reaches up or aside. Where it points straight at the player it
    // is left alone: there is no telling which way is aside, and it would jump from the one side to the other
    const long = tip.length(), aside = Math.hypot(tip.x, tip.y) / long, share = (1.1 * aside * aside) / (aside * aside + 0.1);
    const front = Math.max(tip.z - this.held * share, Math.min(tip.z, -0.98 * long));
    const wider = Math.sqrt(Math.max(0, long * long - front * front)) / (aside * long || 1);
    from.copy(tip).divideScalar(long);
    to.set(tip.x * wider, tip.y * wider, front).divideScalar(long);
    bone.aim(lag.setFromUnitVectors(from, to).multiply(bone.rotation));
  }
}

const IDENTITY = new Quaternion();
