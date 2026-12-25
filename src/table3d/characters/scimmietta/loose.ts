// What is loose about Scimmietta, and follows the performance by itself:
// a fez that lies on her head without being fastened (it hops, slips and
// can be spun), its tassel, the tail that rolls up into a question mark or
// shoots up into an exclamation mark, the tongue, the legs that keep her
// toes on the edge of the table while she bounces, and the cushion.
//
// The performances steer it through four channels:
//   prop   fez: 1 = slipped down over the eyes, negative = pushed to the back
//   prop2  fez: turns per second
//   prop3  tongue: 1 = all the way out
//   prop4  tail: 0 = "?", 1 = "!"

import { Euler, Quaternion, Vector3 } from 'three';
import { Dangle } from '../rig/Dangle';
import type { Humanoid } from '../rig/Humanoid';
import { armSolution, limbRotation, solveArm } from '../rig/ik';
import type { BoneDef, RigBone } from '../rig/skeleton';
import { SpringRotation } from '../rig/spring';
import type { Vec3 } from '../sculpt/sdf';
import { CUSHION, LEG, ofHead, TAIL_BONES } from './body';
import { enlarged, FEZ, fezPoint, TASSEL, TONGUE } from './head';

const DEG = Math.PI / 180;
const IDENTITY = new Quaternion();
const RIGHT = new Vector3(1, 0, 0);
const DOWN = new Vector3(0, -1, 0);

const vec = (p: Vec3) => new Vector3(...p);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export const looseBones = (): BoneDef[] => [
  { name: 'fez', parent: 'head', at: ofHead(FEZ.at), to: ofHead(fezPoint([0, FEZ.height, 0])), r: 0.6 },
  { name: 'tasselA', parent: 'fez', at: ofHead(TASSEL.edge), to: ofHead(TASSEL.knot), r: 0.1 },
  { name: 'tasselB', parent: 'tasselA', at: ofHead(TASSEL.knot), to: ofHead(TASSEL.end), r: 0.1 },
  { name: 'tongueA', parent: 'jaw', at: ofHead(TONGUE.root), to: ofHead(TONGUE.mid), r: 0.2 },
  { name: 'tongueB', parent: 'tongueA', at: ofHead(TONGUE.mid), to: ofHead(TONGUE.tip), r: 0.2 },
];

/** How far the fez slips forward, and the pull that brings it down after a hop (units, seconds). */
const SLIP = 40 * DEG;
const GRAVITY = 30;
const HIGHEST_HOP = 0.75;
/** The skull the fez slides about, in head coordinates. */
const SKULL: Vec3 = [0, 0.16, -0.12];

const q1 = new Quaternion();
const q2 = new Quaternion();
const v1 = new Vector3();
const v2 = new Vector3();
const euler = new Euler();

class Fez {
  private readonly bone: RigBone;
  private readonly head: RigBone;
  private readonly follow = new SpringRotation();
  private readonly slide = new Quaternion();
  private readonly fromSkull = vec(enlarged(FEZ.at)).sub(vec(enlarged(SKULL)));
  private readonly atRest: Vector3;
  private readonly axis: Vector3;
  /** Square to the side of the fez below the point where the cord comes over the edge. */
  private readonly wall: Vector3;
  private readonly outward: Vector3;
  private readonly tassel: { dangle: Dangle; bone: RigBone; parent: RigBone }[];
  private ground = 0;
  private height = 0;
  private speed = 0;
  private angle = 0;
  private started = false;

  constructor(private readonly figure: Humanoid) {
    const { skeleton } = figure;
    this.bone = skeleton.get('fez');
    this.head = skeleton.get('head');
    this.atRest = this.bone.restPosition;
    this.axis = vec(fezPoint([0, 1, 0])).sub(vec(FEZ.at)).normalize();
    this.outward = vec(TASSEL.edge).sub(vec(fezPoint([0, FEZ.height, 0])));
    this.outward.addScaledVector(this.axis, -this.outward.dot(this.axis)).normalize();
    this.wall = this.outward.clone().addScaledVector(this.axis, (FEZ.brim - FEZ.crown) / FEZ.height).normalize();
    this.follow.frequency = 2.6;
    this.follow.damping = 0.32;
    this.tassel = [
      { name: 'tasselA', tip: TASSEL.knot, frequency: 1.9, damping: 0.16 },
      { name: 'tasselB', tip: TASSEL.end, frequency: 2.6, damping: 0.2 },
    ].map(({ name, tip, frequency, damping }) => {
      const bone = skeleton.get(name);
      return { bone, parent: bone.parent!, dangle: new Dangle(bone, vec(ofHead(tip)), frequency, damping) };
    });
  }

  update(dt: number): void {
    const { figure, head, follow, slide } = this;
    if (!this.started) {
      this.started = true;
      follow.settle(head.rotation);
      this.ground = head.carry(this.atRest, v1).y;
    }
    // Slipping: towards where it is pushed, and on when the head stops
    q1.setFromAxisAngle(RIGHT, figure.value('prop') * SLIP).premultiply(head.rotation);
    follow.step(q1, dt);
    slide.copy(head.rotation).invert().multiply(follow.value);
    v1.copy(this.fromSkull).applyQuaternion(slide).sub(this.fromSkull);
    v1.y += this.hop(dt);

    const turns = figure.value('prop2');
    this.angle += turns * 2 * Math.PI * dt;
    // Never left with the tassel over an eye
    if (Math.abs(turns) < 0.35) this.angle -= Math.sin(this.angle) * Math.min(1, 5 * dt);
    q1.setFromAxisAngle(this.axis, this.angle);
    this.bone.aim(q2.copy(head.rotation).multiply(slide).multiply(q1), v1);
    this.swingTassel(dt, turns);
  }

  /** Height above the head: thrown up when she jumps, falling back by itself. */
  private hop(dt: number): number {
    const ground = this.head.carry(this.atRest, v2).y;
    if (dt <= 0) return this.height;
    const lift = (ground - this.ground) / dt;
    this.ground = ground;
    this.speed -= GRAVITY * dt;
    this.height = clamp(this.height + (this.speed - lift) * dt, 0, HIGHEST_HOP);
    // On the head again: from here on they go together
    if (this.height === 0) this.speed = lift;
    return this.height;
  }

  /** Hangs straight down, but never into the side of the fez, and flies out in a spin. */
  private swingTassel(dt: number, turns: number): void {
    v1.copy(this.outward).applyQuaternion(this.bone.rotation);
    v1.multiplyScalar(Math.min(2.2, turns * turns * 0.9)).add(DOWN).normalize();
    v2.copy(this.wall).applyQuaternion(this.bone.rotation);
    const inside = v1.dot(v2) - 0.06;
    if (inside < 0) v1.addScaledVector(v2, -inside).normalize();
    q2.setFromUnitVectors(DOWN, v1);
    for (const { dangle, bone, parent } of this.tassel) {
      dangle.update(dt, 1, q1.copy(parent.rotation).multiply(bone.localRest).invert().multiply(q2));
    }
  }
}

class Tail {
  private readonly parts: { dangle: Dangle; /** Turn against the bone before it, in the picture plane. */ curl: number }[];
  private phase = 0;

  constructor(private readonly figure: Humanoid) {
    const heading = TAIL_BONES.map(({ at, to }) => Math.atan2(to![1] - at[1], to![0] - at[0]));
    this.parts = TAIL_BONES.map((def, i) => ({
      // Well damped: along twelve bones every wobble of the first would build up
      dangle: new Dangle(figure.skeleton.get(def.name), vec(def.to!), 2.6, 0.85, 0.7),
      // Straight from the first bone that points up
      curl: i > 3 ? Math.atan2(Math.sin(heading[i] - heading[i - 1]), Math.cos(heading[i] - heading[i - 1])) : 0,
    }));
  }

  update(dt: number): void {
    const wag = this.figure.value('wag');
    const straight = clamp(this.figure.value('prop4'), -0.35, 1.1);
    this.phase += dt * (1.3 + 5 * wag);
    this.parts.forEach(({ dangle, curl }, i) => {
      const amount = (2.2 + 4 * wag) * DEG;
      q1.setFromEuler(euler.set(
        0.5 * amount * Math.sin(this.phase * 0.7 - i * 0.6), 0, amount * Math.sin(this.phase - i * 0.55) - curl * straight,
      ));
      dangle.update(dt, 1, q1);
    });
  }
}

class Leg {
  private readonly thigh: RigBone;
  private readonly shin: RigBone;
  private readonly foot: RigBone;
  private readonly hip: Vector3;
  private readonly ankle: Vector3;
  private readonly solution = armSolution();

  constructor(private readonly figure: Humanoid, private readonly m: 1 | -1) {
    const side = m > 0 ? 'L' : 'R';
    this.thigh = figure.skeleton.get(`thigh${side}`);
    this.shin = figure.skeleton.get(`shin${side}`);
    this.foot = figure.skeleton.get(`foot${side}`);
    this.hip = this.thigh.restPosition;
    this.ankle = this.foot.restPosition;
  }

  update(hips: RigBone): void {
    const { solution: s, m } = this;
    // The toes let go when she jumps, and step in turn when she rocks from side to side
    const jump = hips.position.y - hips.restPosition.y;
    const step = Math.max(0, -m * this.figure.value('sway') - 5) * 0.022;
    const lift = Math.max(0, jump - 0.07) * 1.1 + step;
    hips.carry(this.hip, v1);
    v2.copy(this.ankle);
    v2.y += lift;
    solveArm(v1, v2, LEG.upper, LEG.lower, POLES[m > 0 ? 0 : 1], 1.12, s);
    this.thigh.aim(limbRotation(s.upper, s.hinge, q1));
    this.shin.aim(limbRotation(s.fore, s.hinge, q1));
    this.foot.aim(q1.setFromAxisAngle(RIGHT, Math.min(0.7, lift * 1.6)));
  }
}

const POLES = [1, -1].map((m) => {
  const hip = vec(LEG.hip), along = vec(LEG.ankle).sub(hip).normalize();
  const pole = vec(LEG.knee).sub(hip);
  pole.addScaledVector(along, -pole.dot(along));
  pole.x *= m;
  return pole;
});

export class Loose {
  private readonly fez: Fez;
  private readonly tail: Tail;
  private readonly legs: Leg[];
  private readonly hips: RigBone;
  private readonly tongueA: RigBone;
  private readonly tongueB: RigBone;
  private readonly cushion: RigBone;
  private readonly cushionAt = vec(CUSHION);

  constructor(private readonly figure: Humanoid) {
    const { skeleton } = figure;
    this.fez = new Fez(figure);
    this.tail = new Tail(figure);
    this.legs = [new Leg(figure, 1), new Leg(figure, -1)];
    this.hips = skeleton.get('hips');
    this.tongueA = skeleton.get('tongueA');
    this.tongueB = skeleton.get('tongueB');
    this.cushion = skeleton.get('cushion');
  }

  /** After the figure is posed. */
  update(dt: number): void {
    this.fez.update(dt);
    this.tail.update(dt);
    for (const leg of this.legs) leg.update(this.hips);

    const out = clamp(this.figure.value('prop3'), 0, 1.2);
    this.tongueA.bend(q1.setFromAxisAngle(RIGHT, -4 * DEG * out), v1.set(0, 0.03 * out, 0.36 * out));
    this.tongueB.bend(q1.setFromAxisAngle(RIGHT, 62 * DEG * out));

    // The cushion stays where it is and only gives under her weight
    const { hips, cushion } = this;
    q1.copy(hips.rotation).invert();
    v1.copy(this.cushionAt).sub(hips.position).applyQuaternion(q1).sub(cushion.offset);
    cushion.aim(IDENTITY, v1);
    cushion.bone.scale.y = clamp(1 + (hips.position.y - hips.restPosition.y) * 0.7, 0.8, 1.1);
  }
}
