// GPT: the perfectionist. Gloss white and deep black, square and broad, with a
// row of black glass keys over his skull that light up one by one while he
// thinks. Composed, polite, exact to the degree.

import { createAndroid, type AndroidSpec } from '../android/android';
import { ANDROID_HAND, ANDROID_PLAN } from '../android/plan';
import type { BodyPlan } from '../rig/body';
import type { CharacterFactory } from '../Character';
import { Habit } from '../rig/Habit';
import { BlackGlass } from './BlackGlass';
import { BODY, LIGHT, MINT, SEAMS } from './body';
import { GPT_CLIPS, GPT_HABITS, GPT_MOODS, GPT_THINKING, PLACED, PLACED_BOTH } from './clips';
import { HEAD } from './head';

const PLAN: BodyPlan = {
  ...ANDROID_PLAN, ...HEAD.plan,
  // The broadest and straightest shoulders of all, on a strong short neck
  skull: [0, 2.64, -0.12],
  head: [0, 3.44, 0.06],
  collar: [0.4, 1.84, -0.14],
  shoulder: [1.66, 1.84, -0.14],
  elbow: [2.0, 0.6, 0.22],
  armRadius: 0.265,
  hand: {
    ...ANDROID_HAND,
    poses: {
      ...ANDROID_HAND.poses,
      // Fingers together, the thumb beside them, the tips on the felt
      flat: { curl: [[5, 9], [5, 9], [5, 9], [6, 10]], spread: -4, thumb: [0.5, 0.84, 0.14, 6] },
      // Thumb and bent index finger, the others closed: the chin rests between them
      claw: { curl: [[40, 62], [76, 90], [82, 92], [84, 92]], spread: 0, thumb: [0.62, 0.74, 0.3, 8] },
    },
  },
};

const SPEC: AndroidSpec = {
  id: 'gpt',
  plan: PLAN,
  temper: { energy: 0.9, bounce: 0.04, tempo: 1.02, curiosity: 0.7, blinkEvery: 5, headShare: 0.6, restless: 0.2, breath: 0.25, thinking: GPT_THINKING },
  resting: { smileL: 0.3, smileR: 0.28, browL: 0.2, browR: 0.14, browTilt: -0.09, lidTilt: -0.12, lidL: 0.04, lidR: 0.02, lidLow: 0.1, rise: 0.06, nod: -4 },
  restingHands: { empty: PLACED_BOTH, free: PLACED },
  clips: GPT_CLIPS,
  moods: GPT_MOODS,
  look: BODY,
  light: LIGHT,
  seams: SEAMS,
  head: HEAD.parts,
  jaw: HEAD.jaw,
  face: ({ figure }) => HEAD.face(figure),
  heart: { rate: 0.2, depth: 0.3 },
  works: ({ figure }) => {
    const glass = new BlackGlass(figure, PLAN.head, MINT);
    const habit = new Habit(figure, GPT_HABITS, 14, 41);
    return {
      update: (dt) => {
        glass.update(dt);
        habit.update(dt);
      },
      dispose: () => glass.dispose(),
    };
  },
};

export const create: CharacterFactory = (options) => createAndroid(SPEC, options);
