// The tip of the tail: Esperto's one hand. It is told where to be with the
// same HandPose a real hand gets (rig/pose.ts):
//
//   at        where it goes; `touch: 'tip'` = the very tip, otherwise the
//             place a little behind it that lies flat on things
//   fingers   which way the tail points there
//   palm      which way the end curls
//   shape     how far it curls (CURL)
//   elbow     how high the tail arches on its way there
//
// It comes up from behind the table edge at his right. The first component
// of all vectors points out, to that side.

import { Quaternion, Vector3 } from 'three';
import type { FingerPoseName } from '../rig/hand';
import type { HandPose } from '../rig/pose';
import type { RigSkeleton } from '../rig/skeleton';
import { SpringVector } from '../rig/spring';
import { TAIL_AT } from './plan';
import { SnakeSpine } from './SnakeSpine';
import { tailRadius } from './tubes';

/** Radians the last stretch curls. */
const CURL: Record<FingerPoseName, number> = {
  flat: 0.15, open: 0.4, point: 0.05, relaxed: 1.5, fan: 1, claw: 2, purse: 2.4, pinch: 2.6, push: 0.4, ring: 3.6, fist: 4.4, thumbUp: 0.3, clasp: 0.15,
};

/** Distances from the tip of the places that shape the end, and how the curl is shared out between them. */
const ARC = [0, 0.2, 0.42, 0.68, 1.05] as const;
const SHARE = [0.4, 0.3, 0.2, 0.1] as const;
export const ARC_POINTS = ARC.length;
/** The part that lies on things. */
const PAD = 2;

/** Where the tail comes up behind the table, and on down out of sight. */
const EDGE = new Vector3(-2.2, 0.0, 0.42);
const FORWARD = new Vector3(0, 0, 1);
const BELOW = new Vector3(-2.35, -1.5, 0.1);
const FAR_BELOW = new Vector3(-2.2, -7, 0);

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

const target = new Vector3();
const pointing = new Vector3();
const curling = new Vector3();
const axis = new Vector3();
const step = new Vector3();
const elbow = new Vector3();
const turn = new Quaternion();

export class Tail {
  readonly spine: SnakeSpine;
  private readonly place = new SpringVector();
  private readonly points = new SpringVector();
  private readonly curls = new SpringVector();
  /** x: curl, y: arch. */
  private readonly bend = new SpringVector();
  private readonly elbow = new SpringVector();
  private readonly edge = new SpringVector();
  private readonly arc = ARC.map(() => new Vector3());
  /** Where pin() wants the end, from the tip on. */
  readonly pinned = ARC.map(() => new Vector3());
  private weight = 0;
  private started = false;

  constructor(skeleton: RigSkeleton) {
    this.spine = new SnakeSpine(skeleton, 'tail', TAIL_AT, ARC_POINTS + 4, new Vector3(0, 0, 1));
    const { place, points, curls, bend, elbow: middle, edge } = this;
    [place.frequency, place.damping] = [1.75, 0.8];
    [points.frequency, points.damping] = [2, 0.8];
    [curls.frequency, curls.damping] = [2, 0.9];
    [bend.frequency, bend.damping] = [2.4, 0.6];
    // The rest of the tail comes along later
    [middle.frequency, middle.damping] = [1.35, 0.7];
    [edge.frequency, edge.damping] = [1.1, 0.8];
  }

  chase(pose: HandPose, head: Quaternion, headCentre: Vector3, dt: number, haste: number): void {
    target.set(-pose.at[0], pose.at[1], pose.at[2]);
    pointing.set(-pose.fingers[0], pose.fingers[1], pose.fingers[2]).normalize();
    curling.set(-pose.palm[0], pose.palm[1], pose.palm[2]).normalize();
    if (pose.frame === 'head') {
      target.applyQuaternion(head).add(headCentre);
      pointing.applyQuaternion(head);
      curling.applyQuaternion(head);
    }
    step.set(CURL[pose.shape], pose.elbow ?? 0, 0);
    if (pose.touch === 'tip') {
      // From the tip back to the part the springs lead
      this.shape(target, pointing, curling, step.x);
      target.copy(this.arc[PAD]).multiplyScalar(2).sub(this.arc[0]);
    }
    if (!this.started) {
      this.place.settle(target);
      this.points.settle(pointing);
      this.curls.settle(curling);
      this.bend.settle(step);
      return;
    }
    this.place.step(target, dt, haste);
    this.points.step(pointing, dt, haste);
    this.curls.step(curling, dt, haste);
    this.bend.step(step, dt, haste);
  }

  /** Puts the end into `pinned`, by `weight`; without it the springs take over again. */
  pin(weight: number, dt: number): void {
    // Letting go is soft: the end slips out of its hold
    this.weight = Math.max(weight, this.weight * Math.exp(-9 * dt));
  }

  /** The end's own places for a spot, a direction and a curl. */
  private shape(at: Vector3, along: Vector3, inward: Vector3, curl: number): void {
    const { arc } = this;
    axis.crossVectors(along, inward);
    if (axis.lengthSq() < 1e-4) axis.set(1, 0, 0);
    axis.normalize();
    step.copy(along).normalize();
    arc[ARC_POINTS - 1].set(0, 0, 0);
    for (let i = ARC_POINTS - 2; i >= 0; i--) {
      step.applyQuaternion(turn.setFromAxisAngle(axis, curl * SHARE[i]));
      arc[i].copy(arc[i + 1]).addScaledVector(step, ARC[i + 1] - ARC[i]);
    }
    target.copy(at).sub(arc[PAD]);
    for (const p of arc) p.add(target);
  }

  /**
   * Sets the bones. `shake` is added to the whole end, `tap` (0..1) lifts the
   * tip off the table, `wave` (radians) swings the end sideways.
   */
  solve(dt: number, haste: number, shake: Vector3, tap: number, wave: number): void {
    const { arc, pinned, weight, spine: { nodes } } = this;
    if (weight > 0.01) {
      // The springs stay where the end is held, to carry on from there
      this.place.value.lerp(pinned[PAD], weight);
      this.points.value.lerp(step.subVectors(pinned[PAD], pinned[ARC_POINTS - 1]).normalize(), weight);
    }
    this.shape(this.place.value, this.points.value, this.curls.value, this.bend.value.x);
    for (let i = 0; i < ARC_POINTS; i++) {
      const p = arc[i], loose = 1 - ARC[i] / 1.4;
      p.add(shake);
      p.y += tap * 0.42 * loose ** 2;
      if (wave !== 0 && i < ARC_POINTS - 1) {
        step.subVectors(p, arc[ARC_POINTS - 1]).applyQuaternion(turn.setFromAxisAngle(FORWARD, wave * loose));
        p.copy(arc[ARC_POINTS - 1]).add(step);
      }
      p.lerp(pinned[i], weight);
      if (weight < 0.5) rest(p, ARC[i]);
      nodes[i].copy(p);
    }

    // The arch between the end and the table edge
    const wrist = arc[ARC_POINTS - 1];
    const lift = this.bend.value.y;
    const high = clamp((wrist.y - 1) / 2.4, 0, 1);
    target.set(EDGE.x + clamp((wrist.x + 1.3) * 0.2, -0.3, 0.9), EDGE.y + 0.25 * high, EDGE.z);
    elbow.copy(wrist).lerp(target, 0.5);
    elbow.x -= 0.18 + 0.45 * high;
    elbow.y += 0.55 + lift * 1.1 - 0.35 * high;
    elbow.z += 0.1 + 0.25 * high;
    if (!this.started) {
      this.started = true;
      this.elbow.settle(elbow);
      this.edge.settle(target);
    }
    this.edge.step(target, dt, haste);
    this.elbow.step(elbow, dt, Math.max(1, haste * 0.9));
    const e = nodes[ARC_POINTS].copy(this.elbow.value);
    e.y = Math.max(e.y, 0.5);
    nodes[ARC_POINTS + 1].copy(this.edge.value);
    nodes[ARC_POINTS + 2].copy(BELOW).setX(this.edge.value.x - 0.1);
    nodes[ARC_POINTS + 3].copy(FAR_BELOW);
    this.spine.lay();
  }
}

/** Lies on the table instead of in it. */
function rest(p: Vector3, d: number): void {
  if (p.z > 0.6) p.y = Math.max(p.y, tailRadius(d) + 0.012);
}
