// La Maschera sits in for a person online: a guest of the Venetian carnival
// in a white bauta and a black tricorn. The face never moves and no word is
// ever put in its mouth; the head, the shoulders and the gloves tell it all.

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
  resting: { lidL: 0.02, lidR: 0.02, tilt: 3 },
  eyes: {
    radius: PLAN.eye!.radius, iris: 0.72, pupil: 0.5, slit: 1, white: 0x8d7a62, inner: 0xc98f35, outer: 0x5f3212, ring: 0x120805,
  },
  // The openings are dark: if the lids sank with every look at the cards, the mask would be empty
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
