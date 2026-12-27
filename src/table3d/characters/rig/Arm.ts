// One arm: a hand on springs that chases its target, and the bones behind it.

import { Quaternion, Vector3 } from 'three';
import { armPlan, handRotation, type ArmPlan, type BodyPlan } from './body';
import { fingerPose, Fingers, FINGERS, indexTip, pinchPoint, type FingerPoseName, type HandSpec, type Side } from './hand';
import { armSolution, limbRotation, solveArm } from './ik';
import type { HandPose } from './pose';
import type { RigBone, RigSkeleton } from './skeleton';
import { SpringRotation, SpringVector } from './spring';

const Y = new Vector3(0, 1, 0);
const PALM = new Vector3(0, 0, 1);
const MAX_STRETCH = 1.16;
/** No finger goes below this, into the cloth or a card that lies on it. */
const FLOOR = 0.03;

const fingersDirection = new Vector3();
const palmDirection = new Vector3();
const targetPosition = new Vector3();
const targetRotation = new Quaternion();
const touch = new Vector3();
const shoulder = new Vector3();
const pole = new Vector3();
const rotation = new Quaternion();
const twist = new Quaternion();
const shift = new Vector3();
const final = new Vector3();
const handTurn = new Quaternion();

export class Arm {
  readonly fingers: Fingers;
  /** Wrist and hand frame, seat space. */
  readonly position = new SpringVector();
  readonly rotation = new SpringRotation();
  readonly hand: RigBone;
  /** Between thumb and index finger as they hold a card, in the hand's frame. */
  readonly pinch: Vector3;
  private readonly out: 1 | -1;
  private readonly plan: ArmPlan;
  private readonly handSpec: HandSpec;
  private readonly collar: RigBone;
  private readonly chest: RigBone;
  private readonly upper: RigBone;
  private readonly fore: RigBone;
  private readonly twistBone: RigBone;
  private readonly solution = armSolution();
  /** Hand against forearm at rest, to tell how far the hand is twisted. */
  private readonly restWrist: Quaternion;
  private readonly palmPoint: Vector3;
  /** Tip of the index finger in each finger pose. */
  private readonly tips = {} as Record<FingerPoseName, Vector3>;
  private elbow = 0;
  /** 0 = springs lead, 1 = the hand is exactly where pin() says. */
  private pinned = 0;
  private readonly last = new Vector3();

  constructor(skeleton: RigSkeleton, plan: BodyPlan, readonly side: Side) {
    this.out = side === 'L' ? 1 : -1;
    this.plan = armPlan(plan, side);
    this.handSpec = plan.hand;
    this.collar = skeleton.get(`collar${side}`);
    this.chest = skeleton.get('chest');
    this.upper = skeleton.get(`upper${side}`);
    this.fore = skeleton.get(`fore${side}`);
    this.twistBone = skeleton.get(`twist${side}`);
    this.hand = skeleton.get(`hand${side}`);
    this.fingers = new Fingers(skeleton, side, plan.hand);
    this.restWrist = this.fore.restRotation.clone().invert().multiply(this.hand.restRotation);
    const thumbSide = -this.out;
    this.pinch = pinchPoint(plan.hand, fingerPose(plan.hand, 'hold'));
    this.pinch.x *= thumbSide;
    this.palmPoint = new Vector3(0, plan.hand.palm[1] * 1.1, plan.hand.palm[2]);
    for (const name of Object.keys(FINGERS) as FingerPoseName[]) {
      this.tips[name] = indexTip(plan.hand, fingerPose(plan.hand, name));
      this.tips[name].x *= thumbSide;
    }
    this.position.frequency = 2.1;
    this.position.damping = 0.78;
    this.rotation.frequency = 2.3;
    this.position.settle(this.plan.wrist);
    this.rotation.settle(this.plan.hand);
  }

  /** Wrist and orientation a hand pose asks for. */
  private read(pose: HandPose, head: RigBone, headCentre: Vector3): void {
    fingersDirection.set(pose.fingers[0] * this.out, pose.fingers[1], pose.fingers[2]);
    palmDirection.set(pose.palm[0] * this.out, pose.palm[1], pose.palm[2]);
    targetPosition.set(pose.at[0] * this.out, pose.at[1], pose.at[2]);
    if (pose.frame === 'head') {
      targetPosition.applyQuaternion(head.rotation).add(headCentre);
      fingersDirection.applyQuaternion(head.rotation);
      palmDirection.applyQuaternion(head.rotation);
    } else if (pose.frame === 'chest') {
      this.chest.carry(targetPosition, targetPosition);
      fingersDirection.applyQuaternion(this.chest.rotation);
      palmDirection.applyQuaternion(this.chest.rotation);
    }
    handRotation(fingersDirection, palmDirection, targetRotation);
    if (pose.touch !== 'wrist') {
      touch.copy(pose.touch === 'tip' ? this.tips[pose.shape] : this.palmPoint);
      targetPosition.sub(touch.applyQuaternion(targetRotation));
    }
  }

  chase(pose: HandPose, head: RigBone, headCentre: Vector3, dt: number, haste: number): void {
    this.read(pose, head, headCentre);
    this.position.step(targetPosition, dt, haste);
    this.rotation.step(targetRotation, dt, haste);
    this.fingers.set(fingerPose(this.handSpec, pose.shape));
    const lift = pose.elbow ?? 0;
    this.elbow += (lift - this.elbow) * (1 - Math.exp(-7 * haste * dt));
  }

  /**
   * Hold the hand at an exact place; `weight` fades it in from wherever the
   * springs are. Afterwards the springs carry on with the same speed.
   */
  pin(position: Vector3, orientation: Quaternion, weight: number, dt: number): void {
    this.position.value.lerp(position, weight);
    this.rotation.value.slerp(orientation, weight);
    if (this.pinned > 0.5 && dt > 0) {
      this.position.velocity.subVectors(this.position.value, this.last).divideScalar(dt).clampLength(0, 14);
      this.rotation.velocity.multiplyScalar(0.8);
    }
    this.pinned = weight;
  }

  unpin(): void {
    this.pinned = 0;
  }

  /** Another finger pose than the one the hand's target asks for. */
  pose(shape: FingerPoseName): void {
    this.fingers.set(fingerPose(this.handSpec, shape));
  }

  /**
   * Sets the bones. Call after the chest and the collar are placed. `shake`
   * (seat space) and `wave` (radians about the palm) are added to the springs.
   */
  solve(dt: number, haste: number, drum: number, phase: number, shake: Vector3, wave: number): void {
    const { solution: s, plan, out } = this;
    this.last.copy(this.position.value);
    final.copy(this.position.value).add(shake);
    handTurn.copy(this.rotation.value).multiply(twist.setFromAxisAngle(PALM, wave * out));
    // A hand at work knows how low it may go: there are fingers under the card that it lays down
    final.y = Math.max(final.y, final.y + (FLOOR + this.fingers.depth(handTurn) - final.y) * (1 - this.pinned));
    // The shoulder joint hangs on the collar bone
    shoulder.copy(plan.shoulder);
    this.collar.carry(shoulder, shoulder);
    const lift = this.elbow;
    pole.set(out * (0.55 + 0.9 * lift), -1 + 1.15 * lift, -0.35).applyQuaternion(this.collar.rotation);
    solveArm(shoulder, final, plan.upperLength, plan.foreLength, pole, MAX_STRETCH, s);
    limbRotation(s.upper, s.hinge, rotation);
    this.upper.aim(rotation);
    limbRotation(s.fore, s.hinge, rotation);
    this.fore.aim(rotation, shift.set(0, plan.upperLength * (s.stretch - 1), 0));

    // How far the hand is turned about the forearm, compared to rest
    twist.copy(this.restWrist).invert().premultiply(handTurn).premultiply(rotation.invert());
    const angle = 2 * Math.atan2(twist.y, twist.w);
    const half = (angle > Math.PI ? angle - 2 * Math.PI : angle < -Math.PI ? angle + 2 * Math.PI : angle) * 0.55;
    this.twistBone.bend(twist.setFromAxisAngle(Y, half), shift.set(0, (plan.foreLength * (s.stretch - 1)) / 2, 0));
    this.hand.aim(handTurn, shift);
    this.fingers.update(dt, haste, drum, phase);
  }

  settle(pose: HandPose, head: RigBone, headCentre: Vector3): void {
    this.read(pose, head, headCentre);
    this.position.settle(targetPosition);
    this.rotation.settle(targetRotation);
    this.fingers.set(fingerPose(this.handSpec, pose.shape));
    this.fingers.settle();
    this.elbow = pose.elbow ?? 0;
  }
}
