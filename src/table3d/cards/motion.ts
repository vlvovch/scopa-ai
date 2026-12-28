// How a single card moves. A card has a place it belongs to, and may have a
// few steps to get there: fly in an arc, or be carried by a hand. Once the
// steps are done it stays with its place, however that moves; whatever gap is
// left closes like a damped spring. So everything can be interrupted at any
// moment and still ends up right.

import { Quaternion, Vector3 } from 'three';
import { CARD_H, CARD_T, CARD_W } from '../space';

/** Position, attitude and look of a card at one moment. */
export class Pose {
  readonly position = new Vector3();
  readonly quaternion = new Quaternion();
  scale = 1;
  /** How far the short ends curl towards the face (world units). */
  bend = 0;
  /** 0 = lit by the venue, 1 = by the light of the player's hand. */
  held = 0;

  copy(other: Pose): this {
    this.position.copy(other.position);
    this.quaternion.copy(other.quaternion);
    this.scale = other.scale;
    this.bend = other.bend;
    this.held = other.held;
    return this;
  }
}

type Ease = (u: number) => number;

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const smooth = (x: number): number => {
  const u = clamp01(x);
  return u * u * (3 - 2 * u);
};

/** Quick to leave, slow to arrive: a card sent across the cloth. */
const glide: Ease = (u) => 1 - (1 - smooth(Math.pow(u, 0.82))) ** 1.7;
/** Out of the hand: a slow start, for what is close to the eye seems to move faster. */
export const toss: Ease = (u) => smooth(Math.pow(u, 1.12)) * 0.65 + smooth(u) * 0.35;
/** A steady hand: leaves and arrives gently. */
export const carry: Ease = (u) => u * u * u * (u * (u * 6 - 15) + 10);

/** Moves `value` towards `target`; `rate` is roughly how often per second it gets there. */
export const approach = (value: number, target: number, rate: number, dt: number): number =>
  target + (value - target) * Math.exp(-rate * dt);

export interface Flight {
  kind: 'fly';
  sec: number;
  wait?: number;
  /** A stop on the way. Without it the card flies to its place. */
  via?: Pose;
  /** Height of the arc. */
  lift?: number;
  ease?: Ease;
  /** Part of the flight during which the card turns over, if it has to. */
  flip?: readonly [number, number];
  /** Turn around the vertical axis on the way, radians. */
  sway?: number;
  /** How far the leading edge rises, radians. */
  tilt?: number;
  bend?: number;
  /** It is put in among others in a hand: first in line with its place, so far above it and before the others (in the card's frame), then down along them. */
  slip?: { readonly up: number; readonly out: number };
  /** Draws back before it leaves (0..1). */
  windup?: number;
  begin?: () => void;
  land?: () => void;
  /** The flight was called off, or never began. */
  abort?: () => void;
  /**
   * What is heard when it sets off, and when it touches what it lands on; not
   * for one that is called off, nor for one that nobody sees (snap). `left`:
   * seconds until then, for they are called a little early: by MovingCard.ahead,
   * and `touches` by `sooner` as well.
   */
  departs?: (left: number) => void;
  touches?: (left: number) => void;
  sooner?: number;
}

/** In somebody's hand, or under it; `follow` writes the pose and says whether it goes on. */
export interface Carried {
  kind: 'carried';
  follow: (dt: number, out: Pose) => boolean;
  /** Time constant with which the card snaps to the hand (1/s). */
  rate: number;
  /** As MovingCard.onto. */
  onto?: boolean;
  land?: () => void;
  abort?: () => void;
}

export type Step = Flight | Carried;

const UP = new Vector3(0, 1, 0);
const LONG_AXIS = new Vector3(0, 1, 0);
/** The part of its flight after which a card that slips in among others is in line with them. */
const LINED_UP = 0.75;
/** So far it swings out towards the player on the way, around whoever still bends over the table. */
const AROUND = 2.5;

const axis = new Vector3();
const before = new Vector3();
const turn = new Quaternion();
const flat = new Quaternion();
const goal = new Pose();
const axisX = new Vector3();
const axisY = new Vector3();
const normalA = new Vector3();
const normalB = new Vector3();

/** How far the lowest corner of a card lies below its centre. */
export function overhang(quaternion: Quaternion, scale: number): number {
  axisX.set(1, 0, 0).applyQuaternion(quaternion);
  axisY.set(0, 1, 0).applyQuaternion(quaternion);
  return (Math.abs(axisX.y) * CARD_W + Math.abs(axisY.y) * CARD_H) * 0.5 * scale;
}

/** Rotation as axis times angle, the short way round. */
function toVector(q: Quaternion, out: Vector3): Vector3 {
  const sign = q.w < 0 ? -1 : 1;
  const sin = Math.hypot(q.x, q.y, q.z);
  if (sin < 1e-6) return out.set(0, 0, 0);
  const angle = 2 * Math.atan2(sin, q.w * sign);
  return out.set(q.x, q.y, q.z).multiplyScalar((sign * angle) / sin);
}

function fromVector(v: Vector3, out: Quaternion): Quaternion {
  const angle = v.length();
  return angle < 1e-6 ? out.identity() : out.setFromAxisAngle(axis.copy(v).divideScalar(angle), angle);
}

/** Advances a critically damped spring at rest in 0. */
function settle(offset: Vector3, velocity: Vector3, rate: number, dt: number): void {
  const decay = Math.exp(-rate * dt);
  for (const c of ['x', 'y', 'z'] as const) {
    const push = velocity[c] + rate * offset[c];
    offset[c] = (offset[c] + push * dt) * decay;
    velocity[c] = (push - rate * offset[c] / decay) * decay;
  }
}

export class MovingCard {
  readonly pose = new Pose();
  readonly steps: Step[] = [];
  /** How quickly the card closes the gap to where it belongs (1/s). */
  rate = 15;
  /** So many seconds before it happens a sound has to be asked for (sound/CardSounds.ts). */
  ahead = 0;
  /**
   * What it comes down on are other cards. However fast it still falls when it has to do something else, it ends on them:
   * no corner of it gets below the place where it is going to lie. Otherwise only the cloth stops it.
   */
  onto = false;

  private readonly from = new Pose();
  private readonly velocity = new Vector3();
  /** Its place moves too, a hand for instance, and takes along the card that is in it: how fast, and where it was. */
  private readonly riding = new Vector3();
  private readonly seat = new Vector3();
  private seated = false;
  private readonly momentum = new Vector3();
  private readonly offset = new Vector3();
  private readonly offsetVelocity = new Vector3();
  private readonly turnOffset = new Vector3();
  private readonly turnVelocity = new Vector3();
  private scaleOffset = 0;
  private bendOffset = 0;
  private heldOffset = 0;
  private readonly heading = new Vector3();
  private distance = 0;
  private flipSide = 0;
  private clock = 0;
  /** null: between two steps; otherwise the step that has begun. */
  private current: Step | null = null;
  private attached = false;
  /** Of this flight: heard as it set off / as it touched down. */
  private departed = false;
  private touched = false;

  /** `place` writes where the card belongs at this moment. */
  constructor(private readonly place: (out: Pose) => void) {}

  get busy(): boolean {
    return this.steps.length > 0;
  }

  /** How much of the way to its place is done, 0..1; 0 as long as the card waits or has a stop to make first. */
  get arrived(): number {
    const [step] = this.steps;
    if (!step) return 1;
    if (this.steps.length > 1 || step.kind !== 'fly' || step.via || this.current !== step) return 0;
    return step.sec > 0 ? clamp01((this.clock - (step.wait ?? 0)) / step.sec) : 1;
  }

  /** Call off whatever the card was doing. It carries on from where it is. */
  interrupt(): void {
    const called = this.steps.splice(0);
    this.rewind();
    for (const step of called) step.abort?.();
    this.detach();
  }

  /** The place has changed: keep the card where it is and let it catch up. */
  detach(): void {
    if (this.busy) return;
    this.place(goal);
    this.keepOffset(goal);
    // Only what it is faster than the hand carries it past its new place
    if (this.seated) this.offsetVelocity.sub(this.riding);
    this.sit(goal, 0);
  }

  /** It is with its place now; `dt`: since it was the last time. */
  private sit({ position }: Pose, dt: number): void {
    if (dt > 0 && this.seated) this.riding.copy(position).sub(this.seat).divideScalar(dt);
    else if (!this.seated) this.riding.set(0, 0, 0);
    this.seat.copy(position);
    this.seated = true;
  }

  /** Put the card where it belongs, at once. */
  snap(): void {
    for (const step of this.steps.splice(0)) step.land?.();
    this.rewind();
    this.place(this.pose);
    this.seated = false;
    this.clearOffset();
    this.velocity.set(0, 0, 0);
  }

  /** The next step has not begun. */
  private rewind(): void {
    this.current = null;
    this.clock = 0;
    this.departed = this.touched = false;
  }

  /** Let go of a card that was moved from outside: it keeps its speed. */
  push(velocity: Vector3): void {
    this.velocity.copy(velocity);
    this.seated = false;
  }

  /** Tip the card over a little, or turn it where it lies (y): it rocks back by itself. */
  nudge(x: number, z: number, y = 0): void {
    this.turnVelocity.x += x;
    this.turnVelocity.y += y;
    this.turnVelocity.z += z;
  }

  advance(dt: number): void {
    if (dt <= 0) return;
    const { pose } = this;
    before.copy(pose.position);
    this.follow(dt);
    this.velocity.copy(pose.position).sub(before).divideScalar(dt);
  }

  private follow(dt: number): void {
    let left = dt;
    while (this.steps.length > 0) {
      const step = this.steps[0];
      this.seated = false;
      const rest = this.perform(step, left);
      if (rest === null) return;
      this.steps.shift();
      this.rewind();
      left = rest;
      this.velocity.set(0, 0, 0);
      if (step.kind !== 'fly' || step.via) {
        // Carry on from here, towards the next stop or the place itself
        if (this.steps.length === 0) this.detach();
      } else {
        this.clearOffset();
      }
      step.land?.();
    }
    this.place(goal);
    this.sit(goal, left);
    this.applyOffset(goal, left, this.rate, this.onto);
  }

  /** Runs one step; returns the time it did not need, or null while it is still going on. */
  private perform(step: Step, dt: number): number | null {
    switch (step.kind) {
      case 'fly':
        return this.fly(step, dt);
      case 'carried': {
        if (this.current !== step) {
          this.current = step;
          this.attached = false;
        }
        if (!step.follow(dt, goal)) return 0;
        if (!this.attached) {
          this.attached = true;
          this.keepOffset(goal);
        }
        this.applyOffset(goal, dt, step.rate, step.onto);
        return null;
      }
    }
  }

  private fly(step: Flight, dt: number): number | null {
    const wait = step.wait ?? 0;
    this.clock += dt;
    this.sound(step, wait - this.clock);
    if (this.clock < wait) return null;
    const { pose, from } = this;
    if (step.via) goal.copy(step.via);
    else this.place(goal);

    if (this.current !== step) {
      this.current = step;
      step.begin?.();
      from.copy(pose);
      this.heading.copy(goal.position).sub(from.position).setY(0);
      this.distance = this.heading.length();
      if (this.distance > 1e-3) this.heading.divideScalar(this.distance);
      else this.heading.set(0, 0, 0);
      normalA.set(0, 0, 1).applyQuaternion(from.quaternion);
      normalB.set(0, 0, 1).applyQuaternion(goal.quaternion);
      this.flipSide = normalA.dot(normalB) < -0.2 ? (this.heading.x < 0 ? -1 : 1) : 0;
      this.momentum.copy(this.velocity);
    }

    const time = this.clock - wait;
    const u = step.sec > 0 ? time / step.sec : 1;
    if (u >= 1) {
      pose.copy(goal);
      return time - step.sec;
    }
    const k = (step.ease ?? glide)(step.slip ? Math.min(1, u / LINED_UP) : u);
    /** What only happens on the way there is over by then. */
    const way = step.slip ? k : u;
    if (step.slip) {
      const above = 1 - smooth((u - 0.4) / 0.6);
      goal.position.add(axis.set(0, step.slip.up * above, step.slip.out * above).applyQuaternion(goal.quaternion));
    }
    const arch = Math.sin(Math.PI * Math.pow(way, 0.9));
    const { position, quaternion } = pose;

    position.copy(from.position).lerp(goal.position, k);
    position.y += (step.lift ?? 0) * arch;
    if (step.slip) position.z += AROUND * arch;
    // Keep moving the way the card was moving when it was sent off
    position.addScaledVector(this.momentum, 0.12 * (1 - Math.exp(-time / 0.12)) * (1 - k));
    if (step.windup) {
      const back = Math.sin(Math.PI * clamp01(u / 0.3)) * step.windup;
      position.addScaledVector(this.heading, -0.35 * back);
      position.y += 0.12 * back;
    }

    if (this.flipSide !== 0) {
      const [start, end] = step.flip ?? [0.1, 0.85];
      flat.copy(goal.quaternion).multiply(turn.setFromAxisAngle(LONG_AXIS, -this.flipSide * Math.PI));
      quaternion.copy(from.quaternion).slerp(flat, k);
      quaternion.multiply(turn.setFromAxisAngle(LONG_AXIS, this.flipSide * Math.PI * smooth((u - start) / (end - start))));
    } else {
      quaternion.copy(from.quaternion).slerp(goal.quaternion, k);
    }
    if (step.sway) quaternion.premultiply(turn.setFromAxisAngle(UP, step.sway * Math.sin(Math.PI * k)));
    if (step.tilt && this.distance > 0.05) {
      // Nose up until the very end, when the card slaps down flat
      axis.crossVectors(this.heading, UP);
      const angle = step.tilt * Math.min(1, this.distance / 2) * Math.sin(Math.PI * Math.pow(way, 1.6));
      quaternion.premultiply(turn.setFromAxisAngle(axis, angle));
    }

    pose.scale = from.scale + (goal.scale - from.scale) * k;
    // Leaving the hand it keeps that light until it lies down, and the other way round
    pose.held = from.held + (goal.held - from.held) * smooth(goal.held < from.held ? (u - 0.4) / 0.55 : u / 0.6);
    normalA.set(0, 0, 1).applyQuaternion(quaternion);
    pose.bend = from.bend + (goal.bend - from.bend) * k + (step.bend ?? 0.05) * Math.sin(Math.PI * way) * Math.sign(normalA.y);

    // Never through the table, nor through what lies under the destination
    const support = 0.012 + (step.slip ? 0 : (Math.min(goal.position.y, 1) - CARD_T / 2 - 0.012) * k);
    position.y = Math.max(position.y, support + overhang(quaternion, pose.scale));
    return null;
  }

  /** `left`: until the flight begins. */
  private sound(step: Flight, left: number): void {
    const { ahead } = this;
    if (!this.departed && left <= ahead) {
      this.departed = true;
      step.departs?.(left);
    }
    if (!this.touched && left + step.sec <= ahead + (step.sooner ?? 0)) {
      this.touched = true;
      step.touches?.(left + step.sec);
    }
  }

  private keepOffset(target: Pose): void {
    const { pose } = this;
    this.offset.copy(pose.position).sub(target.position);
    this.offsetVelocity.copy(this.velocity);
    toVector(turn.copy(pose.quaternion).multiply(flat.copy(target.quaternion).invert()), this.turnOffset);
    this.turnVelocity.set(0, 0, 0);
    this.scaleOffset = pose.scale - target.scale;
    this.bendOffset = pose.bend - target.bend;
    this.heldOffset = pose.held - target.held;
  }

  private clearOffset(): void {
    this.offset.set(0, 0, 0);
    this.offsetVelocity.set(0, 0, 0);
    this.turnOffset.set(0, 0, 0);
    this.turnVelocity.set(0, 0, 0);
    this.scaleOffset = 0;
    this.bendOffset = 0;
    this.heldOffset = 0;
  }

  private applyOffset(target: Pose, dt: number, rate: number, onto = false): void {
    const { pose } = this;
    settle(this.offset, this.offsetVelocity, rate, dt);
    settle(this.turnOffset, this.turnVelocity, rate, dt);
    const decay = Math.exp(-rate * dt);
    this.scaleOffset *= decay;
    this.bendOffset *= decay;
    this.heldOffset *= decay;
    pose.position.copy(target.position).add(this.offset);
    pose.quaternion.copy(fromVector(this.turnOffset, turn)).multiply(target.quaternion);
    const lowest = onto ? Math.max(0.006, target.position.y - overhang(target.quaternion, target.scale) - CARD_T / 2) : 0.006;
    pose.position.y = Math.max(pose.position.y, lowest + overhang(pose.quaternion, target.scale));
    pose.scale = target.scale + this.scaleOffset;
    pose.bend = target.bend + this.bendOffset;
    pose.held = target.held + this.heldOffset;
  }
}
