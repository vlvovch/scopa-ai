// Apple: the small one, who lives in the player's own device. One soft body
// of satin pearl with all colours gliding under the surface. Quiet, friendly,
// a little shy.

import { Mesh } from 'three';
import { createAndroid, type AndroidSpec } from '../android/android';
import type { CharacterFactory } from '../Character';
import { Habit } from '../rig/Habit';
import { BODY, SEAMS } from './body';
import { INWARD, SHY_CLIPS, SHY_HABITS, SHY_MOODS } from './clips';
import { HEAD } from './head';
import { PEARL_LIGHT, PearlLight } from './pearl';
import { HEAD as SMALLER, PLAN } from './plan';
import { BY_ITSELF, TOGETHER } from './poses';
import { clearWaist, sleeveParts } from './sleeves';

const spec = (pearl: PearlLight): AndroidSpec => ({
  id: 'apple',
  plan: { ...PLAN, ...HEAD.plan },
  temper: { energy: 0.85, bounce: 0.12, tempo: 0.95, curiosity: 0.9, blinkEvery: 3.6, headShare: 0.55, restless: 0.45, breath: 0.5, thinking: INWARD },
  resting: { smileL: 0.3, smileR: 0.3, browL: 0.1, browR: 0.1, tilt: 3, nod: -1 },
  restingHands: { empty: TOGETHER, free: BY_ITSELF },
  lidFollow: 0.4,
  clips: SHY_CLIPS,
  moods: SHY_MOODS,
  look: BODY,
  light: PEARL_LIGHT,
  seams: SEAMS,
  // The sleeves belong to the body mesh, but the kit has no other door for parts of a figure's own
  head: (plan) => [...HEAD.parts(plan), ...sleeveParts()],
  jaw: HEAD.jaw,
  face: ({ figure }) => {
    const face = HEAD.face(figure);
    pearl.wash(face.shell.material);
    for (const eye of figure.skeleton.get('head').bone.children) if (eye instanceof Mesh) pearl.mirror(eye.material);
    return face;
  },
  heart: { rate: 0.16, depth: 0.25 },
  works: ({ figure, light }) => {
    light.uniforms.pearlLife = pearl.uniform;
    clearWaist(figure);
    figure.skeleton.get('head').bone.scale.set(...SMALLER);
    const habits = new Habit(figure, SHY_HABITS, 14, 41);
    // Begins with rose, mint and blue in one sweep over the chest
    let drift = 0.4, turn = 0;
    return {
      update: (dt) => {
        const glow = Math.max(-0.85, figure.value('wag')), quick = Math.max(0, figure.value('prop'));
        // Its habits all end in a smile: not while its light is low (worried, sad, angry)
        if (glow > -0.1) habits.update(dt);
        drift += dt * (0.02 + 0.03 * Math.max(0, glow) + 0.06 * quick);
        pearl.set(drift, 0.34 * (1 + glow), 0.4 * (1 + 0.45 * glow + 0.3 * quick), 1 + 0.35 * Math.min(0, glow));
        turn = (turn + dt * (0.15 + 0.75 * quick)) % 1;
        pearl.run(Math.min(1, quick), turn);
      },
      dispose: () => {},
    };
  },
});

export const create: CharacterFactory = (options) => createAndroid(spec(new PearlLight()), options);
