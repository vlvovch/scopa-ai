// Everything that moves on a character goes through damped springs: a new
// target can arrive at any moment and the motion bends towards it instead
// of jumping. Damping below 1 overshoots and settles. The integration is
// implicit, so that even the stiffest spring in the greatest haste is stable.

import { Quaternion, Vector3 } from 'three';

/** Longest step the integration stays accurate with. */
const MAX_STEP = 1 / 120;

/** How many equal steps to cut `dt` into. */
export const stepsFor = (dt: number): number => Math.max(1, Math.ceil(dt / MAX_STEP));

/** A bank of independent number springs in flat arrays. */
export class SpringBank {
  readonly value: Float64Array;
  readonly velocity: Float64Array;
  readonly target: Float64Array;
  /** Oscillations per second, and damping ratio. */
  readonly frequency: Float64Array;
  readonly damping: Float64Array;

  constructor(readonly size: number) {
    this.value = new Float64Array(size);
    this.velocity = new Float64Array(size);
    this.target = new Float64Array(size);
    this.frequency = new Float64Array(size).fill(2);
    this.damping = new Float64Array(size).fill(0.8);
  }

  step(dt: number, haste = 1): void {
    const n = stepsFor(dt);
    const h = dt / n;
    const { value, velocity, target, frequency, damping } = this;
    for (let i = 0; i < this.size; i++) {
      const w = frequency[i] * haste * Math.PI * 2;
      const pull = w * w * h;
      const slow = 1 / (1 + 2 * damping[i] * w * h + pull * h);
      let x = value[i], v = velocity[i];
      const goal = target[i];
      for (let s = 0; s < n; s++) {
        v = (v + pull * (goal - x)) * slow;
        x += v * h;
      }
      value[i] = x;
      velocity[i] = v;
    }
  }

  /** Be there now, at rest. */
  settle(): void {
    this.value.set(this.target);
    this.velocity.fill(0);
  }
}

export class SpringVector {
  readonly value = new Vector3();
  readonly velocity = new Vector3();
  frequency = 2;
  damping = 0.8;

  step(target: Vector3, dt: number, haste = 1): void {
    const n = stepsFor(dt);
    const h = dt / n;
    const w = this.frequency * haste * Math.PI * 2;
    const k = w * w * h;
    const slow = 1 / (1 + 2 * this.damping * w * h + k * h);
    const { value: x, velocity: v } = this;
    for (let s = 0; s < n; s++) {
      v.x = (v.x + k * (target.x - x.x)) * slow;
      v.y = (v.y + k * (target.y - x.y)) * slow;
      v.z = (v.z + k * (target.z - x.z)) * slow;
      x.addScaledVector(v, h);
    }
  }

  settle(at: Vector3): void {
    this.value.copy(at);
    this.velocity.set(0, 0, 0);
  }
}

const delta = new Quaternion();
const turn = new Quaternion();
const pull = new Vector3();

export class SpringRotation {
  readonly value = new Quaternion();
  /** Radians per second about each axis. */
  readonly velocity = new Vector3();
  frequency = 2;
  damping = 0.9;

  step(target: Quaternion, dt: number, haste = 1): void {
    const n = stepsFor(dt);
    const h = dt / n;
    const w = this.frequency * haste * Math.PI * 2;
    const slow = 1 / (1 + 2 * this.damping * w * h + w * w * h * h);
    const { value: q, velocity: v } = this;
    for (let s = 0; s < n; s++) {
      // The remaining turn as axis * angle, the short way round
      delta.copy(q).invert().premultiply(target);
      if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w);
      const l = Math.hypot(delta.x, delta.y, delta.z);
      const angle = 2 * Math.atan2(l, delta.w);
      const scale = l > 1e-6 ? angle / l : 2;
      pull.set(delta.x, delta.y, delta.z);
      v.addScaledVector(pull, scale * w * w * h).multiplyScalar(slow);
      const speed = v.length();
      if (speed > 1e-9) q.premultiply(turn.setFromAxisAngle(pull.copy(v).divideScalar(speed), speed * h));
    }
    q.normalize();
  }

  settle(at: Quaternion): void {
    this.value.copy(at);
    this.velocity.set(0, 0, 0);
  }
}
