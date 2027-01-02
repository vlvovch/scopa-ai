// A silent Venetian guest. The hand and the eyes speak for the person online.

import { Habit } from '../rig/Habit';
import type { CharacterFactory } from '../Character';
import { createHumanoid, type HumanoidSpec } from '../rig/Humanoid';
import { bodyParts, PLAN, capeBones } from './body';
import { HABITS, HANDS_AT_REST, MOODS, PONDER } from './clips';
import { ACTS } from './feelings';
import { hatBones, hatParts } from './hat';
import { maskParts } from './head';
import { Loose } from './loose';

const SPEC: HumanoidSpec = {
  id: 'maschera',
  plan: PLAN,
  parts: (plan) => [...maskParts(plan), ...hatParts(plan), ...bodyParts()],
  temper: {
    energy: 1, bounce: 0.3, tempo: 0.9, curiosity: 0.6, blinkEvery: 4.2, headShare: 0.85, restless: 0.5, thinking: PONDER,
  },
  resting: { lidL: -0.169, lidR: -0.18, tilt: -4.6, nod: -1.1 },
  eyes: {
    radius: PLAN.eye!.radius, iris: 0.535, pupil: 0.615, slit: 1,
    white: 0xf5e9d6, inner: 0xc29346, outer: 0x386654, ring: 0x142735, socket: [7, 2], glow: 0.069,
  },
  // Keep the eyes visible through the mask when looking down at the cards.
  lidFollow: 0.15,
  extraBones: [...hatBones(PLAN), ...capeBones()],
  restingHands: HANDS_AT_REST,
  clips: ACTS,
  moods: MOODS,
};

/** Seconds of stillness between its small vanities. */
const HABIT_EVERY = 9;

export const create: CharacterFactory = (options) => {
  let loose: Loose;
  let habit: Habit;
  return createHumanoid({
    ...SPEC,
    build: (figure) => {
      loose = new Loose(figure);
      habit = new Habit(figure, HABITS, HABIT_EVERY, 23);
    },
    frame: (_, dt) => {
      loose.update(dt);
      habit.update(dt);
    },
  }, options);
};
