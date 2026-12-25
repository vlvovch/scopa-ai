// Scimmietta, the organ-grinder's monkey: a fez that will not stay on, hands
// that cannot keep still, and no idea what she is doing.

import type { CharacterFactory } from '../Character';
import { createHumanoid, type HumanoidSpec } from '../rig/Humanoid';
import { bodyParts, extraBones, ofHead, PLAN } from './body';
import { HANDS_AT_REST, IDLES, MOODS, PONDER } from './clips';
import { ACTS } from './feelings';
import { EAR, headParts } from './head';
import { Loose, looseBones } from './loose';

const SPEC: HumanoidSpec = {
  id: 'scimmietta',
  plan: PLAN,
  parts: (plan) => [...headParts(plan), ...bodyParts(plan)],
  temper: {
    energy: 1.2, bounce: 0.9, tempo: 1.22, curiosity: 2.2, blinkEvery: 2.7, headShare: 0.85, restless: 1, thinking: PONDER,
  },
  // Wide awake, always about to laugh
  resting: { smileL: 0.42, smileR: 0.42, lidL: 0.14, lidR: 0.14, lidLow: 0.08, nod: -4, browL: 0.25, browR: 0.25, wag: 0.25 },
  restingHands: HANDS_AT_REST,
  eyes: {
    radius: PLAN.eye!.radius, iris: 0.76, pupil: 0.5, slit: 1, white: 0xf7ecd8, inner: 0xb8692a, outer: 0x6e3413, ring: 0x1e0b05,
  },
  jaw: { closed: 5.5, open: 23 },
  brows: { tilt: 22, rise: 0.17 },
  lidFollow: 0.2,
  extraBones: [...extraBones(), ...looseBones()],
  dangles: [
    { bone: 'earL', tip: ofHead(EAR.tip), frequency: 3.2, damping: 0.25 },
    { bone: 'earR', tip: ofHead([-EAR.tip[0], EAR.tip[1], EAR.tip[2]]), frequency: 3.2, damping: 0.25 },
  ],
  clips: ACTS,
  moods: MOODS,
};

/** Seconds of peace before she finds something to do. */
const IDLE_EVERY = 5.5;

export const create: CharacterFactory = (options) => {
  let loose: Loose;
  let wait = IDLE_EVERY;
  let idled = 0;
  return createHumanoid({
    ...SPEC,
    build: (figure) => {
      loose = new Loose(figure);
    },
    frame: (figure, dt) => {
      loose.update(dt);
      if (!figure.idle) wait = IDLE_EVERY;
      else if ((wait -= dt) < 0) figure.perform(IDLES[idled++ % IDLES.length]);
    },
  }, options);
};
