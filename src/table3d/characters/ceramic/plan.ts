import { ANDROID_HAND, ANDROID_PLAN } from '../android/plan';
import type { BodyPlan } from '../rig/body';

export type Player = 'claude' | 'gemini' | 'gpt' | 'openrouter';

const base: BodyPlan = {
  ...ANDROID_PLAN,
  jaw: undefined,
  brow: undefined,
  eye: { at: [0.36, -0.04, 0.88], radius: 0.1 },
  skull: [0, 2.57, -0.12],
  head: [0, 3.37, 0.06],
  collar: [0.38, 1.78, -0.14],
  shoulder: [1.34, 1.68, -0.14],
  elbow: [1.82, 0.52, 0.18],
  armRadius: 0.301,
  hand: {
    ...ANDROID_HAND,
    poses: {
      ...ANDROID_HAND.poses,
      // Fingers together, the thumb beside them, the tips on the felt
      flat: { curl: [[5, 9], [5, 9], [5, 9], [6, 10]], spread: 0, thumb: [0.5, 0.84, 0.14, 6] },
      // Thumb and bent index finger, the others closed: the chin rests between them
      claw: { curl: [[40, 62], [76, 90], [82, 92], [84, 92]], spread: 0, thumb: [0.62, 0.74, 0.3, 8] },
    },
  },
};

// Similar reaches and hand sizes so everyone can handle the same deck.
export const PLANS: Record<Player, BodyPlan> = {
  gpt: base,
  claude: {
    ...base,
    shoulder: [1.4, 1.61, -0.14],
    elbow: [1.84, 0.46, 0.22],
    skull: [0, 2.45, -0.12],
    head: [0, 3.15, 0.06],
    armRadius: 0.316,
  },
  gemini: {
    ...base,
    shoulder: [1.27, 1.66, -0.14],
    elbow: [1.77, 0.49, 0.21],
    skull: [0, 2.66, -0.12],
    head: [0, 3.51, 0.06],
    armRadius: 0.282,
  },
  openrouter: {
    ...base,
    shoulder: [1.35, 1.65, -0.14],
    elbow: [1.84, 0.51, 0.22],
    skull: [0, 2.51, -0.12],
    head: [0, 3.26, 0.06],
    armRadius: 0.294,
  },
};
