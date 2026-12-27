// Hands. Everything is given for the RIGHT hand in its own frame:
//   +y along the fingers, +z out of the palm, +x towards the thumb,
//   origin at the wrist.
// The left hand is its mirror image.

import { Quaternion, Vector3 } from 'three';
import { blend, ellipsoid, limb, type Shape, type Vec3 } from '../sculpt/sdf';
import { SpringBank } from './spring';
import type { BoneDef, RigBone, RigSkeleton } from './skeleton';

export type Side = 'L' | 'R';

export interface DigitSpec {
  base: Vec3;
  direction: Vec3;
  /** Of the two segments. */
  lengths: readonly [number, number];
  /** Thickness at the base and at the tip. */
  radii: readonly [number, number];
}

export interface HandSpec {
  /** Half width, half length, half thickness. */
  palm: Vec3;
  /** Index finger first. Two to four. */
  fingers: DigitSpec[];
  thumb: DigitSpec;
  /** Poses this hand takes in its own way, where its proportions ask for it. */
  poses?: Partial<Record<FingerPoseName, FingerPose>>;
}

/** A chunky three-fingered puppet hand, about 1.1 long. */
export const PUPPET_HAND: HandSpec = {
  palm: [0.27, 0.27, 0.13],
  fingers: [
    { base: [0.2, 0.44, 0], direction: [0.12, 1, 0], lengths: [0.29, 0.25], radii: [0.112, 0.092] },
    { base: [0, 0.48, 0], direction: [0, 1, 0], lengths: [0.31, 0.27], radii: [0.117, 0.095] },
    { base: [-0.2, 0.43, 0], direction: [-0.12, 1, 0], lengths: [0.27, 0.23], radii: [0.108, 0.088] },
  ],
  thumb: { base: [0.17, 0.12, 0.05], direction: [0.8, 0.58, 0.18], lengths: [0.28, 0.24], radii: [0.12, 0.09] },
  poses: {
    // Thick fingers part further
    hold: { curl: [[20, 38], [21, 36], [21, 33]], spread: 7, thumb: [0.08, 0.86, 0.47, 3] },
  },
};

const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const along = (d: DigitSpec, distance: number): Vec3 => {
  const u = unit(d.direction);
  return [d.base[0] + u[0] * distance, d.base[1] + u[1] * distance, d.base[2] + u[2] * distance];
};

/** A plain soft hand to start from: paint it, or blend claws, cuffs, seams into it. */
export function handShape(spec: HandSpec): Shape {
  const [w, h, t] = spec.palm;
  const digit = (d: DigitSpec) => {
    const [r0, r1] = d.radii;
    const mid = along(d, d.lengths[0]);
    return blend(0.03,
      limb(d.base, mid, r0, (r0 + r1) / 2),
      limb(mid, along(d, d.lengths[0] + d.lengths[1] - r1 * 0.5), (r0 + r1) / 2, r1),
    );
  };
  return blend(0.09,
    ellipsoid(w * 1.05, h * 1.1, t * 1.15).at(0, h * 0.95, 0),
    ellipsoid(w * 0.55, h * 0.75, t * 1.1).at(w * 0.45, h * 0.7, t * 0.35),
    // Together first, with little melt: the fingers stay apart from each other
    blend(0.02, ...spec.fingers.map(digit)),
    digit(spec.thumb),
    limb([0, -0.1, 0], [0, h * 0.6, 0], t * 1.25, t * 1.3),
  );
}

export const digitBone = (side: Side, digit: number | 'T', joint: 'a' | 'b'): string => `${side}${digit}${joint}`;

/** Bones of one hand; `rotation` and `wrist` place its frame in seat space at rest. */
export function handBones(spec: HandSpec, side: Side, wrist: Vector3, rotation: Quaternion): BoneDef[] {
  const m = side === 'R' ? 1 : -1;
  const place = (p: Vec3): Vec3 => new Vector3(p[0] * m, p[1], p[2]).applyQuaternion(rotation).add(wrist).toArray();
  const hand = `hand${side}`;
  const digit = (d: DigitSpec, name: number | 'T'): BoneDef[] => {
    const joint = along(d, d.lengths[0]);
    return [
      { name: digitBone(side, name, 'a'), parent: hand, at: place(d.base), to: place(joint), r: d.radii[0], rest: rotation },
      {
        name: digitBone(side, name, 'b'), parent: digitBone(side, name, 'a'),
        at: place(joint), to: place(along(d, d.lengths[0] + d.lengths[1])), r: d.radii[1], rest: rotation,
      },
    ];
  };
  return [
    {
      name: hand, parent: `fore${side}`, at: wrist.toArray(), to: place([0, spec.palm[1] * 1.3, 0]), r: spec.palm[0] * 0.9, rest: rotation,
    },
    ...spec.fingers.flatMap((f, i) => digit(f, i)),
    ...digit(spec.thumb, 'T'),
  ];
}

/** Degrees: how far each finger is bent (base, tip), index first. */
export interface FingerPose {
  curl: readonly (readonly [number, number])[];
  /** Degrees between neighbouring fingers. */
  spread: number;
  /** Where the thumb points, and how far its tip bends. */
  thumb: readonly [number, number, number, number];
}

const same = (a: number, b: number): readonly (readonly [number, number])[] => [[a, b], [a, b], [a, b], [a, b]];

export const FINGERS = {
  relaxed: { curl: [[14, 22], [20, 26], [26, 30], [30, 32]], spread: 3, thumb: [0.7, 0.68, 0.3, 14] },
  flat: { curl: same(-2, 4), spread: 5, thumb: [0.82, 0.55, 0.05, 4] },
  open: { curl: same(-10, 2), spread: 15, thumb: [0.98, 0.2, 0.05, -8] },
  fist: { curl: same(82, 92), spread: 0, thumb: [0.2, 0.72, 0.72, 42] },
  point: { curl: [[0, 4], [78, 92], [82, 92], [84, 92]], spread: 0, thumb: [0.25, 0.75, 0.65, 40] },
  pinch: { curl: [[50, 52], [32, 42], [22, 36], [20, 34]], spread: 7, thumb: [0.12, 0.72, 0.72, 12] },
  /** A card by its edge: the fingers lie along its back, the thumb on its face, and nothing goes through it. */
  hold: { curl: [[18, 45], [18, 43], [18, 42], [18, 40]], spread: 6, thumb: [0.05, 0.87, 0.37, 2] },
  /** Two fingertips on something that is pushed about. */
  push: { curl: [[20, 30], [17, 30], [52, 62], [58, 66]], spread: 2, thumb: [0.62, 0.66, 0.42, 18] },
  /** Flat on a packet of cards, the thumb hooked under its edge. */
  clasp: { curl: same(5, 9), spread: 3, thumb: [0.74, 0.4, 0.54, 36] },
  /** Around the lower edge of a fan of cards: fingers along the backs, thumb on the faces. */
  fan: { curl: [[7, 17], [8, 19], [8, 21], [8, 22]], spread: 7.6, thumb: [-0.3, 0.52, 0.63, -28] },
  /** The thumb gives way a little, for the cards part to its side when one is drawn. */
  fanLoose: { curl: [[7, 17], [8, 19], [8, 21], [8, 22]], spread: 7.6, thumb: [-0.45, 0.4, 0.63, -28] },
  claw: { curl: same(28, 58), spread: 12, thumb: [0.6, 0.55, 0.6, 30] },
  thumbUp: { curl: same(84, 94), spread: 0, thumb: [0.99, 0.12, 0.02, -14] },
  /** Fingertips together, the Italian way of asking "what do you want?". */
  purse: { curl: [[48, 30], [46, 34], [48, 30], [50, 28]], spread: -7, thumb: [0.08, 0.72, 0.72, 6] },
  /** Thumb and index make a ring, the rest stand up: "perfetto". */
  ring: { curl: [[56, 58], [6, 10], [0, 6], [-4, 4]], spread: 11, thumb: [0.16, 0.66, 0.76, 22] },
} as const satisfies Record<string, FingerPose>;

export type FingerPoseName = keyof typeof FINGERS;

/** A pose as this hand takes it. */
export const fingerPose = (spec: HandSpec, name: FingerPoseName): FingerPose => spec.poses?.[name] ?? FINGERS[name];

const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const VALUES = 13;
const SPREAD = 8;
const THUMB = 9;

const direction = new Vector3();
const bend = new Quaternion();
const swing = new Quaternion();
const back = new Quaternion();
const point = new Vector3();

/** One hand's fingers, on springs. */
export class Fingers {
  private readonly springs = new SpringBank(VALUES);
  private readonly joints: { a: RigBone; b: RigBone; lean: number }[];
  private readonly thumbA: RigBone;
  private readonly thumbB: RigBone;
  private readonly thumbRest: Vector3;
  private readonly thumbAxis: Vector3;
  private readonly mirror: 1 | -1;
  private readonly hand: RigBone;
  /** The round ends of the fingers: at rest (seat space), and now in the hand's frame. */
  private readonly tips: { bone: RigBone; rest: Vector3; r: number; at: Vector3 }[];

  constructor(skeleton: RigSkeleton, side: Side, spec: HandSpec) {
    this.mirror = side === 'R' ? 1 : -1;
    this.hand = skeleton.get(`hand${side}`);
    this.tips = [...spec.fingers, spec.thumb].map(({ radii: [, r] }, i, all) => {
      const bone = skeleton.get(digitBone(side, i === all.length - 1 ? 'T' : i, 'b'));
      const rest = new Vector3(...bone.def.to!);
      // As in handShape
      rest.addScaledVector(rest.clone().sub(bone.restPosition).normalize(), -0.5 * r);
      return { bone, rest, r, at: new Vector3(0, 0.5, 0) };
    });
    const middle = (spec.fingers.length - 1) / 2;
    this.joints = spec.fingers.map((_, i) => ({
      a: skeleton.get(digitBone(side, i, 'a')), b: skeleton.get(digitBone(side, i, 'b')), lean: middle - i,
    }));
    this.thumbA = skeleton.get(digitBone(side, 'T', 'a'));
    this.thumbB = skeleton.get(digitBone(side, 'T', 'b'));
    this.thumbRest = new Vector3(...spec.thumb.direction).normalize();
    // The tip bends towards the fingers and the palm
    this.thumbAxis = this.thumbRest.clone().cross(new Vector3(-0.6, 0.25, 0.6)).normalize();
    this.springs.frequency.fill(4.5);
    this.springs.damping.fill(0.85);
    this.set(FINGERS.relaxed);
    this.springs.settle();
  }

  set(pose: FingerPose): void {
    const t = this.springs.target;
    for (let i = 0; i < 4; i++) {
      const curl = pose.curl[Math.min(i, pose.curl.length - 1)];
      t[i * 2] = curl[0];
      t[i * 2 + 1] = curl[1];
    }
    t[SPREAD] = pose.spread;
    for (let i = 0; i < 4; i++) t[THUMB + i] = pose.thumb[i];
  }

  /** `drum` lifts the fingers one after the other (0 = still, 1 = full height) at this phase. */
  update(dt: number, haste: number, drum = 0, phase = 0): void {
    this.springs.step(dt, haste);
    const v = this.springs.value;
    this.joints.forEach(({ a, b, lean }, i) => {
      const tap = drum === 0 ? 0 : drum * 34 * Math.max(0, Math.sin(phase + i * 1.15)) ** 3;
      swing.setFromAxisAngle(Z, -lean * v[SPREAD] * DEG);
      bend.setFromAxisAngle(X, (v[i * 2] - tap) * DEG);
      this.apply(a, swing.multiply(bend));
      this.apply(b, bend.setFromAxisAngle(X, (v[i * 2 + 1] + tap * 0.4) * DEG));
    });
    direction.set(v[THUMB], v[THUMB + 1], v[THUMB + 2]).normalize();
    this.apply(this.thumbA, swing.setFromUnitVectors(this.thumbRest, direction));
    this.apply(this.thumbB, bend.setFromAxisAngle(this.thumbAxis, v[THUMB + 3] * DEG));
    back.copy(this.hand.rotation).invert();
    for (const { bone, rest, at } of this.tips) bone.carry(rest, at).sub(this.hand.position).applyQuaternion(back);
  }

  /** How far below the wrist the lowest fingertip comes when the hand is turned like this. */
  depth(rotation: Quaternion): number {
    let depth = -Infinity;
    for (const { at, r } of this.tips) depth = Math.max(depth, r - point.copy(at).applyQuaternion(rotation).y);
    return depth;
  }

  private apply(bone: RigBone, q: Quaternion): void {
    if (this.mirror < 0) q.set(q.x, -q.y, -q.z, q.w);
    bone.bend(q);
  }

  settle(): void {
    this.springs.settle();
  }
}

const digitTip = (d: DigitSpec, first: Quaternion, second: Quaternion): Vector3 => {
  const u = new Vector3(...unit(d.direction));
  const lower = u.clone().multiplyScalar(d.lengths[1]).applyQuaternion(second);
  return u.multiplyScalar(d.lengths[0]).add(lower).applyQuaternion(first).add(new Vector3(...d.base));
};

/** The tip of the index finger in a pose, in the right hand's frame. */
export function indexTip(spec: HandSpec, pose: FingerPose): Vector3 {
  const lean = (spec.fingers.length - 1) / 2;
  const first = new Quaternion().setFromAxisAngle(Z, -lean * pose.spread * DEG)
    .multiply(new Quaternion().setFromAxisAngle(X, pose.curl[0][0] * DEG));
  return digitTip(spec.fingers[0], first, new Quaternion().setFromAxisAngle(X, pose.curl[0][1] * DEG));
}

/** Where thumb and index meet in a pose, in the right hand's frame. */
export function pinchPoint(spec: HandSpec, pose: FingerPose): Vector3 {
  const rest = new Vector3(...spec.thumb.direction).normalize();
  const axis = rest.clone().cross(new Vector3(-0.6, 0.25, 0.6)).normalize();
  const first = new Quaternion().setFromUnitVectors(rest, new Vector3(pose.thumb[0], pose.thumb[1], pose.thumb[2]).normalize());
  const second = new Quaternion().setFromAxisAngle(axis, pose.thumb[3] * DEG);
  return indexTip(spec, pose).add(digitTip(spec.thumb, first, second)).multiplyScalar(0.5);
}
