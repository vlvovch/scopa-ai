// What La Maschera wears loosely, and what follows the performance by itself:
// the tricorn, which goes into the hand for a bow and back onto the head, its
// plume, and the cape, which opens like wings when the arms go up.
//
// The performances steer it through two channels:
//   prop    1 = the hat is in the hand that plays, unless that is busy with
//           cards; 0 = on the head
//   prop2   plume: 1 = perked up, -1 = hanging sadly

import { Euler, Quaternion, Vector3 } from 'three';
import { Dangle } from '../rig/Dangle';
import { handRotation } from '../rig/body';
import type { Humanoid } from '../rig/Humanoid';
import type { HandPose } from '../rig/pose';
import type { RigBone } from '../rig/skeleton';
import { SpringRotation } from '../rig/spring';
import type { Vec3 } from '../sculpt/sdf';
import { BAND, PLUME_BONES } from './hat';

const DEG = Math.PI / 180;
const UP = new Vector3(0, 1, 0);
const SWAY_AXIS = new Vector3(0, 0, 1);
const NO_TURN = new Quaternion();

const q1 = new Quaternion();
const q2 = new Quaternion();
const v1 = new Vector3();
const v2 = new Vector3();

const vec = (p: Vec3) => new Vector3(...p);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smooth = (t: number) => t * t * (3 - 2 * t);

// -- the hat in the hand ------------------------------------------------------

/** Taking the tricorn by its front corner, from below: the arm is too short to come from above. Written like every HandPose. */
export const TAKE_HAT = {
  at: [0.9, 0.72, 1.7], frame: 'head', touch: 'wrist', fingers: [-0.5, 0.8, -0.33], palm: [-0.55, -0.6, -0.6], shape: 'pinch', elbow: 0.5,
} as const satisfies HandPose;

/** The same hold with the hat somewhere else: the wrist's place, and how far the hat is turned (degrees, about out, up and forward). */
export function withHat(wrist: Vec3, turn: Vec3, elbow = 0.35): HandPose {
  const q = new Quaternion().setFromEuler(new Euler(turn[0] * DEG, turn[1] * DEG, turn[2] * DEG));
  const turned = (v: Vec3): Vec3 => vec(v).applyQuaternion(q).toArray();
  return { at: wrist, touch: 'wrist', fingers: turned(TAKE_HAT.fingers), palm: turned(TAKE_HAT.palm), shape: 'pinch', elbow };
}

/** Seconds the hat takes back to the head if it is let go elsewhere. */
const RETURN = 0.36;

class Hat {
  private readonly bone: RigBone;
  private readonly head: RigBone;
  private readonly hand: RigBone;
  private readonly position = new Vector3();
  private readonly rotation = new Quaternion();
  /** Hat in the hand's frame: as it was taken, easing into the proper hold. */
  private readonly inHand = { position: new Vector3(), rotation: new Quaternion() };
  private readonly hold = { position: new Vector3(), rotation: new Quaternion() };
  private readonly left = { position: new Vector3(), rotation: new Quaternion() };
  private taken = false;
  private back = 1;
  /** The cards called the hand away: the hat stays on for the rest of the performance. */
  private missed = false;

  constructor(private readonly figure: Humanoid) {
    const { skeleton } = figure;
    this.bone = skeleton.get('hat');
    this.head = skeleton.get('head');
    this.hand = skeleton.get('handR');
    const { at, fingers, palm } = TAKE_HAT;
    handRotation(vec([-fingers[0], fingers[1], fingers[2]]), vec([-palm[0], palm[1], palm[2]]), q1).invert();
    this.hold.position.set(BAND[0] + at[0], BAND[1] - at[1], BAND[2] - at[2]).applyQuaternion(q1);
    this.hold.rotation.copy(q1);
  }

  update(dt: number): void {
    const { bone, head, hand, position, rotation, inHand, hold, left } = this;
    const asked = this.figure.value('prop') > 0.5;
    this.missed = asked && (this.missed || this.figure.atCards);
    const wanted = asked && !this.missed;
    if (wanted && !this.taken) {
      q1.copy(hand.rotation).invert();
      inHand.position.subVectors(this.position, hand.position).applyQuaternion(q1);
      inHand.rotation.copy(q1).multiply(rotation);
    } else if (!wanted && this.taken) {
      left.position.copy(position);
      left.rotation.copy(rotation);
      this.back = 0;
    }
    this.taken = wanted;
    if (wanted) {
      const ease = 1 - Math.exp(-12 * dt);
      inHand.position.lerp(hold.position, ease);
      inHand.rotation.slerp(hold.rotation, ease);
      position.copy(inHand.position).applyQuaternion(hand.rotation).add(hand.position);
      rotation.copy(hand.rotation).multiply(inHand.rotation);
    } else {
      head.carry(bone.restPosition, position);
      rotation.copy(head.rotation);
      if (this.back < 1) {
        this.back = Math.min(1, this.back + dt / RETURN);
        const t = smooth(this.back);
        const far = left.position.distanceTo(position);
        position.lerpVectors(left.position, position, t).addScaledVector(UP, far * 0.55 * Math.sin(Math.PI * t));
        rotation.slerpQuaternions(left.rotation, rotation, t);
      }
    }
    // The bone hangs on the head; its shift is measured in the head's frame
    q1.copy(head.rotation).invert();
    v1.copy(position).sub(head.position).applyQuaternion(q1).sub(bone.offset);
    bone.aim(rotation, v1);
  }
}

// -- plume and cape -----------------------------------------------------------

class Plume {
  private readonly parts: Dangle[];
  private phase = 0;

  constructor(private readonly figure: Humanoid) {
    const { skeleton } = figure;
    // Heavier towards the root, whippy at the end
    this.parts = PLUME_BONES.map((name, i) => {
      const bone = skeleton.get(name);
      return new Dangle(bone, vec(bone.def.to!), 2.2 - i * 0.18, 0.34, 0.85);
    });
  }

  update(dt: number): void {
    const mood = clamp(this.figure.value('prop2'), -1.3, 1.3);
    this.phase += dt * (1.1 + 0.8 * Math.max(0, mood));
    this.parts.forEach((part, i) => {
      const bend = mood < 0 ? -mood * 18 : -mood * 9;
      const breeze = 1.6 * Math.sin(this.phase - i * 0.7);
      part.update(dt, 1, q2.setFromAxisAngle(SWAY_AXIS, (i === 0 ? 0.5 : 1) * (bend + breeze) * DEG));
    });
  }
}

/** How much of the arm's turn the cloth takes over. */
const SPREAD = 0.58;

/**
 * One side of the cape. It lies over an arm that is raised or stretched out;
 * an arm that reaches forward or across the body comes out from under it.
 */
class Wing {
  private readonly bone: RigBone;
  private readonly upper: RigBone;
  private readonly collar: RigBone;
  private readonly armAtRest: Vector3;
  private readonly fall = new SpringRotation();

  constructor(figure: Humanoid, private readonly side: 1 | -1) {
    const { skeleton } = figure;
    const name = side > 0 ? 'L' : 'R';
    this.upper = skeleton.get(`upper${name}`);
    this.collar = skeleton.get(`collar${name}`);
    this.bone = skeleton.get(`wing${name}`);
    this.armAtRest = UP.clone().applyQuaternion(this.upper.restRotation);
    this.fall.frequency = 1.5;
    this.fall.damping = 0.5;
  }

  update(dt: number): void {
    const { bone, upper, collar, armAtRest } = this;
    // The arm as the shoulder sees it
    q1.copy(collar.rotation).multiply(q2.copy(collar.restRotation).invert());
    v1.copy(UP).applyQuaternion(upper.rotation).applyQuaternion(q2.copy(q1).invert());
    const spread = smooth(clamp((v1.y - armAtRest.y) * 0.75 + (v1.x - armAtRest.x) * this.side * 0.9, 0, 1));
    // From an arm held up high it slides back towards the shoulder
    const open = spread * (1 - 0.5 * smooth(clamp(v1.y / 0.8, 0, 1)));
    q2.setFromUnitVectors(armAtRest, v1).slerp(NO_TURN, 1 - SPREAD * open).premultiply(q1);
    this.fall.step(q2, dt);
    // It goes along with the elbow only as far as the arm carries it
    collar.carry(bone.restPosition, v2);
    upper.carry(bone.restPosition, v1).sub(v2).multiplyScalar(open).applyQuaternion(q2.copy(collar.rotation).invert());
    bone.aim(this.fall.value, v1);
  }
}

/**
 * What lies over the upper arm goes with it when it reaches forward, so that
 * the arm comes out from under the cloth and not through it. From an arm that
 * is raised or stretched out sideways the cloth slides off again.
 */
class Drape {
  private readonly bone: RigBone;
  private readonly upper: RigBone;
  private readonly collar: RigBone;
  private readonly armAtRest: Vector3;

  /** `slides`: how far it slides off, 0..1. */
  constructor({ skeleton }: Humanoid, name: 'drape' | 'hem', private readonly side: 'L' | 'R', private readonly slides: number) {
    this.bone = skeleton.get(`${name}${side}`);
    this.upper = skeleton.get(`upper${side}`);
    this.collar = skeleton.get(`collar${side}`);
    this.armAtRest = UP.clone().applyQuaternion(this.upper.restRotation);
  }

  update(): void {
    const { bone, upper, collar, armAtRest } = this;
    q1.copy(collar.rotation).multiply(q2.copy(collar.restRotation).invert());
    v1.copy(UP).applyQuaternion(upper.rotation).applyQuaternion(q2.copy(q1).invert());
    const side = this.side === 'L' ? 1 : -1, out = v1.x * side;
    const slid = Math.max(smooth(clamp((out - 0.68) / 0.28, 0, 1)), smooth(clamp((v1.y - 0.45) / 0.4, 0, 1)));
    // Across the body the arm goes alone, out through the opening
    v1.setX(Math.max(-0.1, out) * side).normalize();
    bone.aim(q2.setFromUnitVectors(armAtRest, v1).slerp(NO_TURN, this.slides * slid).premultiply(q1));
  }
}

/** The chin around the centre of the head, and how the head makes room for an arm: degrees up, and the way up and back. */
const CHIN = new Vector3(0, -0.8, 1.25);
const RAISED = { degrees: 17, shift: new Vector3(0, 0.1, -0.16) };
const AXIS_X = new Vector3(1, 0, 0);

/**
 * The mask juts out where the arm passes when it reaches across close to the
 * body (the scopa card on its pile): the chin goes up, out of the way of the
 * elbow. A hand that comes to the mask on purpose has its elbow far below.
 */
class Chin {
  private readonly head: RigBone;
  private readonly elbow: RigBone;
  private readonly wrist: RigBone;
  private readonly chin = CHIN.clone();
  private raised = 0;
  private speed = 0;

  constructor({ skeleton }: Humanoid, centre: Vec3) {
    this.head = skeleton.get('head');
    this.elbow = skeleton.get('foreR');
    this.wrist = skeleton.get('handR');
    this.chin.add(vec(centre));
  }

  update(dt: number): void {
    const { head, elbow, wrist } = this;
    head.carry(this.chin, v1);
    let near = Infinity;
    for (let t = 0; t <= 0.6; t += 0.2) near = Math.min(near, v2.lerpVectors(elbow.position, wrist.position, t).distanceTo(v1));
    const goal = 1 - smooth(clamp((near - 0.3) / 0.35, 0, 1));
    // A critically damped spring, exact for any step
    const w = 22, x = this.raised - goal, c = this.speed + w * x, e = Math.exp(-w * dt);
    this.raised = goal + (x + c * dt) * e;
    this.speed = (this.speed - w * c * dt) * e;
    if (this.raised < 1e-3) return;
    q1.copy(head.rotation).multiply(q2.setFromAxisAngle(AXIS_X, -RAISED.degrees * DEG * this.raised));
    v1.copy(head.bone.position).sub(head.offset).addScaledVector(RAISED.shift, this.raised);
    head.aim(q1, v1);
  }
}

export class Loose {
  private readonly chin: Chin;
  private readonly hat: Hat;
  private readonly plume: Plume;
  private readonly wings: Wing[];
  private readonly drapes: Drape[];

  constructor(figure: Humanoid) {
    this.chin = new Chin(figure, figure.spec.plan.head);
    this.hat = new Hat(figure);
    this.plume = new Plume(figure);
    this.wings = [new Wing(figure, 1), new Wing(figure, -1)];
    this.drapes = (['L', 'R'] as const).flatMap((side) => [new Drape(figure, 'drape', side, 0.85), new Drape(figure, 'hem', side, 0.55)]);
  }

  /** After the figure is posed. */
  update(dt: number): void {
    this.chin.update(dt);
    this.hat.update(dt);
    this.plume.update(dt);
    for (const wing of this.wings) wing.update(dt);
    for (const drape of this.drapes) drape.update();
  }
}
