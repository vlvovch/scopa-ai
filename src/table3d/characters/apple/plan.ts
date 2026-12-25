// The proportions of the small one: nine tenths of the others in every
// measure, narrower in the shoulders, and it sits lower.

import { ANDROID_HAND, ANDROID_PLAN } from '../android/plan';
import type { BodyPlan } from '../rig/body';
import type { DigitSpec } from '../rig/hand';
import type { Vec3 } from '../sculpt/sdf';

const HAND = 0.9;
/** The head is modelled as large as everybody's, and shrunk about the joint of the neck (apple.ts): most in its height, for a rounder face. */
export const HEAD = [0.95, 0.88, 0.92] as const;

const smaller = ([x, y, z]: Vec3): Vec3 => [x * HAND, y * HAND, z * HAND];
const digit = ({ base, direction, lengths: [a, b], radii: [r, s] }: DigitSpec): DigitSpec =>
  ({ base: smaller(base), direction, lengths: [a * HAND, b * HAND], radii: [r * HAND, s * HAND] });

export const PLAN: BodyPlan = {
  ...ANDROID_PLAN,
  neck: [0, 1.76, -0.18],
  skull: [0, 2.4, -0.1],
  head: [0, 3.2, 0.08],
  collar: [0.28, 1.6, -0.14],
  shoulder: [1.06, 1.42, -0.12],
  elbow: [1.44, 0.44, 0.26],
  wrist: [1.24, 0.4, 1.42],
  armRadius: 0.205,
  hand: { ...ANDROID_HAND, palm: smaller(ANDROID_HAND.palm), fingers: ANDROID_HAND.fingers.map(digit), thumb: digit(ANDROID_HAND.thumb) },
};
