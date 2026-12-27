// Scimmietta, the organ-grinder's monkey: a fez that will not stay on, hands
// that cannot keep still, and no idea what she is doing.

import type { CharacterFactory } from '../Character';
import { createHumanoid, type HumanoidSpec } from '../rig/Humanoid';
import { bodyParts, extraBones, ofHead, PLAN } from './body';
import { HANDS_AT_REST, IDLES, MOODS, PONDER } from './clips';
import { ACTS } from './feelings';
import { EAR, headParts } from './head';
import { LivelyEyes, SOCKET } from './eyes';
import { Loose, looseBones } from './loose';

const SPEC: HumanoidSpec = {
  id: 'scimmietta',
  plan: PLAN,
  parts: (plan) => [...headParts(plan), ...bodyParts(plan)],
  temper: {
    energy: 1.2, bounce: 0.9, tempo: 1.22, curiosity: 2.2, blinkEvery: 2.7, headShare: 0.85, restless: 1, thinking: PONDER,
  },
  // Wide awake, always about to laugh. The upper lids always lie on the iris: white above it is a stare
  resting: { smileL: 0.42, smileR: 0.42, lidL: 0.05, lidR: 0.05, lidLow: 0.1, nod: -4, browL: 0.25, browR: 0.25, wag: 0.25 },
  restingHands: HANDS_AT_REST,
  eyes: {
    radius: PLAN.eye!.radius, iris: 0.74, pupil: 0.48, slit: 1, white: 0xefe0c8, inner: 0xa9652c, outer: 0x572811, ring: 0x180804, socket: SOCKET,
  },
  jaw: { closed: 5.5, open: 23 },
  brows: { tilt: 22, rise: 0.17 },
  lidFollow: 0.4,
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
  let eyes: LivelyEyes;
  let wait = IDLE_EVERY;
  let idled = 0;
  return createHumanoid({
    ...SPEC,
    build: (figure) => {
      loose = new Loose(figure);
      eyes = new LivelyEyes(figure);
    },
    frame: (figure, dt) => {
      loose.update(dt);
      eyes.update(dt);
      if (!figure.idle) wait = IDLE_EVERY;
      else if ((wait -= dt) < 0) figure.perform(IDLES[idled++ % IDLES.length]);
    },
  }, options);
};
